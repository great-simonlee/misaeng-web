/**
 * Applicant emails (misaeng.com/applicants), in the site's look: a dark navy header with the Misaeng mark, an
 * eyebrow, the title and an orange rule, then a white body. Table layout + inline styles only (mail clients).
 */

const NAVY = '#0f172a'
const ORANGE = '#f64310'
const LOGO_URL = 'https://misaeng.com/img/ms_logo.png'

const esc = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI','Apple SD Gothic Neo','Pretendard',Roboto,Helvetica,Arial,sans-serif"

function shell(input: { preheader: string; eyebrow: string; title: string; body: string; footer: string }) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:0;background:#eef1f5;font-family:${FONT};color:${NAVY}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(input.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f5;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;border-radius:24px;overflow:hidden;background:#ffffff;box-shadow:0 8px 30px rgba(15,23,42,0.08)">
<tr><td align="center" style="background:${NAVY};background-image:linear-gradient(160deg,#111c33 0%,#0b1120 100%);padding:36px 28px 30px">
  <img src="${LOGO_URL}" width="56" height="56" alt="Misaeng" style="display:block;border:0;width:56px;height:56px">
  <div style="margin-top:18px;font-size:11px;font-weight:700;letter-spacing:4px;color:#94a3b8;text-transform:uppercase">${esc(input.eyebrow)}</div>
  <div style="margin-top:8px;font-size:26px;line-height:1.25;font-weight:800;letter-spacing:-0.5px;color:#ffffff">${esc(input.title)}</div>
  <div style="margin:18px auto 0;width:48px;height:3px;border-radius:3px;background:${ORANGE}"></div>
</td></tr>
<tr><td style="padding:32px 32px 8px">${input.body}</td></tr>
<tr><td style="padding:8px 32px 28px">
  <div style="border-top:1px solid #e2e8f0;padding-top:18px;font-size:12px;line-height:1.7;color:#94a3b8">${input.footer}</div>
</td></tr>
</table>
<div style="margin-top:16px;font-size:11px;color:#94a3b8">Misaeng LLC · New York · <a href="https://misaeng.com" style="color:#94a3b8">misaeng.com</a></div>
</td></tr></table></body></html>`
}

const p = (text: string, extra = '') => `<p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#334155;${extra}">${text}</p>`

function button(label: string, url: string, tone: 'primary' | 'ghost' = 'primary') {
  const style =
    tone === 'primary'
      ? `background:${ORANGE};color:#ffffff;border:1px solid ${ORANGE}`
      : `background:#ffffff;color:${NAVY};border:1px solid #cbd5e1`
  return `<a href="${esc(url)}" style="display:inline-block;${style};text-decoration:none;font-weight:700;font-size:15px;border-radius:999px;padding:13px 26px">${esc(label)}</a>`
}

/** 6-digit verification code: each digit in its own box. */
export function applicantCodeEmail(code: string) {
  const digits = code
    .split('')
    .map((d) => `<td align="center" style="padding:0 4px"><div style="width:44px;height:56px;line-height:56px;border-radius:12px;background:#fff4ef;border:1px solid #ffd9c9;font-size:28px;font-weight:800;color:${ORANGE};font-family:${FONT}">${esc(d)}</div></td>`)
    .join('')
  const body = `${p('Thanks for applying to Misaeng. Enter this code on the applicants page to verify your email and book your interview.')}
<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:22px auto 10px"><tr>${digits}</tr></table>
<div style="text-align:center;font-size:12px;color:#64748b;margin-bottom:22px">Valid for <b style="color:#334155">10 minutes</b></div>
<div style="text-align:center;margin-bottom:8px">${button('Go to misaeng.com/applicants', 'https://misaeng.com/applicants', 'ghost')}</div>`
  const html = shell({
    preheader: `${code} is your Misaeng verification code`,
    eyebrow: 'Interview booking',
    title: 'Your verification code',
    body,
    footer: "If you didn't request this code, you can ignore this email — no one can book without it.",
  })
  const text = [`Your Misaeng verification code: ${code}`, '', 'Enter it on https://misaeng.com/applicants to verify your email and book your interview.', 'The code is valid for 10 minutes.', '', "If you didn't request it, you can ignore this email."].join('\n')
  return { html, text }
}

type DetailRow = { label: string; value: string; href?: string; struck?: boolean }

