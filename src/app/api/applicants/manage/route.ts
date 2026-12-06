import { getClientIp } from '@lib/consent/requestMeta'
import { cancelBooking, sendBookingMails, syncInterviewCalendar } from '@lib/applicants/flow.server'
import { createWindowLimiter, fail, json, storeFailure } from '@lib/applicants/guard.server'
import { normalizeBookableSlot } from '@lib/applicants/slots'
import { ApplicantStoreError, bookingForManageToken, isSlotBlocked, moveBooking } from '@lib/applicants/store.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const ipLimited = createWindowLimiter(10 * 60_000, 30)

/** GET /api/applicants/manage?token= → { booking: { slotStart, status, fullName, meetUrl, canChange } } · 404 */
export async function GET(request: Request) {
  const ip = getClientIp(request)
  if (ip && ipLimited(ip)) return fail('RATE_LIMITED', 'Too many requests. Please try again later.', 429)
  const token = new URL(request.url).searchParams.get('token') || ''
  try {
    const booking = await bookingForManageToken(token)
    if (!booking) return fail('NOT_FOUND', 'This link is not valid.', 404)
    return json({
      booking: {
        slotStart: booking.slot_start,
        status: booking.status,
        fullName: booking.applicants?.full_name || '',
        meetUrl: booking.status === 'booked' ? booking.meet_url || process.env.MISAENG_INTERVIEW_MEET_URL?.trim() || null : null,
        canChange: booking.status === 'booked' && Date.parse(booking.slot_start) > Date.now(),
      },
    })
  } catch (error) {
    return storeFailure(error, 'manage get')
  }
}

/**
 * POST { token, action: 'cancel' } or { token, action: 'reschedule', slotStart } → 200 { ok, slotStart? } · 400 · 404 · 409
 * Reschedule keeps the same booking (and link); the slot index rejects a taken time. A booking can be moved to
 * another bookable slot (12 hours ahead) and cancelled any time before it starts.
 */
export async function POST(request: Request) {
  const ip = getClientIp(request)
  if (ip && ipLimited(ip)) return fail('RATE_LIMITED', 'Too many requests. Please try again later.', 429)
  const body = ((await request.json().catch(() => null)) || {}) as Record<string, unknown>
  try {
    const booking = await bookingForManageToken(String(body.token || ''))
    if (!booking) return fail('NOT_FOUND', 'This link is not valid.', 404)
    if (booking.status !== 'booked' || Date.parse(booking.slot_start) <= Date.now()) {
      return fail('NOT_ACTIVE', 'This interview can no longer be changed.', 409)
    }

    if (body.action === 'cancel') {
      await cancelBooking(booking.id, 'applicant')
      return json({ ok: true })
    }

    if (body.action === 'reschedule') {
      const slotStart = normalizeBookableSlot(body.slotStart)
      if (!slotStart || (await isSlotBlocked(slotStart))) {
        return fail('SLOT_UNAVAILABLE', 'That time is no longer available. Please pick another one.', 409)
      }
      if (slotStart === new Date(booking.slot_start).toISOString()) return json({ ok: true, slotStart })
      let moved
      try {
        moved = await moveBooking(booking.id, slotStart)
      } catch (error) {
        if (error instanceof ApplicantStoreError && error.isUniqueViolation) {
          return fail('SLOT_TAKEN', 'Someone just booked that time. Please pick another one.', 409)
        }
        throw error
      }
      if (!moved) return fail('NOT_ACTIVE', 'This interview can no longer be changed.', 409)
      const { meetUrl } = await syncInterviewCalendar(moved)
      await sendBookingMails({
        kind: 'rescheduled',
        fullName: booking.applicants?.full_name || '',
        email: booking.applicants?.email || '',
        slotStart,
        manageToken: String(body.token),
        meetUrl: meetUrl || booking.meet_url,
      })
      return json({ ok: true, slotStart })
    }

    return fail('INVALID_INPUT', 'Unknown action.')
  } catch (error) {
    return storeFailure(error, 'manage post')
  }
}
