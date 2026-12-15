/*
 * Cloudflare Turnstile failures (supabase/turnstile_failures.sql), owner 2026-12-08: why a person could not get past
 * the check. Browser widget errors arrive through /api/turnstile/failure; server siteverify rejections are recorded by
 * verifyTurnstileToken. Never throws (logs instead) — a log must never break a form.
 */

const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

export type TurnstilePage = 'applicants' | 'contact' | 'takedown'

export async function recordTurnstileFailure(input: {
  page: TurnstilePage
  source: 'browser' | 'server'
  event: string
  codes?: string | null
  ip: string | null
  userAgent: string | null
}) {
  console.warn(`[turnstile] ${input.page} ${input.source} ${input.event}${input.codes ? ` (${input.codes})` : ''}`)
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '')
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!url || !key) return
  try {
    const res = await fetch(`${url}/rest/v1/turnstile_failures`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({
        page: input.page,
        source: input.source,
        event: input.event.slice(0, 40),
        codes: input.codes ? input.codes.slice(0, 200) : null,
        ip: input.ip,
        user_agent: input.userAgent ? input.userAgent.slice(0, 400) : null,
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) console.error('[turnstile] failure not saved:', res.status, (await res.text().catch(() => '')).slice(0, 200))
  } catch (error) {
    console.error('[turnstile] failure not saved:', error instanceof Error ? error.message : error)
  }
}

/**
 * siteverify for a form token (no secret configured = not checked → true). Every rejection is recorded with
 * Cloudflare's error-codes (or missing_token / unreachable) so a failing person can be traced.
 */
export async function verifyTurnstileToken(
  token: string,
  meta: { page: TurnstilePage; ip: string | null; userAgent: string | null },
) {
  const secret = process.env.TURNSTILE_SECRET_KEY
  if (!secret) return true
  const fail = (event: string, codes?: string) => {
    void recordTurnstileFailure({ ...meta, source: 'server', event, codes })
    return false
  }
  if (!token) return fail('missing_token')
  try {
    const res = await fetch(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: token, ...(meta.ip ? { remoteip: meta.ip } : {}) }),
      signal: AbortSignal.timeout(10_000),
    })
    const data = (await res.json().catch(() => null)) as { success?: boolean; 'error-codes'?: string[]; hostname?: string } | null
    if (data?.success === true) return true
    return fail('siteverify', (data?.['error-codes'] || [`http-${res.status}`]).join(','))
  } catch (error) {
    return fail('unreachable', error instanceof Error ? error.message.slice(0, 120) : 'request failed')
  }
}
