import { getClientIp } from '@lib/consent/requestMeta'
import { sendBookingMails, syncInterviewCalendar } from '@lib/applicants/flow.server'
import { createWindowLimiter, fail, json, storeFailure } from '@lib/applicants/guard.server'
import { normalizeBookableSlot } from '@lib/applicants/slots'
import { activeBookingFor, applicantForSession, ApplicantStoreError, insertBooking, isSlotBlocked } from '@lib/applicants/store.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const ipLimited = createWindowLimiter(10 * 60_000, 10)

/**
 * Step 4: POST { sessionToken, slotStart } → 200 { ok, slotStart, meetUrl } · 400 · 401 · 409
 * Needs a verified email and both files. One active booking per applicant; the DB's partial unique indexes make a
 * double booking impossible (409 SLOT_TAKEN). Then the Google Calendar event (via ERP) and the mails.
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
      return fail('ALREADY_BOOKED', 'You already have an interview booked. Use the link in your confirmation email to change it.', 409)
    }
    if (await isSlotBlocked(slotStart)) return fail('SLOT_UNAVAILABLE', 'That time is no longer available. Please pick another one.', 409)

    let created
    try {
      created = await insertBooking(applicant.id, slotStart)
    } catch (error) {
      if (error instanceof ApplicantStoreError && error.isUniqueViolation) {
        if (await activeBookingFor(applicant.id)) {
          return fail('ALREADY_BOOKED', 'You already have an interview booked. Use the link in your confirmation email to change it.', 409)
        }
        return fail('SLOT_TAKEN', 'Someone just booked that time. Please pick another one.', 409)
      }
      throw error
    }

    const { meetUrl } = await syncInterviewCalendar(created.booking)
    await sendBookingMails({
      kind: 'booked',
      fullName: applicant.full_name,
      email: applicant.email,
      slotStart,
      manageToken: created.manageToken,
      meetUrl,
    })
    return json({ ok: true, slotStart, meetUrl: meetUrl || process.env.MISAENG_INTERVIEW_MEET_URL?.trim() || null })
  } catch (error) {
    return storeFailure(error, 'book')
  }
}
