import { BRAND_CONFIG } from '@lib/brand'
import { isEmailConfigured, sendEmail } from '@lib/email/send.server'
import { notifyApplicantInterview } from '@lib/erp/notifyApplicant'
import {
  applicantBookedEmail,
  applicantCancelledEmail,
  applicantCodeEmail,
  applicantDeclinedEmail,
  applicantRequestedEmail,
  applicantRescheduledEmail,
  teamNoticeEmail,
} from '@lib/applicants/mail.server'
import { erpBaseUrl } from '@lib/erp/baseUrl'

import { positionTitleForApplicant } from '@lib/careers/careers.server'

import { formatSlotEt } from './slots'
import { bookingById, bookingHistory, cancelBookingRow, isActiveStatus, manageTokenFor, updateBookingCalendar, type BookingRow } from './store.server'

/*
 * Applicant interview mails (Resend, English) and the Google Calendar sync through Misaeng ERP Web.
 * Env (web): ERP_BASE_URL (or the old ELLIEO_ERP_BASE_URL; default https://www.ellieo.io) + MISAENG_ERP_NOTIFY_SECRET (same secret as the other
 * web → ERP notifications), MISAENG_INTERVIEW_MEET_URL (fallback Meet link when the calendar event could not be
 * made), MISAENG_APPLICANTS_NOTIFY_EMAIL (default simon@misaeng.com).
 */

const NOTIFY_EMAIL = () => process.env.MISAENG_APPLICANTS_NOTIFY_EMAIL?.trim() || 'simon@misaeng.com'
function erpWwwBaseUrl() {
  // ellieo.io 307-redirects to www.ellieo.io, and fetch drops the Authorization header on a cross-origin
  // redirect — call www directly so the ERP sees the secret
  return erpBaseUrl().replace('://ellieo.io', '://www.ellieo.io')
}

export function erpApplicantsUrl() {
  return `${erpWwwBaseUrl()}/admin/hiring/applicants`
}

/** English sender: the address of EMAIL_FROM with the name "Misaeng" (EMAIL_FROM itself is Korean) */
function applicantSender() {
  const configured = process.env.EMAIL_FROM_APPLICANTS?.trim()
  if (configured) return configured
  const fallback = process.env.EMAIL_FROM?.trim() || 'no-reply@misaeng.com'
  const address = fallback.match(/<([^>]+)>/)?.[1] || fallback
  return `Misaeng <${address}>`
}

function siteUrl() {
  return BRAND_CONFIG.siteUrl.replace(/\/+$/, '')
}

export function manageUrl(token: string) {
  return `${siteUrl()}/applicants/manage?token=${encodeURIComponent(token)}`
}

/** Local dev without RESEND_API_KEY: print the mail to the server log instead of failing (never in production). */
const devMailToLog = () => process.env.NODE_ENV !== 'production' && !isEmailConfigured()

async function send(to: string, subject: string, mail: { html: string; text: string }) {
  if (devMailToLog()) {
    console.info(`[applicants] (dev, no RESEND_API_KEY) mail to ${to}: ${subject}\n${mail.text}`)
    return
  }
  await sendEmail({ to, subject, html: mail.html, text: mail.text, from: applicantSender() })
}

/** Logs instead of throwing: a booking must never fail because a notice mail did */
async function sendQuietly(label: string, to: string, subject: string, mail: { html: string; text: string }) {
  try {
    await send(to, subject, mail)
  } catch (error) {
    console.error(`[applicants] ${label} mail failed:`, error)
  }
}

export async function sendApplicantCode(email: string, code: string) {
  await send(email, `${code} is your Misaeng verification code`, applicantCodeEmail(code))
}

/**
 * Interview REQUEST (new, or the applicant picked another time): the applicant gets "we'll confirm shortly", the team
 * gets the notice email + the Misaeng ERP app push (Super Admin). No calendar event until the owner confirms.
 */
