import { NextResponse } from 'next/server'

import { cancelBooking } from '@lib/applicants/flow.server'
import { internalActor, isInternalAuthorized, UNAUTHORIZED_INTERNAL } from '@lib/points/http.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * POST /api/internal/applicants/cancel (ERP → Applicants → Cancel booking) { bookingId } → { ok } · 404
 * Cancels the request or booking, deletes the Google Calendar event if any (through the ERP) and emails the applicant.
 */
export async function POST(request: Request) {
  if (!isInternalAuthorized(request)) return UNAUTHORIZED_INTERNAL()
  const body = ((await request.json().catch(() => null)) || {}) as Record<string, unknown>
  const bookingId = String(body.bookingId || '')
  if (!/^[0-9a-f-]{36}$/i.test(bookingId)) return NextResponse.json({ error: 'bookingId is required.' }, { status: 400 })
  try {
    const cancelled = await cancelBooking(bookingId, `erp:${internalActor(request, body)}`)
    if (!cancelled) return NextResponse.json({ error: 'Booking not found or already cancelled.' }, { status: 404 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[internal/applicants/cancel]', error)
    return NextResponse.json({ error: 'Cancel failed.' }, { status: 500 })
  }
}