function detailCard(rows: DetailRow[]) {
  const cells = rows
    .map(
      (r, i) => `<tr><td style="padding:${i ? '12px' : '0'} 0 0;font-size:11px;font-weight:700;letter-spacing:1.5px;color:#94a3b8;text-transform:uppercase">${esc(r.label)}</td></tr>
<tr><td style="padding:4px 0 0;font-size:16px;font-weight:700;color:${r.struck ? '#94a3b8;text-decoration:line-through' : NAVY};${r.href ? 'word-break:break-all;' : ''}">${r.href ? `<a href="${esc(r.href)}" style="color:${ORANGE};text-decoration:none">${esc(r.value)}</a>` : esc(r.value)}</td></tr>`,
    )
    .join('')
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 22px;background:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid ${ORANGE};border-radius:14px"><tr><td style="padding:18px 20px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${cells}</table></td></tr></table>`
}

const SUPPORT_FOOTER = 'Questions? Reply to this email or write to <a href="mailto:info@misaeng.com" style="color:#64748b">info@misaeng.com</a>.'

/** Small status pill above the card ("Awaiting confirmation", "Confirmed", …) */
function pill(label: string, tone: 'amber' | 'green' | 'red' | 'slate') {
  const colors = {
    amber: 'background:#fff7ed;color:#c2410c;border:1px solid #fed7aa',
    green: 'background:#ecfdf5;color:#047857;border:1px solid #a7f3d0',
    red: 'background:#fef2f2;color:#b91c1c;border:1px solid #fecaca',
    slate: 'background:#f1f5f9;color:#475569;border:1px solid #e2e8f0',
  }[tone]
  return `<div style="margin:0 0 12px"><span style="display:inline-block;${colors};border-radius:999px;padding:5px 12px;font-size:12px;font-weight:700;letter-spacing:0.2px">${esc(label)}</span></div>`
}

/** "Tuesday, December 8, 2026 · 12:00 PM – 1:00 PM ET" → Date + Time rows */
function whenRows(when: string): { label: string; value: string; href?: string }[] {
  const [datePart, timePart] = when.split(' · ')
  return timePart
    ? [
        { label: 'Date', value: datePart },
        { label: 'Time', value: `${timePart} · 1 hour` },
      ]
    : [{ label: 'When', value: when }]
}

/** Detail rows: the role applied for (when known) first, then the time */
function bookingRows(when: string, position: string | null | undefined) {
  return [...(position ? [{ label: 'Role', value: position }] : []), ...whenRows(when)]
}

/** Reschedule card: the old time struck through, then the new one (role first when known) */
function rescheduleRows(fromWhen: string, when: string, position: string | null | undefined, newLabel = 'New time'): DetailRow[] {
  return [
    ...(position ? [{ label: 'Role', value: position }] : []),
    { label: 'Previous time', value: fromWhen, struck: true },
    { label: newLabel, value: `${when} · 1 hour` },
  ]
}

const center = (html: string, margin = '8px 0 6px') => `<div style="text-align:center;margin:${margin}">${html}</div>`

/** Request received (new or a new time picked): the time, "we'll confirm shortly", Cancel / change time. */
export function applicantRequestedEmail(input: {
  fullName: string
  when: string
  manageUrl: string | null
  newTime: boolean
  position?: string | null
  /** A confirmed interview being moved: its confirmed time */
  fromWhen?: string | null
}) {
  const body = `${p(`Hi ${esc(input.fullName)},`)}
${p(
  input.fromWhen
    ? `Thanks — we got your request to reschedule your interview from <b style="color:#0f172a">${esc(input.fromWhen)}</b>. We will confirm the new time shortly.`
    : input.newTime
      ? 'Thanks — we got the new time you picked. We will confirm it shortly.'
      : 'Thank you for applying to Misaeng. We got your interview request and will confirm it shortly.',
)}
${pill(input.fromWhen ? 'Reschedule requested · awaiting confirmation' : 'Requested · awaiting confirmation', 'amber')}
${detailCard(input.fromWhen ? rescheduleRows(input.fromWhen, input.when, input.position, 'Requested time') : bookingRows(input.when, input.position))}
${p('Once we confirm, you will get a confirmation email with the <b style="color:#0f172a">Google Meet link</b> and a Google Calendar invite. The time stays held for you until then.', 'font-size:14px;color:#64748b')}
${input.manageUrl ? center(button('Cancel or change time', input.manageUrl, 'ghost')) : ''}`
  const html = shell({
    preheader: `Interview requested: ${input.when} — we'll confirm shortly`,
    eyebrow: input.fromWhen ? 'Reschedule requested' : input.newTime ? 'New time requested' : 'Interview requested',
    title: "We'll confirm shortly",
    body,
    footer: SUPPORT_FOOTER,
  })
  const text = [
    `Hi ${input.fullName},`,
    '',
    input.fromWhen
      ? `We got your request to reschedule your interview from ${input.fromWhen} to:`
      : input.newTime
        ? 'We got the new time you picked:'
        : 'We got your Misaeng interview request:',
    ...(input.position ? [`Role: ${input.position}`] : []),
    `${input.when} (1 hour)`,
    '',
    'We will confirm it shortly. The confirmation email has the Google Meet link and a calendar invite.',
    ...(input.manageUrl ? ['', `Cancel or change time: ${input.manageUrl}`] : []),
    '',
    'Questions? Write to info@misaeng.com.',
  ].join('\n')
  return { html, text }
}

