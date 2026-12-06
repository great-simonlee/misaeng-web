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

function detailCard(rows: { label: string; value: string; href?: string }[]) {
  const cells = rows
    .map(
      (r, i) => `<tr><td style="padding:${i ? '12px' : '0'} 0 0;font-size:11px;font-weight:700;letter-spacing:1.5px;color:#94a3b8;text-transform:uppercase">${esc(r.label)}</td></tr>
<tr><td style="padding:4px 0 0;font-size:16px;font-weight:700;color:${NAVY};${r.href ? 'word-break:break-all;' : ''}">${r.href ? `<a href="${esc(r.href)}" style="color:${ORANGE};text-decoration:none">${esc(r.value)}</a>` : esc(r.value)}</td></tr>`,
    )
    .join('')
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 22px;background:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid ${ORANGE};border-radius:14px"><tr><td style="padding:18px 20px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${cells}</table></td></tr></table>`
}

/** Booked / rescheduled: the time, the Meet link (or a note), and Cancel or reschedule. */
export function applicantBookedEmail(input: { fullName: string; when: string; meetUrl: string | null; manageUrl: string | null; rescheduled: boolean }) {
  // "Tuesday, December 8, 2026 · 12:00 PM – 1:00 PM ET" → date and time on their own lines
  const [datePart, timePart] = input.when.split(' · ')
  const rows: { label: string; value: string; href?: string }[] = timePart
    ? [
        { label: 'Date', value: datePart },
        { label: 'Time', value: `${timePart} · 1 hour` },
      ]
    : [{ label: 'When', value: input.when }]
  if (input.meetUrl) rows.push({ label: 'Google Meet', value: input.meetUrl.replace(/^https?:\/\//, ''), href: input.meetUrl })
  const body = `${p(`Hi ${esc(input.fullName)},`)}
${p(input.rescheduled ? 'Your interview has been moved to the new time below.' : 'Thank you for applying to Misaeng. Your interview is confirmed.')}
${detailCard(rows)}
${input.meetUrl ? `<div style="text-align:center;margin-bottom:18px">${button('Join Google Meet', input.meetUrl)}</div>${p('A Google Calendar invite is on its way too. At the start time, open the link and ask to join — we will let you in.', 'font-size:13px;color:#64748b')}` : p('We will email you the Google Meet link before the interview.', 'font-size:14px;color:#64748b')}
${input.manageUrl ? `<div style="text-align:center;margin:8px 0 6px">${button('Cancel or reschedule', input.manageUrl, 'ghost')}</div>` : ''}`
  const html = shell({
    preheader: `Interview ${input.rescheduled ? 'rescheduled' : 'confirmed'}: ${input.when}`,
    eyebrow: input.rescheduled ? 'Interview rescheduled' : 'Interview confirmed',
    title: input.rescheduled ? 'See you at the new time' : "You're booked!",
    body,
    footer: 'Questions? Reply to this email or write to <a href="mailto:info@misaeng.com" style="color:#64748b">info@misaeng.com</a>.',
  })
  const text = [
    `Hi ${input.fullName},`,
    '',
    input.rescheduled ? 'Your interview has been moved to:' : 'Your Misaeng interview is confirmed:',
    `${input.when} (1 hour)`,
    input.meetUrl ? `Google Meet: ${input.meetUrl}` : 'We will email you the Google Meet link before the interview.',
    ...(input.manageUrl ? ['', `Cancel or reschedule: ${input.manageUrl}`] : []),
    '',
    'Questions? Write to info@misaeng.com.',
  ].join('\n')
  return { html, text }
}

/** Cancelled (by the applicant or by the team). */
export function applicantCancelledEmail(input: { fullName: string; when: string; byTeam: boolean; bookUrl: string }) {
  const body = `${p(`Hi ${esc(input.fullName)},`)}
${p(input.byTeam ? 'We had to cancel your interview below. We are sorry for the inconvenience.' : 'Your interview below is cancelled.')}
${detailCard([{ label: 'Cancelled', value: input.when }])}
${p('You can pick another time whenever you like.')}
<div style="text-align:center;margin:8px 0 6px">${button('Book another time', input.bookUrl)}</div>`
  const html = shell({
    preheader: `Interview cancelled: ${input.when}`,
    eyebrow: 'Interview cancelled',
    title: 'Your interview was cancelled',
    body,
    footer: 'Questions? Reply to this email or write to <a href="mailto:info@misaeng.com" style="color:#64748b">info@misaeng.com</a>.',
  })
  const text = [`Hi ${input.fullName},`, '', input.byTeam ? 'We had to cancel your interview on:' : 'Your interview is cancelled:', input.when, '', `Book another time: ${input.bookUrl}`].join('\n')
  return { html, text }
}
