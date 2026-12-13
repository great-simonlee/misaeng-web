import { NextResponse } from 'next/server'

import { getRequestT } from '@lib/i18n/server'
import {
  LruCache,
  SlidingWindowLimiter,
  TRANSLATE_DEFAULT_MODEL,
  TRANSLATE_GLOBAL_PER_HOUR,
  TRANSLATE_HOUR_MS,
  TRANSLATE_MAX_CHARS,
  TRANSLATE_MINUTE_MS,
  TRANSLATE_PER_MEMBER_PER_HOUR,
  TRANSLATE_PER_MEMBER_PER_MINUTE,
  isMessageId,
  isTranslateKind,
  isTranslateTarget,
  isUsableStopReason,
  messageCacheKey,
  translateSystemPrompt,
} from '@lib/translate/translate'
import {
  alertTranslatePaused,
  receivedMessageText,
  storedTranslation,
  storeTranslation,
} from '@lib/translate/messageTranslations.server'
import { accountSuspendedResponse } from '@lib/supabase/profile.server'
import { recordUsage } from '@lib/usage/server'
import { USAGE_METRICS } from '@lib/usage/metrics'
import { resolveAuthenticatedUser } from '../agent-auth/lib/authHelpers'
import { getRequestBearerToken } from '../agent-auth/lib/ellieoServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const cache = new LruCache<string>(2000)
// Burst guards (owner 12-13): fresh translations only — stored ones return before these
const perMinute = new SlidingWindowLimiter(TRANSLATE_PER_MEMBER_PER_MINUTE, TRANSLATE_MINUTE_MS)
const perHour = new SlidingWindowLimiter(TRANSLATE_PER_MEMBER_PER_HOUR, TRANSLATE_HOUR_MS)
const everyone = new SlidingWindowLimiter(TRANSLATE_GLOBAL_PER_HOUR, TRANSLATE_HOUR_MS)

type AnthropicResponse = {
  content?: Array<{ type?: string; text?: string }>
  stop_reason?: string | null
  error?: { message?: string }
}

/**
 * Message "Translate" button — Misaeng app only (owner 12-13: the website never calls Claude for members).
 * Bearer (app) sign-in only; a web cookie session is refused. Body `{ kind: support|market, id, target }`: the text is
 * read from the database and must be a message the member received. Each translation is stored once
 * (message_translations) and reused for everyone — no daily cap; burst guards: per member 10/min + 100/h, and over
 * 500 fresh translations an hour across everyone new ones pause and the Super Admin gets one alert.
 * → `{ translated }`; errors → `{ error }`.
 */
export async function POST(request: Request) {
  const t = await getRequestT(request, 'api')
  if (!(await getRequestBearerToken())) return NextResponse.json({ error: t('translate.appOnly') }, { status: 403 })
  const user = await resolveAuthenticatedUser()
  if (!user?.uid) return NextResponse.json({ error: t('common.loginRequired') }, { status: 401 })
  const suspended = await accountSuspendedResponse(user.uid, t)
  if (suspended) return suspended

  const body = ((await request.json().catch(() => null)) || {}) as { kind?: unknown; id?: unknown; target?: unknown }
  if (!isTranslateKind(body.kind) || !isMessageId(body.id) || !isTranslateTarget(body.target)) {
    return NextResponse.json({ error: t('translate.invalid') }, { status: 400 })
  }
  const { kind, id, target } = body

  let original: string | null
  try {
    original = await receivedMessageText(user.uid, kind, id)
  } catch (error) {
    console.error('Translate: message lookup failed', error)
    return NextResponse.json({ error: t('translate.failed') }, { status: 502 })
  }
  const text = original?.trim() || ''
  if (!text) return NextResponse.json({ error: t('translate.notFound') }, { status: 404 })
  if (text.length > TRANSLATE_MAX_CHARS) {
    return NextResponse.json({ error: t('translate.tooLong', { max: TRANSLATE_MAX_CHARS }) }, { status: 413 })
  }

  // Access is checked above for every request — the caches only skip Claude
  const key = messageCacheKey(kind, id, target)
  const cached = cache.get(key)
  if (cached !== undefined) return NextResponse.json({ translated: cached })
  const stored = await storedTranslation(kind, id, target)
  if (stored) {
    cache.set(key, stored)
    return NextResponse.json({ translated: stored })
  }

  if (!perMinute.hit(user.uid) || !perHour.hit(user.uid)) {
    return NextResponse.json({ error: t('translate.rateLimited') }, { status: 429 })
  }
  if (!everyone.hit('all')) {
    await alertTranslatePaused(TRANSLATE_GLOBAL_PER_HOUR)
    return NextResponse.json({ error: t('translate.unavailable') }, { status: 503 })
  }

  const apiKey = process.env.ANTHROPIC_API_KEY?.trim()
  if (!apiKey) return NextResponse.json({ error: t('translate.unavailable') }, { status: 503 })
  const model = process.env.TRANSLATE_MODEL?.trim() || TRANSLATE_DEFAULT_MODEL

  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        system: translateSystemPrompt(target),
        messages: [{ role: 'user', content: text }],
      }),
      signal: AbortSignal.timeout(60_000),
    })
    const data = (await res.json().catch(() => null)) as AnthropicResponse | null
    if (!res.ok) {
      console.error('Translate: Anthropic error', res.status, data?.error?.message)
      return NextResponse.json({ error: t('translate.failed') }, { status: 502 })
    }
    if (!isUsableStopReason(data?.stop_reason)) {
      console.error('Translate: unusable stop_reason', data?.stop_reason)
      return NextResponse.json({ error: t('translate.failed') }, { status: 502 })
    }
    const translated = (data?.content || [])
      .filter((block) => block.type === 'text' && typeof block.text === 'string')
      .map((block) => block.text)
      .join('')
      .trim()
    if (!translated) return NextResponse.json({ error: t('translate.failed') }, { status: 502 })
    cache.set(key, translated)
    await storeTranslation(kind, id, target, translated, model)
    recordUsage(USAGE_METRICS.messageTranslate)
    return NextResponse.json({ translated })
  } catch (error) {
    console.error('Translate error:', error)
    return NextResponse.json({ error: t('translate.failed') }, { status: 502 })
  }
}