/**
 * Confirmed by the owner: the time, the Meet link (or "the link follows"), Join Meet, Cancel or change time.
 * `meetLinkOnly`: the calendar event came later (ERP Retry) — the same card, worded as "here is your link".
 */
export function applicantBookedEmail(input: {
  fullName: string
  when: string
  meetUrl: string | null
  manageUrl: string | null
  meetLinkOnly?: boolean
  position?: string | null
}) {
  const rows = bookingRows(input.when, input.position)
  if (input.meetUrl) rows.push({ label: 'Google Meet', value: input.meetUrl.replace(/^https?:\/\//, ''), href: input.meetUrl })
  const body = `${p(`Hi ${esc(input.fullName)},`)}
${p(input.meetLinkOnly ? 'Here is the Google Meet link for your confirmed interview.' : 'Good news — your Misaeng interview is confirmed.')}
${pill('Confirmed', 'green')}
${detailCard(rows)}
${
  input.meetUrl
    ? `${center(button('Join Google Meet', input.meetUrl), '0 0 18px')}${p('Google sent you a calendar invite too. At the start time, open the link and ask to join — we will let you in.', 'font-size:13px;color:#64748b')}`
    : p('We will email you the Google Meet link before the interview.', 'font-size:14px;color:#64748b')
}
${input.manageUrl ? center(button('Cancel or change time', input.manageUrl, 'ghost')) : ''}`
  const html = shell({
    preheader: input.meetLinkOnly ? `Your Google Meet link: ${input.when}` : `Interview confirmed: ${input.when}`,
    eyebrow: input.meetLinkOnly ? 'Your Meet link' : 'Interview confirmed',
    title: input.meetLinkOnly ? 'See you on Google Meet' : "You're booked!",
    body,
    footer: SUPPORT_FOOTER,
  })
  const text = [
    `Hi ${input.fullName},`,
    '',
    input.meetLinkOnly ? 'Here is the Google Meet link for your interview:' : 'Your Misaeng interview is confirmed:',
    ...(input.position ? [`Role: ${input.position}`] : []),
    `${input.when} (1 hour)`,
    input.meetUrl ? `Google Meet: ${input.meetUrl}` : 'We will email you the Google Meet link before the interview.',
    ...(input.manageUrl ? ['', `Cancel or change time: ${input.manageUrl}`] : []),
    '',
    'Questions? Write to info@misaeng.com.',
  ].join('\n')
  return { html, text }
}

/**
 * The owner confirmed the new time of a moved interview: previous time struck through → new time, the same Meet link.
 * Google also sends "Updated invitation" for the moved calendar event.
 */
export function applicantRescheduledEmail(input: {
  fullName: string
  fromWhen: string
  when: string
  meetUrl: string | null
  manageUrl: string | null
  position?: string | null
}) {
  const rows = rescheduleRows(input.fromWhen, input.when, input.position)
  if (input.meetUrl) rows.push({ label: 'Google Meet (same link)', value: input.meetUrl.replace(/^https?:\/\//, ''), href: input.meetUrl })
  const body = `${p(`Hi ${esc(input.fullName)},`)}
${p(`Your Misaeng interview has been rescheduled. The new time is confirmed:`)}
${pill('Rescheduled · confirmed', 'green')}
${detailCard(rows)}
${
  input.meetUrl
    ? `${center(button('Join Google Meet', input.meetUrl), '0 0 18px')}${p('The Google Meet link has not changed. Your Google Calendar invite was updated to the new time — no need to accept it again.', 'font-size:13px;color:#64748b')}`
    : p('We will email you the Google Meet link before the interview.', 'font-size:14px;color:#64748b')
}
${input.manageUrl ? center(button('Cancel or change time', input.manageUrl, 'ghost')) : ''}`
  const html = shell({
    preheader: `Interview rescheduled: ${input.fromWhen} → ${input.when}`,
    eyebrow: 'Interview rescheduled',
    title: 'Your new time is confirmed',
    body,
    footer: SUPPORT_FOOTER,
  })
  const text = [
    `Hi ${input.fullName},`,
    '',
    'Your Misaeng interview has been rescheduled. The new time is confirmed:',
    ...(input.position ? [`Role: ${input.position}`] : []),
    `Previous time: ${input.fromWhen} (no longer scheduled)`,
    `New time: ${input.when} (1 hour)`,
    input.meetUrl ? `Google Meet (same link): ${input.meetUrl}` : 'We will email you the Google Meet link before the interview.',
    '',
    'Your Google Calendar invite was updated to the new time.',
    ...(input.manageUrl ? ['', `Cancel or change time: ${input.manageUrl}`] : []),
    '',
    'Questions? Write to info@misaeng.com.',
  ].join('\n')
  return { html, text }
}

/** Owner can't make the requested time: please pick another one (manage link → day picker → new request). */
export function applicantDeclinedEmail(input: { fullName: string; when: string; note: string | null; pickUrl: string; position?: string | null }) {
  const note = input.note?.trim()
  const body = `${p(`Hi ${esc(input.fullName)},`)}
${p(`Unfortunately we're not available at the time you requested. Could you pick another time?`)}
${pill('Not available', 'red')}
${detailCard(bookingRows(input.when, input.position))}
${
  note
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 22px"><tr><td style="padding:14px 18px;background:#fff7ed;border-radius:14px;font-size:14px;line-height:1.6;color:#7c2d12"><div style="font-size:11px;font-weight:700;letter-spacing:1.5px;color:#c2410c;text-transform:uppercase;margin-bottom:4px">A note from us</div>${esc(note).replace(/\n/g, '<br>')}</td></tr></table>`
    : ''
}
${center(button('Pick another time', input.pickUrl), '4px 0 10px')}
${p('Your resume and cover letter are already with us — just choose a new time.', 'font-size:13px;color:#64748b;text-align:center')}`
  const html = shell({
    preheader: `We're not available at ${input.when}. Could you pick another time?`,
    eyebrow: 'Please pick another time',
    title: 'Could you pick another time?',
    body,
    footer: SUPPORT_FOOTER,
  })
  const text = [
    `Hi ${input.fullName},`,
    '',
    `Unfortunately we're not available at ${input.when}. Could you pick another time?`,
    ...(input.position ? [`Role: ${input.position}`] : []),
    ...(note ? ['', `Note from us: ${note}`] : []),
    '',
    `Pick another time: ${input.pickUrl}`,
  ].join('\n')
  return { html, text }
}

/** Cancelled (by the applicant or by the team), a request or a confirmed interview. */
export function applicantCancelledEmail(input: {
  fullName: string
  when: string
  byTeam: boolean
  wasRequest: boolean
  bookUrl: string
  position?: string | null
}) {
  const what = input.wasRequest ? 'interview request' : 'interview'
  const body = `${p(`Hi ${esc(input.fullName)},`)}
${p(input.byTeam ? `We had to cancel your ${what} below. We are sorry for the inconvenience.` : `Your ${what} below is cancelled.`)}
${pill('Cancelled', 'slate')}
${detailCard(bookingRows(input.when, input.position))}
${
  // Cancelled by the applicant: that's the end of it. Cancelled by us: offer a fresh booking on /applicants.
  input.byTeam ? `${p('If you would still like to interview, you can book a new time.')}
${center(button('Book a new time', input.bookUrl))}` : ''
}`
  const html = shell({
    preheader: `Interview cancelled: ${input.when}`,
    eyebrow: 'Interview cancelled',
    title: input.wasRequest ? 'Your request was cancelled' : 'Your interview was cancelled',
    body,
    footer: SUPPORT_FOOTER,
  })
  const text = [`Hi ${input.fullName},`, '', input.byTeam ? `We had to cancel your ${what} on:` : `Your ${what} is cancelled:`, ...(input.position ? [`Role: ${input.position}`] : []), input.when, ...(input.byTeam ? ['', `Book a new time: ${input.bookUrl}`] : [])].join('\n')
  return { html, text }
}

/** Notice to the team (simon@misaeng.com) in the same shell: who, when, what to do, Open in ERP. */
export function teamNoticeEmail(input: {
  eyebrow: string
  title: string
  intro: string
  fullName: string
  email: string
  when: string
  position?: string | null
  extra?: { label: string; value: string; href?: string }[]
  buttons: { label: string; url: string }[]
}) {
  const rows = [
    { label: 'Applicant', value: input.fullName },
    { label: 'Role', value: input.position || 'No position' },
    { label: 'Email', value: input.email, href: `mailto:${input.email}` },
    ...whenRows(input.when),
    ...(input.extra || []),
  ]
  const body = `${p(esc(input.intro))}
${detailCard(rows)}
${center(input.buttons.map((b, i) => button(b.label, b.url, i === 0 ? 'primary' : 'ghost')).join('<span style="display:inline-block;width:8px"></span>'))}`
  const html = shell({
    preheader: `${input.title} — ${input.when}`,
    eyebrow: input.eyebrow,
    title: input.title,
    body,
    footer: 'Sent to the Misaeng team from misaeng.com/applicants.',
  })
  const text = [input.intro, '', `Applicant: ${input.fullName}`, `Role: ${input.position || 'No position'}`, `Email: ${input.email}`, `Time: ${input.when}`, ...(input.extra || []).map((r) => `${r.label}: ${r.value}`), '', ...input.buttons.map((b) => `${b.label}: ${b.url}`)].join('\n')
  return { html, text }
}
