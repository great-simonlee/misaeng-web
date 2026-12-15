import { getStoredCommunityPost, updateStoredCommunityPostIf } from '@lib/supabase/community.server'
import { isModerationHidden } from '@lib/community/moderation'
import { SlidingWindowLimiter } from '@lib/translate/translate'
import { sendStaffPush, SUPER_ADMIN_EMAIL } from '@lib/support/staffPush.server'
import { recordUsage } from '@lib/usage/server'
import { USAGE_METRICS } from '@lib/usage/metrics'
import type { CommunityPost } from '@/types/nyc'

import {
  ANSWER_SCHEMA,
  AUTO_LOCALES,
  AUTO_TRANSLATE_DEFAULT_MODEL,
  AUTO_TRANSLATE_MAX_CHARS,
  assembleSegments,
  estimateCostUsd,
  isAutoLocale,
  isAutoTranslateBoard,
  parseAnswer,
  planChars,
  planTranslation,
  reusableSegments,
  systemPrompt,
  userPrompt,
  type AutoLocale,
  type Segments,
} from './autoTranslate'
import { postSegments, segmentsHash, sourceLocaleOf, type StoredTranslation } from './content'

/*
 * 맛집 · 중고거래 auto translation (owner 12-15). Runs after the post is saved (`after()` in the community routes):
 * the post shows right away in the original, the translations fill in a few seconds later. Stored on the post's
 * Storage JSON as `translations[locale] = { segments, sourceHash, by: 'auto:<model>', at }` — the same field the
 * ERP's manual flow writes, so every API that localizes posts serves them (old app versions included).
 *
 * Guards: only food / market posts; ≤ AUTO_TRANSLATE_MAX_CHARS sent per post; per author 20 posts an hour; over
 * 200 calls an hour across everyone new ones pause and the Super Admin gets one alert; one job per post at a time.
 * The result is written only if the post's text is still what was translated (an edit meanwhile starts its own job).
 */

const perAuthor = new SlidingWindowLimiter(20, 60 * 60 * 1000)
const everyone = new SlidingWindowLimiter(200, 60 * 60 * 1000)
const running = new Set<string>()
let lastBreakerAlert = 0

type AnthropicResponse = {
  content?: Array<{ type?: string; text?: string }>
  stop_reason?: string | null
  usage?: { input_tokens?: number; output_tokens?: number }
  error?: { message?: string }
}

export type AutoTranslateResult =
  | { status: 'translated'; locales: AutoLocale[]; sourceLocale: AutoLocale; costUsd: number }
  | { status: 'skipped'; reason: string }
  | { status: 'failed'; reason: string }

function model() {
  return process.env.POST_TRANSLATE_MODEL?.trim() || AUTO_TRANSLATE_DEFAULT_MODEL
}

export function autoTranslateEnabled() {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim()) && process.env.POST_AUTO_TRANSLATE !== 'off'
}

/** Languages whose stored translation matches the current text. */
function freshLocales(post: CommunityPost, hash: string): AutoLocale[] {
  return AUTO_LOCALES.filter((locale) => post.translations?.[locale]?.sourceHash === hash)
}

/** Translated values from before an edit that are still valid (their source text didn't change). */
function reuseFrom(previous: CommunityPost | null | undefined, segments: Segments): Partial<Record<AutoLocale, Segments>> {
  if (!previous) return {}
  const before = postSegments(previous)
  const beforeHash = segmentsHash(before)
  const out: Partial<Record<AutoLocale, Segments>> = {}
  for (const locale of AUTO_LOCALES) {
    const stored = previous.translations?.[locale]
    if (stored?.sourceHash === beforeHash) out[locale] = reusableSegments(before, segments, stored.segments)
  }
  return out
}

async function callClaude(system: string, user: string): Promise<{ text: string; costUsd: number } | { error: string }> {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim()
  if (!apiKey) return { error: 'no api key' }
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      // A policy decline is re-run on Anthropic's recommended fallback model instead of failing
      'anthropic-beta': 'server-side-fallback-2026-07-01',
    },
    body: JSON.stringify({
      model: model(),
      // Default effort (owner: Opus at default effort for translations); thinking is always on for Opus 5.5
      max_tokens: 16000,
      fallbacks: 'default',
      system,
      messages: [{ role: 'user', content: user }],
      output_config: { format: { type: 'json_schema', schema: ANSWER_SCHEMA } },
    }),
    signal: AbortSignal.timeout(180_000),
  })
  const data = (await res.json().catch(() => null)) as AnthropicResponse | null
  if (!res.ok) return { error: `anthropic ${res.status}: ${data?.error?.message ?? ''}`.trim() }
  if (data?.stop_reason === 'max_tokens' || data?.stop_reason === 'refusal') return { error: `stop ${data.stop_reason}` }
  const text = (data?.content || [])
    .filter((block) => block.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text)
    .join('')
  return { text, costUsd: estimateCostUsd(data?.usage?.input_tokens ?? 0, data?.usage?.output_tokens ?? 0) }
}

async function alertPaused() {
  const now = Date.now()
  if (now - lastBreakerAlert < 60 * 60 * 1000) return
  lastBreakerAlert = now
  await sendStaffPush([SUPER_ADMIN_EMAIL], {
    title: 'Post auto translation paused',
    body: 'More than 200 post translations (food / market / reviews) in the last hour. New ones are paused until the hour passes.',
  }).catch((error) => console.error('Auto translate: breaker alert failed', error))
}

