import { sendStaffPush, SUPER_ADMIN_EMAIL } from '@lib/support/staffPush.server'

/**
 * Interview booked / rescheduled / cancelled on misaeng.com/applicants → a push in the Misaeng ERP app to the Super Admin
 * only (Misaeng staff alerts go to simon@misaeng.com alone). English like every staff-app text. Never throws.
 */
export function notifyApplicantInterview(kind: 'booked' | 'rescheduled' | 'cancelled', fullName: string, when: string) {
  const title = kind === 'booked' ? 'Interview booked' : kind === 'rescheduled' ? 'Interview rescheduled' : 'Interview cancelled'
  void sendStaffPush([SUPER_ADMIN_EMAIL], {
    title,
    body: `${fullName} · ${when}`,
    subtitle: 'Applicants',
    threadId: 'applicants',
    data: { type: 'applicants' },
  }).catch((error) => console.error('[applicants push]', error))
}
