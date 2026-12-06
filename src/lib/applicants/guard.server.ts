import { NextResponse } from 'next/server'

import { ApplicantStoreError } from './store.server'

/*
 * Anti-bot / abuse guards for /api/applicants/* (same approach as /api/contact): in-memory windows (the web runs
 * as one pm2 process), Turnstile when TURNSTILE_SECRET_KEY is set, and silent 200s for bot-like requests.
 */

const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
export const NAME_MAX_LENGTH = 100
/** Faster than this from the form appearing = not a person */
export const MIN_FILL_MS = 3000
export const PDF_MAX_BYTES = 5 * 1024 * 1024

export const PRIVATE_HEADERS = { 'Cache-Control': 'private, no-store, max-age=0' } as const

export function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: PRIVATE_HEADERS })
}

/** { error (English), code } — the page shows its own translated text for the code */
export function fail(code: string, error: string, status = 400) {
  return json({ error, code }, status)
}

export function storeFailure(error: unknown, label: string) {
  if (error instanceof ApplicantStoreError && error.isSetupMissing) {
    console.error(`[applicants] ${label}: tables missing — run supabase/applicant_interviews.sql`)
    return fail('UNAVAILABLE', 'Booking is not available right now. Please try again later.', 503)
  }
  console.error(`[applicants] ${label}:`, error)
  return fail('SERVER_ERROR', 'Something went wrong. Please try again.', 500)
}

export function createWindowLimiter(windowMs: number, max: number) {
  const hits = new Map<string, number[]>()
  return function isLimited(key: string) {
    const now = Date.now()
    const recent = (hits.get(key) || []).filter((at) => now - at < windowMs)
    if (recent.length >= max) {
      hits.set(key, recent)
      return true
    }
    recent.push(now)
    hits.set(key, recent)
    if (hits.size > 5000) {
      for (const [k, times] of hits) if (times.every((at) => now - at >= windowMs)) hits.delete(k)
    }
    return false
  }
}

export async function verifyTurnstile(token: string, ip: string | null) {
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
    console.error('[applicants] Turnstile error:', error)
    return false
  }
}

/** A real name has letters and no digits */
export function isPlausibleName(name: string) {
  return /\p{L}/u.test(name) && !/\d/.test(name)
}

export function cleanName(value: unknown) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function cleanEmail(value: unknown) {
  return String(value || '').trim().toLowerCase()
}

/** PDF check by content (magic bytes "%PDF-"), not by the declared type */
export function isPdf(bytes: Uint8Array) {
  return bytes.length > 5 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d
}
