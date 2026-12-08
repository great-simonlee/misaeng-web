import { getClientIp, getClientUserAgent } from '@lib/consent/requestMeta'
import { sendApplicantCode } from '@lib/applicants/flow.server'
import {
  cleanEmail,
  cleanName,
  createWindowLimiter,
  EMAIL_PATTERN,
  fail,
  isPlausibleName,
  json,
  MIN_FILL_MS,
  NAME_MAX_LENGTH,
  storeFailure,
  verifyTurnstile,
} from '@lib/applicants/guard.server'
import { ApplicantCodeError, ensureApplicant, hasRecentCode, issueCode } from '@lib/applicants/store.server'
import { EmailSendError, isEmailConfigured } from '@lib/email/send.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const ipLimited = createWindowLimiter(10 * 60_000, 6)
const emailLimited = createWindowLimiter(60 * 60_000, 5)

/**
 * Step 1 of misaeng.com/applicants: name + email → a 6-digit code by email (files are sent after verification).
 * POST { fullName, email, website (honeypot), turnstileToken, elapsedMs, resend? } → 200 { ok } · 400 · 429 · 503
 * Honeypot, Turnstile (when TURNSTILE_SECRET_KEY is set), digits in the name and sends under 3 s get a silent 200.
 * `resend: true` skips Turnstile only when this email already got a code from this IP in the last hour.
 * Limits: 60 s between codes, 5 codes / hour per email and per IP (DB) + in-memory per IP / per email.
 */
export async function POST(request: Request) {
  const body = ((await request.json().catch(() => null)) || {}) as Record<string, unknown>
  const fullName = cleanName(body.fullName)
  const email = cleanEmail(body.email)
  const resend = body.resend === true

  if (String(body.website || '').trim()) return json({ ok: true })
  if (!fullName || fullName.length > NAME_MAX_LENGTH || !EMAIL_PATTERN.test(email) || email.length > 254) {
    return fail('INVALID_INPUT', 'Please enter your full name and a valid email.')
  }

  const ip = getClientIp(request)
  if (ip && ipLimited(ip)) return fail('RATE_LIMITED', 'Too many requests. Please try again later.', 429)

  try {
    const canSkipTurnstile = resend && (await hasRecentCode(email, ip))
    if (!canSkipTurnstile) {
      // Owner 2026-12-08: some people can't pass Cloudflare (VPN / iCloud Private Relay / school networks), so a failed
      // or missing check no longer stops an applicant — it is recorded, and the emailed 6-digit code is the real check
      // (plus the honeypot, name / fill-time drops and the IP / email limits below).
      const human = await verifyTurnstile(String(body.turnstileToken || ''), ip, getClientUserAgent(request))
      if (!human && process.env.APPLICANTS_TURNSTILE_REQUIRED === 'true') {
        return fail('VERIFICATION_FAILED', 'Verification failed. Please try again.')
      }
      // Silently dropped (200), so a bot can't tell what tripped it
      if (!isPlausibleName(fullName)) return json({ ok: true })
      const elapsedMs = Number(body.elapsedMs)
      if (!Number.isFinite(elapsedMs) || elapsedMs < MIN_FILL_MS) return json({ ok: true })
    }
    if (emailLimited(email)) return fail('RATE_LIMITED', 'Too many requests. Please try again later.', 429)
    if (!isEmailConfigured() && process.env.NODE_ENV === 'production') {
      console.error('[applicants] RESEND_API_KEY is not set — cannot send codes')
      return fail('EMAIL_UNAVAILABLE', 'We could not send email right now. Please try again later.', 503)
    }

    await ensureApplicant({ fullName, email, ip, userAgent: getClientUserAgent(request) })
    const code = await issueCode(email, ip)
    await sendApplicantCode(email, code)
    return json({ ok: true })
  } catch (error) {
    if (error instanceof ApplicantCodeError) {
      return error.reason === 'cooldown'
        ? fail('CODE_COOLDOWN', 'Please wait a minute before requesting another code.', 429)
        : fail('RATE_LIMITED', 'Too many codes requested. Please try again in an hour.', 429)
    }
    if (error instanceof EmailSendError) {
      console.error('[applicants] code mail failed:', error)
      return fail('EMAIL_UNAVAILABLE', 'We could not send email right now. Please try again later.', 503)
    }
    return storeFailure(error, 'code')
  }
}
