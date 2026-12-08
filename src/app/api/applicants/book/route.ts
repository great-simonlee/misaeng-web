import { getClientIp } from '@lib/consent/requestMeta'
import { sendRequestMails } from '@lib/applicants/flow.server'
import { createWindowLimiter, fail, json, storeFailure } from '@lib/applicants/guard.server'
import { normalizeBookableSlot } from '@lib/applicants/slots'
import { activeBookingFor, applicantForSession, ApplicantStoreError, insertBooking, isSlotBlocked } from '@lib/applicants/store.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const ipLimited = createWindowLimiter(10 * 60_000, 10)

/**
 * Step 4: POST { sessionToken, slotStart } → 200 { ok, slotStart, status: 'requested' } · 400 · 401 · 409
 * Needs a verified email and both files. Creates an interview REQUEST: the slot is held (partial unique indexes on
 * requested + booked make a double booking impossible, 409 SLOT_TAKEN) until the owner confirms or declines it in the
 * ERP. Mails the applicant ("we'll confirm shortly") and the team (+ ERP app push). No calendar event yet.
 */
export async function POST(request: Request) {
  const ip = getClientIp(request)
  if (ip && ipLimited(ip)) return fail('RATE_LIMITED', 'Too many requests. Please try again later.', 429)
  const body = ((await request.json().catch(() => null)) || {}) as Record<string, unknown>
  const slotStart = normalizeBookableSlot(body.slotStart)
  if (!slotStart) return fail('SLOT_UNAVAILABLE', 'That time is no longer available. Please pick another one.', 409)

  try {
    const applicant = await applicantForSession(String(body.sessionToken || ''))
    if (!applicant) return fail('SESSION_EXPIRED', 'Your session has expired. Please verify your email again.', 401)
    if (!applicant.resume_path || !applicant.cover_letter_path) {
      return fail('FILES_REQUIRED', 'Please attach your resume and cover letter as PDF files.')
    }
    if (await activeBookingFor(applicant.id)) {
      return fail('ALREADY_BOOKED', 'You already have an interview requested or booked. Use the link in your email to change it.', 409)
    }
    if (await isSlotBlocked(slotStart)) return fail('SLOT_UNAVAILABLE', 'That time is no longer available. Please pick another one.', 409)

    let created
    try {
      created = await insertBooking(applicant.id, slotStart, applicant.full_name)
    } catch (error) {
      if (error instanceof ApplicantStoreError && error.isUniqueViolation) {
        if (await activeBookingFor(applicant.id)) {
          return fail('ALREADY_BOOKED', 'You already have an interview requested or booked. Use the link in your email to change it.', 409)
        }
        return fail('SLOT_TAKEN', 'Someone just took that time. Please pick another one.', 409)
      }
      throw error
    }

    await sendRequestMails({
      newTime: false,
      applicantId: applicant.id,
      fullName: applicant.full_name,
      email: applicant.email,
      slotStart,
      manageToken: created.manageToken,
    })
    return json({ ok: true, slotStart, status: 'requested' })
  } catch (error) {
    return storeFailure(error, 'book')
  }
}
