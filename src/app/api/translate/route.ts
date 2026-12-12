import { NextResponse } from 'next/server'

import { getRequestT } from '@lib/i18n/server'
import {
  LruCache,
  SlidingWindowLimiter,
  TRANSLATE_DAILY_CAP,
  TRANSLATE_DAY_MS,
  TRANSLATE_DEFAULT_MODEL,
  TRANSLATE_MAX_CHARS,
  isTranslateTarget,
  isUsableStopReason,
  translateCacheKey,
  translateSystemPrompt,
} from '@lib/translate/translate'
import { accountSuspendedResponse } from '@lib/supabase/profile.server'
import { resolveAuthenticatedUser } from '../agent-auth/lib/authHelpers'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const cache = new LruCache<string>(2000)
const limiter = new SlidingWindowLimiter(60, 60 * 1000)
// fresh translations only (cache hits return before this) — per instance, like the minute limiter
const dailyLimiter = new SlidingWindowLimiter(TRANSLATE_DAILY_CAP, TRANSLATE_DAY_MS)

type AnthropicResponse = {
  content?: Array<{ type?: string; text?: string }>
  stop_reason?: string | null
  error?: { message?: string }
}

/**
 * Message "Translate" button (owner 12-12): signed-in, non-suspended members only.
 * Limits: 60/min and TRANSLATE_DAILY_CAP fresh translations per 24 h per member (cache hits are free).
 * Body `{ text (≤ 4000 chars), target: ko|en|vi|zh-Hans|zh-Hant|ja }` → `{ translated }`; errors → `{ error }`.
 */
export async function POST(request: Request) {
  const t = await getRequestT(request, 'api')
  const user = await resolveAuthenticatedUser()
  if (!user?.uid) return NextResponse.json({ error: t('common.loginRequired') }, { status: 401 })
  const suspended = await accountSuspendedResponse(user.uid, t)
  if (suspended) return suspended

  const body = ((await request.json().catch(() => null)) || {}) as { text?: unknown; target?: unknown }
  const text = typeof body.text === 'string' ? body.text.trim() : ''
  if (!text || !isTranslateTarget(body.target)) {
    return NextResponse.json({ error: t('translate.invalid') }, { status: 400 })
  }
  if (text.length > TRANSLATE_MAX_CHARS) {
    return NextResponse.json({ error: t('translate.tooLong', { max: TRANSLATE_MAX_CHARS }) }, { status: 413 })
  }
  const target = body.target

  const key = translateCacheKey(target, text)
  const cached = cache.get(key)
  if (cached !== undefined) return NextResponse.json({ translated: cached })

  if (!limiter.hit(user.uid)) {
    return NextResponse.json({ error: t('translate.rateLimited') }, { status: 429 })
  }
  if (!dailyLimiter.hit(user.uid)) {
    return NextResponse.json({ error: t('translate.dailyLimit', { max: TRANSLATE_DAILY_CAP }) }, { status: 429 })
  }

  const apiKey = process.env.ANTHROPIC_API_KEY?.trim()
  if (!apiKey) return NextResponse.json({ error: t('translate.unavailable') }, { status: 503 })

  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: process.env.TRANSLATE_MODEL?.trim() || TRANSLATE_DEFAULT_MODEL,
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
    return NextResponse.json({ translated })
  } catch (error) {
    console.error('Translate error:', error)
    return NextResponse.json({ error: t('translate.failed') }, { status: 502 })
  }
}
