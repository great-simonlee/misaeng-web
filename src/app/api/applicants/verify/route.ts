import { getClientIp } from '@lib/consent/requestMeta'
import { cleanEmail, cleanName, createWindowLimiter, EMAIL_PATTERN, fail, isPlausibleName, json, NAME_MAX_LENGTH, storeFailure } from '@lib/applicants/guard.server'
import { activeBookingFor, ApplicantCodeError, findApplicantByEmail, startSession, updateApplicant, verifyCode } from '@lib/applicants/store.server'
import { openPositionIdForSlug } from '@lib/careers/careers.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const ipLimited = createWindowLimiter(10 * 60_000, 20)

/**
 * Step 2: POST { email, code, fullName, positionSlug? } → 200 { ok, sessionToken, hasFiles, hasBooking } · 400 · 429
 * The code allows 5 tries and lives 10 minutes. The session (2 h) lets the page upload files and book.
 * The chosen open role (positionSlug) is saved on the applicant — unless they already have an active request /
 * booking (one active application per applicant: that one keeps its role). Before supabase/hiring_positions.sql runs
 * (or for an unknown / closed slug) the applicant is saved without a role.
 */
export async function POST(request: Request) {
  const body = ((await request.json().catch(() => null)) || {}) as Record<string, unknown>
  const email = cleanEmail(body.email)
  const code = String(body.code || '').replace(/\D/g, '')
  const fullName = cleanName(body.fullName)
  if (!EMAIL_PATTERN.test(email) || code.length !== 6) return fail('CODE_INVALID', 'That code is not right. Please check it and try again.')

  const ip = getClientIp(request)
  if (ip && ipLimited(ip)) return fail('RATE_LIMITED', 'Too many requests. Please try again later.', 429)

  try {
    const applicant = await findApplicantByEmail(email)
    if (!applicant) return fail('CODE_INVALID', 'That code is not right. Please check it and try again.')
    await verifyCode(email, code)
    const name = fullName && fullName.length <= NAME_MAX_LENGTH && isPlausibleName(fullName) ? fullName : applicant.full_name
    const sessionToken = await startSession(applicant.id, name)
    const booking = await activeBookingFor(applicant.id)
    if (!booking) {
      const position = await openPositionIdForSlug(body.positionSlug)
      if (position) {
        await updateApplicant(applicant.id, { position_id: position.id }).catch((error) =>
          console.error('[applicants] saving the role failed:', error),
        )
      }
    }
    return json({
      ok: true,
      sessionToken,
      hasFiles: Boolean(applicant.resume_path && applicant.cover_letter_path),
      hasBooking: Boolean(booking),
    })
  } catch (error) {
    if (error instanceof ApplicantCodeError) {
      if (error.reason === 'expired') return fail('CODE_EXPIRED', 'This code has expired. Please request a new one.')
      if (error.reason === 'too_many_attempts') return fail('CODE_TOO_MANY', 'Too many wrong tries. Please request a new code.', 429)
      return fail('CODE_INVALID', 'That code is not right. Please check it and try again.')
    }
    return storeFailure(error, 'verify')
  }
}