export async function sendRequestMails(input: {
  newTime: boolean
  applicantId: string
  fullName: string
  email: string
  slotStart: string
  manageToken: string
  /** A confirmed interview being moved: its confirmed time (reschedule wording) */
  fromSlotStart?: string | null
}) {
  const when = formatSlotEt(input.slotStart)
  const fromWhen = input.fromSlotStart ? formatSlotEt(input.fromSlotStart) : null
  const position = await positionTitleForApplicant(input.applicantId)
  const applicantMail = applicantRequestedEmail({
    fullName: input.fullName,
    when,
    manageUrl: manageUrl(input.manageToken),
    newTime: input.newTime,
    position,
    fromWhen,
  })
  await sendQuietly(
    'applicant request',
    input.email,
    fromWhen
      ? `Reschedule requested: ${when} — we'll confirm shortly`
      : input.newTime
        ? `New interview time requested: ${when}`
        : `Interview requested: ${when} — we'll confirm shortly`,
    applicantMail,
  )

  const teamMail = teamNoticeEmail({
    eyebrow: fromWhen ? 'Reschedule requested' : input.newTime ? 'New time requested' : 'New interview request',
    title: input.fullName,
    intro: fromWhen
      ? `This applicant wants to move their confirmed interview (${fromWhen}). Confirm the new time in the ERP to move the calendar event (same Meet link); declining cancels the interview.`
      : input.newTime
        ? 'This applicant picked a new interview time. Confirm or decline it in the ERP — the time is held until then.'
        : 'A new interview request came in. Confirm or decline it in the ERP — the time is held until then.',
    fullName: input.fullName,
    email: input.email,
    when,
    position,
    buttons: [{ label: 'Open in ERP', url: erpApplicantsUrl() }],
  })
  const who = position ? `${input.fullName} · ${position}` : input.fullName
  await sendQuietly('team request notice', NOTIFY_EMAIL(), `[Applicants] Interview request — ${who} · ${when}`, teamMail)
  notifyApplicantInterview(input.newTime ? 'rerequested' : 'requested', input.fullName, when, position)
}

/**
 * The owner confirmed in the ERP (status booked, calendar event attempted there): "You're booked!" with the Meet link,
 * or "the link follows" when the event failed. `meetLinkOnly`: an ERP Retry made the event later — send the link.
 * Returns false when the booking is not confirmed (nothing sent).
 */
export async function sendConfirmedMail(bookingId: string, opts: { meetLinkOnly?: boolean } = {}) {
  const booking = await bookingById(bookingId)
  if (!booking || booking.status !== 'booked' || !booking.applicants) return false
  if (opts.meetLinkOnly && !booking.meet_url) return false
  const when = formatSlotEt(booking.slot_start)
  const meetUrl = booking.meet_url || process.env.MISAENG_INTERVIEW_MEET_URL?.trim() || null
  const position = await positionTitleForApplicant(booking.applicant_id)
  // Just confirmed a moved interview (the ERP wrote previous_slot_start and this time as the confirmed one)
  const history = opts.meetLinkOnly ? null : await bookingHistory(booking.id)
  const rescheduled =
    history &&
    history.reschedule_count > 0 &&
    history.previous_slot_start &&
    history.confirmed_slot_start &&
    Date.parse(history.confirmed_slot_start) === Date.parse(booking.slot_start)
  if (rescheduled) {
    const fromWhen = formatSlotEt(history.previous_slot_start!)
    const mail = applicantRescheduledEmail({
      fullName: booking.applicants.full_name,
      fromWhen,
      when,
      meetUrl,
      manageUrl: manageUrl(await manageTokenFor(booking.id)),
      position,
    })
    await send(booking.applicants.email, `Interview rescheduled: ${when}`, mail)
    return true
  }
  const mail = applicantBookedEmail({
    fullName: booking.applicants.full_name,
    when,
    meetUrl,
    manageUrl: manageUrl(await manageTokenFor(booking.id)),
    meetLinkOnly: opts.meetLinkOnly,
    position,
  })
  await send(booking.applicants.email, opts.meetLinkOnly ? `Your Google Meet link: ${when}` : `Interview confirmed: ${when}`, mail)
  return true
}

/** The owner declined the requested time: "please pick another time" with the manage link (→ a new request). */
export async function sendDeclinedMail(bookingId: string, note: string | null) {
  const booking = await bookingById(bookingId)
  if (!booking || booking.status !== 'declined' || !booking.applicants) return false
  const when = formatSlotEt(booking.slot_start)
  const mail = applicantDeclinedEmail({
    fullName: booking.applicants.full_name,
    when,
    note: note?.trim().slice(0, 500) || null,
    pickUrl: manageUrl(await manageTokenFor(booking.id)),
    position: await positionTitleForApplicant(booking.applicant_id),
  })
  await send(booking.applicants.email, `Could you pick another interview time?`, mail)
  return true
}

