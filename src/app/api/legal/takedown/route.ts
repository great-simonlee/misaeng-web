import { NextResponse } from 'next/server'

import { getClientIp, getClientUserAgent } from '@lib/consent/requestMeta'
import {
  submitTakedownRequest,
  TAKEDOWN_MAX_URLS,
  TAKEDOWN_REASONS,
  type TakedownReason,
} from '@lib/protect/takedown.server'
import { WindowCounter } from '@lib/protect/readGuard'
import { verifyTurnstileToken } from '@lib/turnstile/failures.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
/** 3 requests per IP per hour, 10 per day (one pm2 process → in-memory is enough) */
const perIp = new WindowCounter(24 * 60 * 60 * 1000)
const IP_LIMITS = [
  { max: 3, windowMs: 60 * 60 * 1000 },
  { max: 10, windowMs: 24 * 60 * 60 * 1000 },
]

/**
 * Company / legal takedown request (owner 2026-12-15), from misaeng.com/legal/takedown.
 * POST { name, email, company, role?, reason, urls: string[] | string, message, confirm: true, website (honeypot),
 *        turnstileToken, locale? } → 200 { ok, id } · 400 · 429. Rules: src/lib/protect/takedown.server.ts.
 */
export async function POST(request: Request) {
  const body = ((await request.json().catch(() => null)) || {}) as Record<string, unknown>
  if (String(body.website || '').trim()) return NextResponse.json({ ok: true })

  const name = String(body.name || '').trim().slice(0, 120)
  const email = String(body.email || '').trim().toLowerCase().slice(0, 200)
  const company = String(body.company || '').trim().slice(0, 160)
  const role = String(body.role || '').trim().slice(0, 120) || null
  const reason = String(body.reason || '') as TakedownReason
  const message = String(body.message || '').trim().slice(0, 5000)
  const rawUrls = Array.isArray(body.urls) ? body.urls.map(String) : String(body.urls || '').split(/[\s,]+/)
  const urls = [...new Set(rawUrls.map((url) => url.trim()).filter(Boolean))].slice(0, TAKEDOWN_MAX_URLS)

  if (!name || !EMAIL_PATTERN.test(email) || !company || !message || message.length < 20) {
    return NextResponse.json(
      { error: 'Please fill in your name, work email, company and a description (20+ characters).' },
      { status: 400 },
    )
  }
  if (!(TAKEDOWN_REASONS as readonly string[]).includes(reason)) {
    return NextResponse.json({ error: 'Please choose a reason.' }, { status: 400 })
  }
  if (urls.length === 0) {
    return NextResponse.json({ error: 'Please add the link(s) to the content on Misaeng.' }, { status: 400 })
  }
  if (body.confirm !== true) {
    return NextResponse.json({ error: 'Please confirm the statement at the end of the form.' }, { status: 400 })
  }

  const ip = getClientIp(request)
  const userAgent = getClientUserAgent(request)
  if (!(await verifyTurnstileToken(String(body.turnstileToken || ''), { page: 'takedown', ip, userAgent }))) {
    return NextResponse.json({ error: 'Verification failed. Please try again.' }, { status: 400 })
  }
  const wait = perIp.check(ip || 'unknown', IP_LIMITS)
  if (wait != null) {
    const retryAfter = Math.ceil(wait / 1000)
    return NextResponse.json(
      { error: 'Too many requests. Please try again later or email info@misaeng.com.', code: 'RATE_LIMITED', retryAfter },
      { status: 429, headers: { 'Retry-After': String(retryAfter) } },
    )
  }

  try {
    const result = await submitTakedownRequest({
      name,
      email,
      company,
      role,
      reason,
      urls,
      message,
      locale: typeof body.locale === 'string' ? body.locale.slice(0, 10) : null,
      ip,
      userAgent,
    })
    return NextResponse.json({ ok: true, id: result.id })
  } catch (error) {
    console.error('Takedown request error:', error)
    return NextResponse.json(
      { error: 'Something went wrong. Please email info@misaeng.com with the same details.' },
      { status: 500 },
    )
  }
}