/**
 * Translates one stored food / market post into every app language it still lacks.
 * `previous` = the post before an edit (its still-valid translations are reused, only changed text is sent).
 */
export async function translateCommunityPost(
  postId: string,
  { previous, force = false }: { previous?: CommunityPost | null; force?: boolean } = {},
): Promise<AutoTranslateResult> {
  if (!autoTranslateEnabled()) return { status: 'skipped', reason: 'disabled' }
  if (running.has(postId)) return { status: 'skipped', reason: 'already running' }
  running.add(postId)
  try {
    const post = await getStoredCommunityPost(postId)
    if (!post) return { status: 'skipped', reason: 'not found' }
    if (!isAutoTranslateBoard(post.categoryId)) return { status: 'skipped', reason: 'board' }
    if (post.status === 'closed' || isModerationHidden(post)) return { status: 'skipped', reason: 'not public' }
    const segments = postSegments(post)
    const hash = segmentsHash(segments)
    if (!force && post.translationReview?.status === 'flagged' && post.translationReview.sourceHash === hash) {
      return { status: 'skipped', reason: 'flagged' }
    }
    const stored = sourceLocaleOf(post)
    const sourceLocale: AutoLocale = isAutoLocale(stored) ? stored : 'ko'
    const fresh = freshLocales(post, hash)
    const reuse = reuseFrom(previous, segments)
    const plan = planTranslation({ segments, sourceLocale, fresh, reuse })
    if (!plan.targets.length) return { status: 'skipped', reason: 'up to date' }
    if (planChars(plan) > AUTO_TRANSLATE_MAX_CHARS) return { status: 'skipped', reason: 'too long' }

    let answered: Partial<Record<AutoLocale, Segments>> = {}
    let detected = sourceLocale
    let costUsd = 0
    if (Object.keys(plan.send).length) {
      if (!perAuthor.hit(post.authorUid || postId)) return { status: 'skipped', reason: 'author rate limit' }
      if (!everyone.hit('all')) {
        await alertPaused()
        return { status: 'skipped', reason: 'paused' }
      }
      const reply = await callClaude(systemPrompt(), userPrompt(plan, { board: post.categoryId, sourceLocale }))
      if ('error' in reply) return { status: 'failed', reason: reply.error }
      recordUsage(USAGE_METRICS.postTranslate)
      costUsd = reply.costUsd
      const parsed = parseAnswer(reply.text, plan, sourceLocale)
      if (!parsed) return { status: 'failed', reason: 'unreadable answer' }
      detected = parsed.sourceLocale
      if (parsed.rejected.length) console.warn('Auto translate: dropped', postId, parsed.rejected)
      if (parsed.flag) {
        await updateStoredCommunityPostIf(postId, (current) =>
          segmentsHash(postSegments(current)) === hash
            ? { translationReview: { status: 'flagged', reason: parsed.flag, sourceHash: hash, by: `auto:${model()}`, at: new Date().toISOString() } }
            : null,
        )
        return { status: 'skipped', reason: `flagged: ${parsed.flag}` }
      }
      answered = parsed.translations
    }

    const at = new Date().toISOString()
    const by = `auto:${model()}`
    const made: Partial<Record<AutoLocale, StoredTranslation>> = {}
    for (const locale of plan.targets) {
      if (locale === detected) continue
      const full = assembleSegments(segments, reuse[locale], answered[locale])
      if (full) made[locale] = { segments: full, sourceHash: hash, by, at }
    }
    const locales = Object.keys(made) as AutoLocale[]
    if (!locales.length) return { status: 'failed', reason: 'no usable translation' }
    const saved = await updateStoredCommunityPostIf(postId, (current) => {
      if (segmentsHash(postSegments(current)) !== hash) return null // edited meanwhile: that edit has its own job
      const translations: Record<string, StoredTranslation> = { ...(current.translations ?? {}), ...made }
      delete translations[detected]
      return { sourceLocale: detected, translations }
    })
    if (!saved) return { status: 'skipped', reason: 'changed meanwhile' }
    return { status: 'translated', locales, sourceLocale: detected, costUsd }
  } catch (error) {
    console.error('Auto translate error:', postId, error)
    return { status: 'failed', reason: error instanceof Error ? error.message : 'error' }
  } finally {
    running.delete(postId)
  }
}

/** For `after()` in the routes: food / market only, never throws. */
export async function autoTranslateAfterSave(post: CommunityPost, previous?: CommunityPost | null): Promise<void> {
  if (!isAutoTranslateBoard(post.categoryId) || !autoTranslateEnabled()) return
  const result = await translateCommunityPost(post.id, { previous })
  if (result.status === 'failed') console.error('Auto translate failed:', post.id, result.reason)
}

/** Food / market posts that still miss a language (backfill). */
export function needsAutoTranslation(post: CommunityPost): boolean {
  if (!isAutoTranslateBoard(post.categoryId) || post.status === 'closed' || isModerationHidden(post)) return false
  const hash = segmentsHash(postSegments(post))
  if (post.translationReview?.status === 'flagged' && post.translationReview.sourceHash === hash) return false
  const source = sourceLocaleOf(post)
  return AUTO_LOCALES.some((locale) => locale !== source && post.translations?.[locale]?.sourceHash !== hash)
}
