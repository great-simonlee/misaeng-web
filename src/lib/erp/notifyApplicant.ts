import { sendStaffPush, SUPER_ADMIN_EMAIL } from '@lib/support/staffPush.server'

export type ApplicantPushKind = 'requested' | 'rerequested' | 'cancelled'

/**
 * Interview request / new time / cancel on misaeng.com/applicants → a push in the Misaeng ERP app to the Super Admin
 * only (Misaeng staff alerts go to simon@misaeng.com alone). English like every staff-app text. `type: 'applicants'`
 * opens Misaeng → Applicants in the app. Never throws.
 */
export function notifyApplicantInterview(kind: ApplicantPushKind, fullName: string, when: string) {
  const title =
    kind === 'requested'
      ? `Interview request — ${fullName} · ${when}`
      : kind === 'rerequested'
        ? `New interview time — ${fullName} · ${when}`
        : `Interview cancelled — ${fullName} · ${when}`
  void sendStaffPush([SUPER_ADMIN_EMAIL], {
    title,
    body: kind === 'cancelled' ? 'The applicant cancelled. The time is open again.' : 'Tap to confirm or decline.',
    subtitle: 'Applicants',
    threadId: 'applicants',
    data: { type: 'applicants', tab: kind === 'cancelled' ? 'past' : 'requests' },
  }).catch((error) => console.error('[applicants push]', error))
}
