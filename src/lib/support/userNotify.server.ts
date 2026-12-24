import { isEmailConfigured, noticeEmail, sendEmail } from '@lib/email/send.server'
import { getT } from '@lib/i18n/server'
import { textLocale } from '@lib/i18n/locales'
import { notifyUsers, previewText } from '@lib/push/notify.server'
import { getSupabaseProfile } from '@lib/supabase/profile.server'

import { isSupportBrandRow } from './brand'
import { eq, supportRest } from './rest.server'
import { SUPER_ADMIN_EMAIL } from './staffPush.server'
import { staffAvatars } from './staffAvatars.server'
import type { ConversationRow } from './types'

const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL || 'https://misaeng.com').replace(/\/+$/, '')
const teamEmail = () => process.env.MISAENG_TEAM_EMAIL?.trim() || 'info@misaeng.com'
const usableEmail = (email: string | null | undefined) => {
  const value = String(email || '').trim()
  return value && value.includes('@') && !value.endsWith('@ellieo.user') ? value : null
}

/** Where a user opens a conversation (web): 문의/건의 on My page; housing chats live in the app. */
export function conversationWebPath(row: Pick<ConversationRow, 'id' | 'kind' | 'city'>) {
  return `/${row.city || 'nyc'}/me/inquiries/${row.id}`
}

async function lastStaffMessage(conversationId: string) {
  const rows = await supportRest<{ body: string; sender_display: string | null; sender_email: string | null }[]>(
    `support_messages?conversation_id=${eq(conversationId)}&sender_type=eq.staff&select=body,sender_display,sender_email&order=created_at.desc&limit=1`,
  ).catch(() => [])
  return rows?.[0] ?? null
}

/**
 * App push for a staff reply. No 알림 entry: messages live in the 메시지 tab (its own unread count).
 * Rows of a retired brand: no push (the Misaeng app must not open them).
 */
export async function notifyUserOfStaffReply(row: ConversationRow) {
  if (!isSupportBrandRow(row.brand)) return
  const [last, avatars] = await Promise.all([lastStaffMessage(row.id), staffAvatars()])
  const senderAvatarUrl = last?.sender_email ? avatars.get(last.sender_email.toLowerCase()) : undefined
  notifyUsers({
    type: 'account',
    userIds: [row.user_uid],
    inbox: false,
    build: (t) => ({
      title:
        row.kind === 'housing'
          ? t('api.support.push.housingTitle', { name: last?.sender_display || 'Misaeng' })
          : t('api.support.push.inquiryTitle'),
      body: previewText(last?.body || row.last_message_preview || ''),
      data: {
        type: 'support', conversationId: row.id, kind: row.kind, senderName: last?.sender_display || 'Misaeng',
        // Sender photo for the iOS Notification Service Extension / Android large icon
        ...(senderAvatarUrl ? { senderAvatarUrl } : {}),
      },
      mutableContent: true,
      threadId: `support-${row.id}`,
    }),
  })
}

/** Unread staff reply after the delay → one email (tick). */
export async function emailUserOfUnreadReply(row: ConversationRow) {
  const to = usableEmail(row.user_email)
  if (!to || !isEmailConfigured()) return false
  if (!isSupportBrandRow(row.brand)) return false
  const profile = await getSupabaseProfile(row.user_uid).catch(() => null)
  const locale = textLocale(profile?.preferredLocale) ?? 'ko'
  const t = await getT(locale, 'api')
  const last = await lastStaffMessage(row.id)
  const isHousing = row.kind === 'housing'
  const mail = noticeEmail({
    title: isHousing ? t('support.email.housingTitle') : t('support.email.inquiryTitle'),
    lines: [isHousing ? t('support.email.housingLine') : t('support.email.inquiryLine', { title: row.title || '' })],
    quote: last ? `${last.sender_display || 'Misaeng'}: ${previewText(last.body, 400)}` : undefined,
    button: isHousing
      ? { label: t('support.email.openApp'), url: `${siteUrl()}/app` }
      : { label: t('support.email.openWeb'), url: `${siteUrl()}${conversationWebPath(row)}` },
    footer: t('support.email.footer'),
  })
  await sendEmail({ to, subject: isHousing ? t('support.email.housingSubject') : t('support.email.inquirySubject'), ...mail })
  return true
}

/**
 * New housing lead / 문의 / 건의 → mail to info@ (spec §14).
 * `extra.roommate`: the member wants to live with a waiting roommate on the listing (owner 2026-12-23) — a line in
 * the mail, and the subject says so (also for an open chat that continued with a newly picked roommate).
 */
export async function notifyTeamOfNewConversation(row: ConversationRow, firstMessage: string, extra?: { roommate?: string | null }) {
  if (!isEmailConfigured()) return
  const kind =
    row.kind === 'housing' ? (extra?.roommate ? 'Roommate lead' : 'Housing lead') : row.kind === 'suggestion' ? 'Suggestion' : 'Inquiry'
  const lines = [...teamMailLines(row, kind), ...(extra?.roommate ? [extra.roommate] : [])]
  const mail = noticeEmail({
    title: `[Misaeng] New ${kind.toLowerCase()}`,
    lines,
    quote: previewText(firstMessage, 1000),
    footer: 'Reply in the Misaeng ERP app. Do not reply to this email.',
  })
  const subject = `[Misaeng] New ${kind.toLowerCase()} — ${row.user_name || row.user_email || ''}`
  // Owner 12-11: the team inbox and always the Super Admin (one mail each, never twice to the same address)
  const recipients = [...new Set([teamEmail(), SUPER_ADMIN_EMAIL].map((email) => email.toLowerCase()))]
  await Promise.all(
    recipients.map((to) =>
      sendEmail({ to, subject, ...mail }).catch((error) => console.error(`Team inquiry mail to ${to} failed:`, error)),
    ),
  )
}

function teamMailLines(row: ConversationRow, kind: string) {
  const snapshot = row.housing_snapshot
  return [
    `Type: ${kind}`,
    ...(row.listing_snapshot?.title ? [`Listing: ${row.listing_snapshot.title} (${row.listing_id})`] : []),
    ...(row.title ? [`Subject: ${row.title}`] : []),
    `User: ${row.user_name || '-'} · ${snapshot?.email || row.user_email || '-'}${snapshot?.phone ? ` · ${snapshot.phone}` : ''}`,
    `Assigned to: ${row.assignee_email || '-'}`,
  ]
}
