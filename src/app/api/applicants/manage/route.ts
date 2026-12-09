import { getClientIp } from '@lib/consent/requestMeta'
import { cancelBooking, sendRequestMails, syncInterviewCalendar } from '@lib/applicants/flow.server'
import { createWindowLimiter, fail, json, storeFailure } from '@lib/applicants/guard.server'
import { normalizeBookableSlot } from '@lib/applicants/slots'
import {
  activeBookingFor,
  ApplicantStoreError,
  bookingForManageToken,
  bookingHistory,
  insertBooking,
  isActiveStatus,
  isSlotBlocked,
  rerequestBooking,
} from '@lib/applicants/store.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const ipLimited = createWindowLimiter(10 * 60_000, 30)

const SLOT_UNAVAILABLE = () => fail('SLOT_UNAVAILABLE', 'That time is no longer available. Please pick another one.', 409)
const SLOT_TAKEN = () => fail('SLOT_TAKEN', 'Someone just took that time. Please pick another one.', 409)
const NOT_ACTIVE = () => fail('NOT_ACTIVE', 'This interview can no longer be changed.', 409)

/**
 * GET /api/applicants/manage?token= → { booking: { slotStart, status, fullName, meetUrl, past, canChange, canRebook } } · 404
 * status: requested (awaiting the owner) · booked (confirmed) · declined · cancelled.
 */
export async function GET(request: Request) {
  const ip = getClientIp(request)
  if (ip && ipLimited(ip)) return fail('RATE_LIMITED', 'Too many requests. Please try again later.', 429)
  const token = new URL(request.url).searchParams.get('token') || ''
  try {
    const booking = await bookingForManageToken(token)
    if (!booking) return fail('NOT_FOUND', 'This link is not valid.', 404)
    const future = Date.parse(booking.slot_start) > Date.now()
    return json({
      booking: {
        slotStart: booking.slot_start,
        status: booking.status,
        fullName: booking.applicants?.full_name || '',
        meetUrl: booking.status === 'booked' ? booking.meet_url || process.env.MISAENG_INTERVIEW_MEET_URL?.trim() || null : null,
        past: !future,
        canChange: isActiveStatus(booking.status) && future,
        // Declined / cancelled: pick a new time from this link (a new request), unless another one is already active
        canRebook: booking.status === 'declined' && !(await activeBookingFor(booking.applicant_id)),
      },
    })
  } catch (error) {
    return storeFailure(error, 'manage get')
  }
}

/**
 * POST { token, action } → 200 { ok, slotStart?, token? } · 400 · 404 · 409
 *   cancel                 a request or a confirmed interview (before it starts)
 *   reschedule {slotStart} a request or a confirmed interview → the same row as a NEW REQUEST at that time; the owner
 *                          confirms again. A confirmed interview keeps its Google event + Meet link meanwhile (the ERP
 *                          marks it "Reschedule requested", no mail); confirming moves it, declining deletes it.
 *   rebook {slotStart}     after a decline / cancel → a new request (new row; its manage token is returned)
 */
export async function POST(request: Request) {
  const ip = getClientIp(request)
  if (ip && ipLimited(ip)) return fail('RATE_LIMITED', 'Too many requests. Please try again later.', 429)
  const body = ((await request.json().catch(() => null)) || {}) as Record<string, unknown>
  try {
    const booking = await bookingForManageToken(String(body.token || ''))
    if (!booking) return fail('NOT_FOUND', 'This link is not valid.', 404)
    const fullName = booking.applicants?.full_name || ''
    const email = booking.applicants?.email || ''

    if (body.action === 'rebook') {
      // Only a declined request is re-picked from its link; a cancelled interview stays cancelled (book again on /applicants)
      if (booking.status !== 'declined') return NOT_ACTIVE()
      const slotStart = normalizeBookableSlot(body.slotStart)
      if (!slotStart || (await isSlotBlocked(slotStart))) return SLOT_UNAVAILABLE()
      if (await activeBookingFor(booking.applicant_id)) {
        return fail('ALREADY_BOOKED', 'You already have an interview requested or booked. Use the link in your latest email to change it.', 409)
      }
      let created
      try {
        created = await insertBooking(booking.applicant_id, slotStart, fullName)
      } catch (error) {
        if (error instanceof ApplicantStoreError && error.isUniqueViolation) {
          if (await activeBookingFor(booking.applicant_id)) {
            return fail('ALREADY_BOOKED', 'You already have an interview requested or booked. Use the link in your latest email to change it.', 409)
          }
          return SLOT_TAKEN()
        }
        throw error
      }
      await sendRequestMails({ newTime: true, applicantId: booking.applicant_id, fullName, email, slotStart, manageToken: created.manageToken })
      return json({ ok: true, slotStart, token: created.manageToken })
    }

    if (!isActiveStatus(booking.status) || Date.parse(booking.slot_start) <= Date.now()) return NOT_ACTIVE()

    if (body.action === 'cancel') {
      await cancelBooking(booking.id, 'applicant')
      return json({ ok: true })
    }

    if (body.action === 'reschedule') {
      const slotStart = normalizeBookableSlot(body.slotStart)
      if (!slotStart || (await isSlotBlocked(slotStart))) return SLOT_UNAVAILABLE()
      if (slotStart === new Date(booking.slot_start).toISOString()) return json({ ok: true, slotStart })
      let moved
      try {
        moved = await rerequestBooking(booking.id, slotStart)
      } catch (error) {
        if (error instanceof ApplicantStoreError && error.isUniqueViolation) return SLOT_TAKEN()
        throw error
      }
      if (!moved) return NOT_ACTIVE()
      // Was confirmed: the ERP marks the kept Google event "Reschedule requested" (no mail to the applicant)
      if (moved.calendar_event_id && moved.calendar_status !== 'deleted') await syncInterviewCalendar(moved)
      const history = await bookingHistory(booking.id).catch(() => null)
      await sendRequestMails({
        newTime: true,
        applicantId: booking.applicant_id,
        fullName,
        email,
        slotStart,
        manageToken: String(body.token),
        fromSlotStart: history?.confirmed_slot_start || null,
      })
      return json({ ok: true, slotStart })
    }

    return fail('INVALID_INPUT', 'Unknown action.')
  } catch (error) {
    return storeFailure(error, 'manage post')
  }
}
