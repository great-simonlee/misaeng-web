import { NextResponse } from 'next/server'

import { sendConfirmedMail, sendDeclinedMail } from '@lib/applicants/flow.server'
import { isInternalAuthorized, UNAUTHORIZED_INTERNAL } from '@lib/points/http.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * POST /api/internal/applicants/notify (ERP → Applicants, after it changed the booking) → { ok } · 400 · 409 · 500
 *   { bookingId, kind: 'confirmed' }  "You're booked!" with the Meet link (or "the link follows")
 *   { bookingId, kind: 'meet_link' }  the calendar event was made later (ERP Retry): the Meet link email
 *   { bookingId, kind: 'declined', note? }  "Not available at that time — pick another time" + the manage link
 * The mail reads the booking from the database, so it always matches what the ERP saved.
 */
export async function POST(request: Request) {
  if (!isInternalAuthorized(request)) return UNAUTHORIZED_INTERNAL()
  const body = ((await request.json().catch(() => null)) || {}) as Record<string, unknown>
  const bookingId = String(body.bookingId || '')
  if (!/^[0-9a-f-]{36}$/i.test(bookingId)) return NextResponse.json({ error: 'bookingId is required.' }, { status: 400 })
  const kind = String(body.kind || '')
  try {
    let sent = false
    if (kind === 'confirmed' || kind === 'meet_link') sent = await sendConfirmedMail(bookingId, { meetLinkOnly: kind === 'meet_link' })
    else if (kind === 'declined') sent = await sendDeclinedMail(bookingId, typeof body.note === 'string' ? body.note : null)
    else return NextResponse.json({ error: 'kind must be confirmed, meet_link or declined.' }, { status: 400 })
    if (!sent) return NextResponse.json({ error: 'The booking is not in the right state for this email.' }, { status: 409 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[internal/applicants/notify]', error)
    return NextResponse.json({ error: 'Email failed.' }, { status: 500 })
  }
}
