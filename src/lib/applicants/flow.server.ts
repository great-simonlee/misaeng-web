import { BRAND_CONFIG } from '@lib/brand'
import { codeEmail, isEmailConfigured, noticeEmail, sendEmail } from '@lib/email/send.server'
import { notifyApplicantInterview } from '@lib/erp/notifyApplicant'

import { formatSlotEt } from './slots'
import { bookingById, cancelBookingRow, updateBookingCalendar, type BookingRow } from './store.server'

/*
 * Applicant interview mails (Resend, English) and the Google Calendar sync through ellieo-erp.
 * Env (web): ELLIEO_ERP_BASE_URL (default https://ellieo.io) + MISAENG_ERP_NOTIFY_SECRET (same secret as the other
 * web → ERP notifications), MISAENG_INTERVIEW_MEET_URL (fallback Meet link when the calendar event could not be
 * made), MISAENG_APPLICANTS_NOTIFY_EMAIL (default simon@misaeng.com).
 */

const NOTIFY_EMAIL = () => process.env.MISAENG_APPLICANTS_NOTIFY_EMAIL?.trim() || 'simon@misaeng.com'
const FOOTER = 'Misaeng LLC · New York · Questions? Reply to this email or write to info@misaeng.com.'

function erpBaseUrl() {
  return (process.env.ELLIEO_ERP_BASE_URL || 'https://ellieo.io').replace(/\/+$/, '')
}

export function erpApplicantsUrl() {
  return `${erpBaseUrl()}/misaeng/applicants`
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
  const mail = codeEmail({
    title: 'Your Misaeng verification code',
    lines: ['Enter this code on misaeng.com/applicants to verify your email and book your interview.'],
    code,
    footer: 'The code is valid for 10 minutes. If you did not request it, you can ignore this email. — Misaeng',
  })
  await send(email, `${code} is your Misaeng verification code`, mail)
}

function meetLines(meetUrl: string | null) {
  const url = meetUrl || process.env.MISAENG_INTERVIEW_MEET_URL?.trim() || ''
  return url
    ? [`Google Meet: ${url}`]
    : ['We will send you the Google Meet link separately before the interview.']
}

export async function sendBookingMails(input: {
  kind: 'booked' | 'rescheduled'
  fullName: string
  email: string
  slotStart: string
  manageToken: string | null
  meetUrl: string | null
}) {
  const when = formatSlotEt(input.slotStart)
  const verb = input.kind === 'booked' ? 'confirmed' : 'rescheduled'
  const applicantMail = noticeEmail({
    title: `Your interview is ${verb}`,
    lines: [
      `Hi ${input.fullName},`,
      `Thank you for applying to Misaeng. Your 1-hour interview is ${verb} for:`,
      when,
      ...meetLines(input.meetUrl),
      'Need to cancel or pick another time? Use the button below.',
    ],
    ...(input.manageToken ? { button: { label: 'Cancel or reschedule', url: manageUrl(input.manageToken) } } : {}),
    footer: FOOTER,
  })
  await sendQuietly('applicant confirmation', input.email, `Interview ${verb}: ${when}`, applicantMail)

  const teamMail = noticeEmail({
    title: `Interview ${verb}: ${input.fullName}`,
    lines: [`Name: ${input.fullName}`, `Email: ${input.email}`, `Time: ${when}`, ...(input.meetUrl ? [`Meet: ${input.meetUrl}`] : ['Calendar event: not created (retry in the ERP)'])],
    button: { label: 'Open Applicants in ERP', url: erpApplicantsUrl() },
    footer: 'misaeng.com/applicants',
  })
  await sendQuietly('team notice', NOTIFY_EMAIL(), `[Applicants] ${input.fullName} — ${when}`, teamMail)
  notifyApplicantInterview(input.kind, input.fullName, when)
}

export async function sendCancellationMails(input: { fullName: string; email: string; slotStart: string; byTeam: boolean }) {
  const when = formatSlotEt(input.slotStart)
  const applicantMail = noticeEmail({
    title: 'Your interview was cancelled',
    lines: [
      `Hi ${input.fullName},`,
      input.byTeam
        ? `We had to cancel your interview on ${when}. We are sorry for the inconvenience. You can book another time on our applicants page.`
        : `Your interview on ${when} is cancelled. You can book another time on our applicants page whenever you like.`,
    ],
    button: { label: 'Book another time', url: `${siteUrl()}/applicants` },
    footer: FOOTER,
  })
  await sendQuietly('applicant cancellation', input.email, `Interview cancelled: ${when}`, applicantMail)
  if (!input.byTeam) {
    const teamMail = noticeEmail({
      title: `Interview cancelled: ${input.fullName}`,
      lines: [`Name: ${input.fullName}`, `Email: ${input.email}`, `Time: ${when}`, 'Cancelled by the applicant.'],
      button: { label: 'Open Applicants in ERP', url: erpApplicantsUrl() },
      footer: 'misaeng.com/applicants',
    })
    await sendQuietly('team cancellation', NOTIFY_EMAIL(), `[Applicants] Cancelled — ${input.fullName}`, teamMail)
    notifyApplicantInterview('cancelled', input.fullName, when)
  }
}

/**
 * Asks ellieo-erp to bring the Google Calendar event in line with the booking (create with a Meet link, move, or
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
    const res = await fetch(`${erpBaseUrl()}/api/misaeng-admin/applicants/calendar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` },
      body: JSON.stringify({ bookingId: booking.id }),
      signal: AbortSignal.timeout(10_000),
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

/** Cancels a booking (applicant link or ERP), deletes the calendar event and mails. Null = it was not active. */
export async function cancelBooking(id: string, by: 'applicant' | string) {
  const before = await bookingById(id)
  if (!before || before.status !== 'booked') return null
  const cancelled = await cancelBookingRow(id, by)
  if (!cancelled) return null
  await syncInterviewCalendar(cancelled)
  if (before.applicants) {
    await sendCancellationMails({
      fullName: before.applicants.full_name,
      email: before.applicants.email,
      slotStart: before.slot_start,
      byTeam: by !== 'applicant',
    })
  }
  return cancelled
}
