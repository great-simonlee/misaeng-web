import { createHash } from 'node:crypto'

import { htmlToPlainText } from '@lib/community/html'
import { normalizeCptOptTimeline } from '@lib/community/cptOpt'
import { normalizeJobReviewTimeline } from '@lib/community/jobReview'
import { rest } from '@lib/premium/entitlements.server'
import { SlidingWindowLimiter } from '@lib/translate/translate'

import { checkReviewQuality, isReviewQualityBoard, reviewQualityText, specificityScore, type ReviewQualityBoard, type ReviewQualityInput, type ReviewQualityProblem } from './rules'
import {
  parseReviewScore,
  REVIEW_CHECKS_GLOBAL_PER_HOUR,
  REVIEW_CHECKS_PER_MEMBER_PER_DAY,
  REVIEW_CHECKS_PER_MEMBER_PER_HOUR,
  REVIEW_SCORE_DEFAULT_MODEL,
  REVIEW_SCORE_MAX_CHARS,
  REVIEW_SCORE_MAX_TOKENS,
  REVIEW_SCORE_SCHEMA,
  REVIEW_SCORE_TIMEOUT_MS,
  reviewScoreCostUsd,
  reviewScoreSystemPrompt,
  reviewScoreUserMessage,
  scoreDraftChars,
  type ReviewScore,
  type ScoreDraft,
} from './scoring'
import { reviewQualityMessage, reviewTextLocale } from './texts'

/**
 * Review quality on the server (owner 2026-12-15): reading a draft out of a create body or a stored post, the minimum
 * bar answer for the routes, and the Claude score (pre-post check + background scoring). Tables:
 * supabase/review_rewards.sql (review_quality_checks). Before that SQL runs, checks still work (not stored).
 */

type TimelineLike = { date?: string; stageLabel?: string; stageReviewHtml?: string } & Record<string, unknown>

export type ReviewDraftSource = {
  categoryId: string
  title?: unknown
  location?: unknown
  jobReviewType?: unknown
  jobReviewOutcome?: unknown
  cptOptType?: unknown
  jobReviewTimeline?: unknown
  jobReviewTips?: unknown
  cptOptTimeline?: unknown
  cptOptTips?: unknown
}

export function qualityBoardOf(categoryId: string): ReviewQualityBoard | null {
  if (categoryId === 'cpt-opt') return 'status'
  return isReviewQualityBoard(categoryId) ? categoryId : null
}

const JOB_FACTS = ['platform', 'documentsSubmitted', 'interviewRound', 'outcome'] as const
const STATUS_FACTS = ['prepared', 'submitted', 'resultReceived', 'nextStep'] as const

/** The free text (minimum bar) and the scoring draft of a review, from a create / edit body or a stored post. */
export function reviewDraftOf(source: ReviewDraftSource): { input: ReviewQualityInput; draft: ScoreDraft } | null {
  const board = qualityBoardOf(source.categoryId)
  if (!board) return null
  const steps = (
    board === 'job-review' ? normalizeJobReviewTimeline(source.jobReviewTimeline) : normalizeCptOptTimeline(source.cptOptTimeline)
  ) as unknown as TimelineLike[]
  const factKeys = board === 'job-review' ? JOB_FACTS : STATUS_FACTS
  const tips = String((board === 'job-review' ? source.jobReviewTips : source.cptOptTips) ?? '').trim()
  const notes = steps.map((step) => htmlToPlainText(String(step.stageReviewHtml ?? '')))
  return {
    input: { board, stageNotes: notes, tips },
    draft: {
      board,
      title: String(source.title ?? ''),
      company: board === 'job-review' ? String(source.location ?? '') : '',
      type: String((board === 'job-review' ? source.jobReviewType : source.cptOptType) ?? ''),
      outcome: board === 'job-review' ? String(source.jobReviewOutcome ?? '') : '',
      steps: steps.map((step, i) => ({
        date: String(step.date ?? ''),
        label: String(step.stageLabel ?? ''),
        facts: factKeys
          .map((key) => String(step[key] ?? '').trim())
          .filter(Boolean)
          .join(' · '),
        note: notes[i] ?? '',
      })),
      tips,
    },
  }
}

export function draftHash(input: ReviewQualityInput): string {
  return createHash('sha256').update(reviewQualityText(input)).digest('hex')
}

