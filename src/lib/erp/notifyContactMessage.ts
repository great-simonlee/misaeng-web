import { sendStaffPush, SUPER_ADMIN_EMAIL } from '@lib/support/staffPush.server'

/**
 * Every message saved from misaeng.com/contact → a push in the Misaeng ERP app to the Super Admin only (owner
 * 2026-12-08: spam suspected too, so a real person held by the rules is seen). English like every staff-app text.
 * `type: 'contact_message'` opens Misaeng › Operations › Contact messages on the matching tab. Never throws.
 */
export function notifyContactMessage(input: { name: string; message: string; spamSuspected: boolean; reasonLabel?: string }) {
  const preview = input.message.replace(/\s+/g, ' ').trim().slice(0, 140)
  void sendStaffPush([SUPER_ADMIN_EMAIL], {
    title: input.spamSuspected
      ? `Spam suspected — ${input.name}${input.reasonLabel ? ` (${input.reasonLabel})` : ''}`
      : `New contact message — ${input.name}`,
    body: preview,
    subtitle: 'Contact messages',
    threadId: 'contact-messages',
    data: { type: 'contact_message', filter: input.spamSuspected ? 'spam' : 'inbox' },
  }).catch((error) => console.error('[contact push]', error))
}
