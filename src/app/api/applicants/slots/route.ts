import { json, storeFailure } from '@lib/applicants/guard.server'
import { bookableSlotStarts, INTERVIEW_SLOT_MINUTES } from '@lib/applicants/slots'
import { unavailableSlotStarts } from '@lib/applicants/store.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * GET /api/applicants/slots → { slots: [{ start (ISO), available }], minutes }
 * The next 3 weeks, Mon–Fri 11:00–16:00 starts (ET), not within 12 hours. Booked / blocked = unavailable.
 * No personal data.
 */
export async function GET() {
  const starts = bookableSlotStarts()
  if (starts.length === 0) return json({ slots: [], minutes: INTERVIEW_SLOT_MINUTES })
  try {
    const taken = await unavailableSlotStarts(starts[0], starts[starts.length - 1])
    return json({ slots: starts.map((start) => ({ start, available: !taken.has(start) })), minutes: INTERVIEW_SLOT_MINUTES })
  } catch (error) {
    return storeFailure(error, 'slots')
  }
}