/** The route's 400 body for a draft below the bar, or null. `locale` = the app language (7). */
export function reviewQualityError(
  source: ReviewDraftSource,
  locale: unknown,
): { error: string; code: string; problem: ReviewQualityProblem } | null {
  const parsed = reviewDraftOf(source)
  if (!parsed) return null
  const problem = checkReviewQuality(parsed.input)
  if (!problem) return null
  return { error: reviewQualityMessage(reviewTextLocale(locale), parsed.input.board, problem), code: problem.code, problem }
}

// MARK: Claude

type AnthropicResponse = {
  content?: { type: string; text?: string }[]
  stop_reason?: string
  usage?: { input_tokens?: number; output_tokens?: number }
  error?: { message?: string }
}

function model() {
  return process.env.REVIEW_SCORE_MODEL?.trim() || REVIEW_SCORE_DEFAULT_MODEL
}

export function reviewScoringEnabled() {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim()) && process.env.REVIEW_SCORE !== 'off'
}

export type ScoreResult =
  | { ok: true; score: ReviewScore; model: string; costUsd: number; inputTokens: number; outputTokens: number }
  | { ok: false; reason: string }

/** One Claude call. Never throws. */
export async function scoreReviewDraft(draft: ScoreDraft, locale: unknown, timeoutMs = REVIEW_SCORE_TIMEOUT_MS): Promise<ScoreResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim()
  if (!apiKey || process.env.REVIEW_SCORE === 'off') return { ok: false, reason: 'disabled' }
  if (scoreDraftChars(draft) > REVIEW_SCORE_MAX_CHARS) return { ok: false, reason: 'too_long' }
  const name = model()
  try {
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
        model: name,
        max_tokens: REVIEW_SCORE_MAX_TOKENS,
        fallbacks: 'default',
        // Short judgement: low effort keeps it to a few seconds and a fraction of a cent
        output_config: { effort: 'low', format: { type: 'json_schema', schema: REVIEW_SCORE_SCHEMA } },
        system: reviewScoreSystemPrompt(reviewTextLocale(locale)),
        messages: [{ role: 'user', content: reviewScoreUserMessage(draft) }],
      }),
      signal: AbortSignal.timeout(timeoutMs),
    })
    const data = (await res.json().catch(() => null)) as AnthropicResponse | null
    if (!res.ok) return { ok: false, reason: `anthropic ${res.status}: ${data?.error?.message ?? ''}`.trim() }
    if (data?.stop_reason === 'max_tokens' || data?.stop_reason === 'refusal') return { ok: false, reason: `stop ${data.stop_reason}` }
    const text = (data?.content ?? []).filter((b) => b.type === 'text' && typeof b.text === 'string').map((b) => b.text).join('')
    const score = parseReviewScore(text)
    if (!score) return { ok: false, reason: 'unparsable' }
    const inputTokens = data?.usage?.input_tokens ?? 0
    const outputTokens = data?.usage?.output_tokens ?? 0
    return { ok: true, score, model: name, costUsd: reviewScoreCostUsd(inputTokens, outputTokens), inputTokens, outputTokens }
  } catch (error) {
    return { ok: false, reason: (error as Error)?.name === 'TimeoutError' ? 'timeout' : String((error as Error)?.message || error) }
  }
}

// MARK: pre-post check (rate limited, stored)

const perMemberHour = new SlidingWindowLimiter(REVIEW_CHECKS_PER_MEMBER_PER_HOUR, 60 * 60 * 1000)
const everyone = new SlidingWindowLimiter(REVIEW_CHECKS_GLOBAL_PER_HOUR, 60 * 60 * 1000)

let checksTableMissingUntil = 0

async function checksToday(uid: string): Promise<number | null> {
  if (Date.now() < checksTableMissingUntil) return null
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
  const res = await rest(
    `review_quality_checks?select=id&user_uid=eq.${encodeURIComponent(uid)}&created_at=gte.${encodeURIComponent(since)}&limit=1`,
    { prefer: 'count=exact' },
  ).catch(() => null)
  if (!res) return null
  if (res.status === 404 || res.status === 400) {
    checksTableMissingUntil = Date.now() + 5 * 60_000
    return null
  }
  if (!res.ok) return null
  const range = res.headers.get('content-range') || ''
  const total = Number(range.split('/')[1])
  return Number.isFinite(total) ? total : null
}

