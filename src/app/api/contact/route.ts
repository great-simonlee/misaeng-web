import { NextResponse } from 'next/server'

import { getClientIp } from '@lib/consent/requestMeta'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const EMAILJS_SEND_URL = 'https://api.emailjs.com/api/v1.0/email/send'
const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

const NAME_MAX_LENGTH = 100
const MESSAGE_MAX_LENGTH = 2000
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Per-IP limit: the web runs as one pm2 process, so an in-memory window is enough. */
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000
const RATE_LIMIT_MAX = 3
const recentByIp = new Map<string, number[]>()

function isRateLimited(ip: string) {
  const now = Date.now()
  const recent = (recentByIp.get(ip) || []).filter((at) => now - at < RATE_LIMIT_WINDOW_MS)
  if (recent.length >= RATE_LIMIT_MAX) {
    recentByIp.set(ip, recent)
    return true
  }
  recent.push(now)
  recentByIp.set(ip, recent)
  if (recentByIp.size > 5000) {
    for (const [key, times] of recentByIp) {
      if (times.every((at) => now - at >= RATE_LIMIT_WINDOW_MS)) recentByIp.delete(key)
    }
  }
  return false
}

/** Faster than this from the form appearing to sending = not a person typing a message. */
const MIN_FILL_MS = 3000

/**
 * Messages with no real content: fewer than 3 letters or digits in any script ("......", "!!!"), one or two
 * characters repeated ("aaaaaaaa", "ㅋㅋㅋㅋ"), or several links (ad spam). Spam that solved Turnstile still lands here.
 */
function looksLikeEmptyOrJunk(message: string) {
  const meaningful = message.match(/[\p{L}\p{N}]/gu) || []
  if (meaningful.length < 3) return true
  if (new Set(meaningful.map((ch) => ch.toLowerCase())).size <= 2) return true
  const links = message.match(/https?:\/\/|www\./gi) || []
  return links.length >= 2
}

/** Bot submissions look like "HFZQBnjKBhQPeZgHjy": one long run of letters with random case and no spaces. */
function looksLikeBotGibberish(message: string) {
  if (/\s/.test(message) || message.length < 10 || !/^[A-Za-z]+$/.test(message)) return false
  const caseSwitches = message.split('').filter((ch, i) => i > 0 && (ch === ch.toUpperCase()) !== (message[i - 1] === message[i - 1].toUpperCase())).length
  return caseSwitches >= 4
}

async function verifyTurnstile(token: string, ip: string | null) {
  const secret = process.env.TURNSTILE_SECRET_KEY
  if (!secret) return true
  if (!token) return false
  try {
    const res = await fetch(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: token, ...(ip ? { remoteip: ip } : {}) }),
      signal: AbortSignal.timeout(10_000),
    })
    const data = (await res.json().catch(() => null)) as { success?: boolean } | null
    return data?.success === true
  } catch (error) {
    console.error('Contact form (Turnstile) error:', error)
    return false
  }
}

/**
 * Contact form on /contact. The mail used to go from the browser with the public EmailJS key, which let bots
 * post straight to EmailJS and made it mail a confirmation to whatever address they typed. Now only the server
 * sends, to the Misaeng team only (admin template), after a honeypot, Turnstile (when TURNSTILE_SECRET_KEY is set),
 * a per-IP limit, junk checks (digits in the name, empty or gibberish message) and a minimum fill time. Bot hits get 200 so they don't learn what tripped them.
 * POST { name, email, message, website (honeypot), turnstileToken, elapsedMs } → 200 { ok } · 400 · 429 · 502
 */
export async function POST(request: Request) {
  const body = ((await request.json().catch(() => null)) || {}) as {
    name?: string
    email?: string
    message?: string
    website?: string
    turnstileToken?: string
    /** ms from the form appearing to send (absent from pages loaded before this check) */
    elapsedMs?: number
  }
  const name = String(body.name || '').trim()
  const email = String(body.email || '').trim().toLowerCase()
  const message = String(body.message || '').trim()

  if (String(body.website || '').trim()) return NextResponse.json({ ok: true })

  if (!name || name.length > NAME_MAX_LENGTH || !EMAIL_PATTERN.test(email) || !message || message.length > MESSAGE_MAX_LENGTH) {
    return NextResponse.json({ error: 'Please enter your name, a valid email and a message.' }, { status: 400 })
  }

  const ip = getClientIp(request)
  if (!(await verifyTurnstile(String(body.turnstileToken || ''), ip))) {
    return NextResponse.json({ error: 'Verification failed. Please try again.' }, { status: 400 })
  }
  if (ip && isRateLimited(ip)) {
    return NextResponse.json({ error: 'Too many messages. Please try again later.' }, { status: 429 })
  }
  // Silently dropped (200), so the sender can't tell what tripped it
  // A real name has no digits ("Cleo1" was spam)
  if (/\d/.test(name) || looksLikeBotGibberish(message) || looksLikeEmptyOrJunk(message)) return NextResponse.json({ ok: true })
  const elapsedMs = Number(body.elapsedMs)
  if (Number.isFinite(elapsedMs) && elapsedMs < MIN_FILL_MS) return NextResponse.json({ ok: true })

  const publicKey = process.env.NEXT_PUBLIC_EMAILJS_PUBLIC_KEY
  if (!publicKey) {
    console.error('Contact form: NEXT_PUBLIC_EMAILJS_PUBLIC_KEY is missing')
    return NextResponse.json({ error: 'Something went wrong. Please email us directly.' }, { status: 502 })
  }

  try {
    const res = await fetch(EMAILJS_SEND_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        service_id: process.env.NEXT_PUBLIC_EMAILJS_SERVICE_ID || 'service_2q2yz67',
        template_id: process.env.NEXT_PUBLIC_EMAILJS_TEMPLATE_ID_ADMIN || 'template_i09sdw',
        user_id: publicKey,
        ...(process.env.EMAILJS_PRIVATE_KEY ? { accessToken: process.env.EMAILJS_PRIVATE_KEY } : {}),
        template_params: { name, email, message },
      }),
      signal: AbortSignal.timeout(10_000),
    })
    if (!res.ok) {
      console.error('Contact form (EmailJS) failed:', res.status, await res.text().catch(() => ''))
      return NextResponse.json({ error: 'Something went wrong. Please email us directly.' }, { status: 502 })
    }
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('Contact form (EmailJS) error:', error)
    return NextResponse.json({ error: 'Something went wrong. Please email us directly.' }, { status: 502 })
  }
}