export async function sendCancellationMails(input: {
  applicantId: string
  fullName: string
  email: string
  slotStart: string
  byTeam: boolean
  wasRequest: boolean
  manageToken: string | null
}) {
  const when = formatSlotEt(input.slotStart)
  const position = await positionTitleForApplicant(input.applicantId)
  const applicantMail = applicantCancelledEmail({
    fullName: input.fullName,
    when,
    position,
    byTeam: input.byTeam,
    wasRequest: input.wasRequest,
    // A cancelled booking's link can't book again; a new booking starts on /applicants
    bookUrl: `${siteUrl()}/applicants`,
  })
  await sendQuietly('applicant cancellation', input.email, `Interview cancelled: ${when}`, applicantMail)
  if (!input.byTeam) {
    const teamMail = teamNoticeEmail({
      eyebrow: input.wasRequest ? 'Request cancelled' : 'Interview cancelled',
      title: input.fullName,
      intro: `The applicant cancelled their ${input.wasRequest ? 'interview request' : 'confirmed interview'}. The time is open again.`,
      fullName: input.fullName,
      email: input.email,
      when,
      position,
      buttons: [{ label: 'Open in ERP', url: erpApplicantsUrl() }],
    })
    const who = position ? `${input.fullName} · ${position}` : input.fullName
    await sendQuietly('team cancellation', NOTIFY_EMAIL(), `[Applicants] Cancelled — ${who} · ${when}`, teamMail)
    notifyApplicantInterview('cancelled', input.fullName, when, position)
  }
}

/**
 * Asks Misaeng ERP Web to bring the Google Calendar event in line with the booking (create with a Meet link, move, or
 * delete when cancelled). Never throws; returns the Meet link when the event exists. On failure the booking is
 * marked calendar_status = 'failed' so the ERP shows "Calendar not created — Retry".
 */
export async function syncInterviewCalendar(booking: Pick<BookingRow, 'id' | 'status'>): Promise<{ meetUrl: string | null }> {
  const secret = process.env.MISAENG_ERP_NOTIFY_SECRET?.trim()
  const fail = async (reason: string) => {
    console.error(`[applicants] calendar sync for ${booking.id} failed: ${reason}`)
    if (booking.status === 'booked') {
      await updateBookingCalendar(booking.id, { calendar_status: 'failed', calendar_error: reason.slice(0, 300) }).catch(() => {})
    }
    return { meetUrl: null }
  }
  if (!secret) return fail('MISAENG_ERP_NOTIFY_SECRET is not set')
  try {
    const res = await fetch(`${erpWwwBaseUrl()}/api/misaeng-admin/applicants/calendar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` },
      body: JSON.stringify({ bookingId: booking.id }),
      // Insert + Meet + a re-read can take several seconds on a cold start: a short timeout here used to mark a booking
      // 'failed' while the ERP was still creating the event
      signal: AbortSignal.timeout(25_000),
    })
    const data = (await res.json().catch(() => null)) as { eventId?: string; meetUrl?: string | null; htmlLink?: string | null; error?: string } | null
    if (!res.ok) return fail(data?.error || `ERP ${res.status}`)
    if (booking.status === 'booked' && data?.eventId) {
      // The ERP stores these too; written here as well so the row is right even if the ERP write lagged
      await updateBookingCalendar(booking.id, {
        calendar_event_id: data.eventId,
        meet_url: data.meetUrl || null,
        calendar_html_link: data.htmlLink || null,
        calendar_status: 'created',
        calendar_error: null,
      }).catch(() => {})
    }
    return { meetUrl: data?.meetUrl || null }
  } catch (error) {
    return fail((error as Error)?.message || 'network error')
  }
}

/**
 * Cancels a request or confirmed booking (applicant link or ERP), deletes the calendar event if there was one, and
 * mails. Null = it was not active.
 */
export async function cancelBooking(id: string, by: 'applicant' | string) {
  const before = await bookingById(id)
  if (!before || !isActiveStatus(before.status)) return null
  const cancelled = await cancelBookingRow(id, by)
  if (!cancelled) return null
  if (before.calendar_event_id) await syncInterviewCalendar(cancelled)
  if (before.applicants) {
    await sendCancellationMails({
      applicantId: before.applicant_id,
      fullName: before.applicants.full_name,
      email: before.applicants.email,
      slotStart: before.slot_start,
      byTeam: by !== 'applicant',
      wasRequest: before.status === 'requested',
      manageToken: await manageTokenFor(id).catch(() => null),
    })
  }
  return cancelled
}