async function storeCheck(row: Record<string, unknown>): Promise<string | null> {
  if (Date.now() < checksTableMissingUntil) return null
  const res = await rest('review_quality_checks', {
    method: 'POST',
    prefer: 'return=representation',
    body: JSON.stringify(row),
  }).catch(() => null)
  if (!res?.ok) {
    if (res && (res.status === 404 || res.status === 400)) checksTableMissingUntil = Date.now() + 5 * 60_000
    return null
  }
  const rows = (await res.json().catch(() => [])) as { id: string }[]
  return rows[0]?.id ?? null
}

export type QualityCheckAnswer =
  | { ok: true; checkId: string | null; score: number; suggestions: string[]; specificity: number }
  | { ok: false; skipped: true; reason: string; specificity: number }

/**
 * POST /api/app/review-quality/check: the bar must already pass (the route checks it first). Rate limited per member
 * (8 / hour, 20 / day) and overall (400 / hour); over a limit, or Claude failing, the answer is `skipped` and the app
 * posts right away (the review is scored in the background after it is saved).
 */
export async function runQualityCheck(input: { uid: string; source: ReviewDraftSource; locale: unknown }): Promise<QualityCheckAnswer> {
  const parsed = reviewDraftOf(input.source)
  if (!parsed) return { ok: false, skipped: true, reason: 'board', specificity: 0 }
  const specificity = specificityScore(parsed.input)
  if (!reviewScoringEnabled()) return { ok: false, skipped: true, reason: 'disabled', specificity }
  if (scoreDraftChars(parsed.draft) > REVIEW_SCORE_MAX_CHARS) return { ok: false, skipped: true, reason: 'too_long', specificity }
  const today = await checksToday(input.uid)
  if (today != null && today >= REVIEW_CHECKS_PER_MEMBER_PER_DAY) return { ok: false, skipped: true, reason: 'daily_limit', specificity }
  if (!perMemberHour.hit(input.uid)) return { ok: false, skipped: true, reason: 'hourly_limit', specificity }
  if (!everyone.hit('all')) return { ok: false, skipped: true, reason: 'busy', specificity }

  const locale = reviewTextLocale(input.locale)
  const result = await scoreReviewDraft(parsed.draft, locale)
  const base = {
    user_uid: input.uid,
    board: parsed.input.board,
    text_hash: draftHash(parsed.input),
    chars: scoreDraftChars(parsed.draft),
    locale,
  }
  if (!result.ok) {
    void storeCheck({ ...base, status: 'failed', detail: { reason: result.reason } })
    return { ok: false, skipped: true, reason: result.reason, specificity }
  }
  const checkId = await storeCheck({
    ...base,
    status: 'ok',
    score: result.score.score,
    model: result.model,
    cost_usd: result.costUsd,
    detail: { ...result.score, inputTokens: result.inputTokens, outputTokens: result.outputTokens },
  })
  return { ok: true, checkId, score: result.score.score, suggestions: result.score.suggestions, specificity }
}

export type StoredCheck = {
  id: string
  user_uid: string
  board: string
  text_hash: string
  status: string
  score: number | null
  model: string | null
  cost_usd: number | null
  detail: (Partial<ReviewScore> & Record<string, unknown>) | null
  created_at: string
}

/** A stored check of this member (null when missing / someone else's / older than 6 hours). */
export async function getQualityCheck(id: unknown, uid: string): Promise<StoredCheck | null> {
  const checkId = String(id ?? '').trim()
  if (!/^[0-9a-f-]{36}$/i.test(checkId)) return null
  const res = await rest(`review_quality_checks?select=*&id=eq.${checkId}&user_uid=eq.${encodeURIComponent(uid)}&limit=1`).catch(() => null)
  if (!res?.ok) return null
  const row = ((await res.json().catch(() => [])) as StoredCheck[])[0]
  if (!row || Date.now() - Date.parse(row.created_at) > 6 * 60 * 60 * 1000) return null
  return row
}

export async function linkCheckToPost(checkId: string, postId: string): Promise<void> {
  await rest(`review_quality_checks?id=eq.${checkId}`, {
    method: 'PATCH',
    prefer: 'return=minimal',
    body: JSON.stringify({ post_id: postId }),
  }).catch(() => null)
}
