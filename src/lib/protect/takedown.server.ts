import { randomUUID } from 'node:crypto'

import { isCommunityBoardId } from '@lib/constants/nyc'
import { isModerationHidden } from '@lib/community/moderation'
import { getStoredCommunityPost, patchStoredCommunityPost } from '@lib/supabase/community.server'
import { pushReportToHandler } from '@lib/support/reports.server'
import type { ContentModeration } from '@/types/nyc'

import { logModeration } from './moderationLog.server'
import { protectRest, ProtectTableMissing } from './supabaseRest.server'

/**
 * Company / legal takedown requests (owner 2026-12-15): misaeng.com/legal/takedown → POST /api/legal/takedown.
 *
 * 1. Saved to legal_takedown_requests (supabase/review_protection.sql) — the ERP "Takedowns" queue.
 * 2. A request sent from a company email domain (not a free mail provider) that names Misaeng posts hides those posts
 *    for everyone pending review (moderation { hidden, reason: 'legal', takedownId }) — "a company-legal report →
 *    auto-hide". The team restores or removes them in the ERP. Free-mail requests are queued without hiding.
 * 3. The owner gets an ERP alert (Super Admin only, type legal_takedown) + a mail; the report handler gets a push.
 * Response promise shown on the page: acknowledged within 1 business day, decided within 3 business days.
 */

export const TAKEDOWN_REASONS = ['defamation', 'confidential', 'personal_info', 'copyright', 'other'] as const
export type TakedownReason = (typeof TAKEDOWN_REASONS)[number]

export const TAKEDOWN_MAX_URLS = 10

const FREE_MAIL = new Set([
  'gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.kr', 'ymail.com', 'hotmail.com', 'outlook.com', 'live.com',
  'msn.com', 'icloud.com', 'me.com', 'mac.com', 'aol.com', 'proton.me', 'protonmail.com', 'pm.me', 'gmx.com', 'gmx.net',
  'mail.com', 'yandex.com', 'yandex.ru', 'zoho.com', 'naver.com', 'daum.net', 'hanmail.net', 'kakao.com', 'nate.com',
  'qq.com', '163.com', '126.com', 'sina.com', 'tutanota.com', 'fastmail.com', 'hey.com', 'duck.com',
])

const SITE_HOSTS = /(^|\.)(misaeng\.com|ellieo\.com|localhost)$/i

export function isCompanyEmail(email: string): boolean {
  const domain = email.split('@')[1]?.toLowerCase().trim() ?? ''
  if (!domain || !domain.includes('.')) return false
  if (FREE_MAIL.has(domain)) return false
  // edu / school domains are people, not companies
  if (/\.edu$|\.ac\.[a-z]{2}$/.test(domain)) return false
  return true
}

/** Post ids from Misaeng links: /nyc/job-review/<id>, /vi/nyc/status/<id>, /ko/nyc/food/<id>?x … */
export function postIdsFromUrls(urls: string[]): string[] {
  const ids: string[] = []
  for (const raw of urls) {
    let url: URL
    try {
      url = new URL(raw.trim().startsWith('http') ? raw.trim() : `https://${raw.trim()}`)
    } catch {
      continue
    }
    if (!SITE_HOSTS.test(url.hostname)) continue
    const parts = url.pathname.split('/').filter(Boolean)
    for (let i = 0; i < parts.length - 1; i += 1) {
      const board = parts[i]
      const id = parts[i + 1]
      if (isCommunityBoardId(board) && /^[A-Za-z0-9_-]{4,80}$/.test(id) && id !== 'new') {
        if (!ids.includes(id)) ids.push(id)
        break
      }
    }
  }
  return ids
}

export type TakedownInput = {
  name: string
  email: string
  company: string
  role: string | null
  reason: TakedownReason
  urls: string[]
  message: string
  locale: string | null
  ip: string | null
  userAgent: string | null
}

async function hidePost(postId: string, takedownId: string, reason: string): Promise<boolean> {
  const post = await getStoredCommunityPost(postId).catch(() => null)
  if (!post || isModerationHidden(post) || post.status === 'closed') return false
  const moderation: ContentModeration = {
    hidden: true,
    reason: 'legal',
    at: Date.now(),
    restoredAt: null,
    restoredBy: null,
    takedownId,
  }
  const ok = await patchStoredCommunityPost(postId, { moderation }).catch(() => false)
  if (ok) {
    await logModeration({
      targetType: 'post',
      targetId: postId,
      postId,
      action: 'takedown_hide',
      reason,
      note: 'Hidden pending review (takedown request from a company email domain)',
      takedownId,
    })
  }
  return ok
}

function erpBaseUrl() {
  return (process.env.ELLIEO_ERP_BASE_URL || 'https://ellieo.io').replace(/\/+$/, '')
}

async function alertOwner(input: TakedownInput, row: { id: string; postIds: string[]; hidden: string[]; companyDomain: boolean }) {
  const lines = [
    `${input.company} — ${input.reason}${row.companyDomain ? ' (company email)' : ' (free mail: not auto-hidden)'}`,
    `From: ${input.name} <${input.email}>${input.role ? `, ${input.role}` : ''}`,
    `Posts: ${row.postIds.length ? row.postIds.join(', ') : 'none recognised'}${row.hidden.length ? ` — hidden pending review: ${row.hidden.length}` : ''}`,
    `Message: ${input.message.slice(0, 400)}`,
    'Reply within 3 business days: ERP → Misaeng → Takedowns',
  ]
  const tasks: Promise<unknown>[] = []
  const secret = process.env.MISAENG_ERP_NOTIFY_SECRET?.trim()
  if (secret) {
    tasks.push(
      fetch(`${erpBaseUrl()}/api/misaeng-admin/notify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` },
        body: JSON.stringify({ type: 'legal_takedown', title: 'Takedown request', body: lines.join('\n') }),
        signal: AbortSignal.timeout(8000),
      }),
    )
  }
  const publicKey = process.env.NEXT_PUBLIC_EMAILJS_PUBLIC_KEY
  if (publicKey) {
    tasks.push(
      fetch('https://api.emailjs.com/api/v1.0/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service_id: process.env.NEXT_PUBLIC_EMAILJS_SERVICE_ID || 'service_2q2yz67',
          template_id: process.env.NEXT_PUBLIC_EMAILJS_TEMPLATE_ID_ADMIN || 'template_i09sdw',
          user_id: publicKey,
          ...(process.env.EMAILJS_PRIVATE_KEY ? { accessToken: process.env.EMAILJS_PRIVATE_KEY } : {}),
          // the requester's address goes in the body only (reply-to stays the team address)
          template_params: {
            name: 'Misaeng takedown request',
            email: process.env.MISAENG_TEAM_EMAIL?.trim() || 'info@misaeng.com',
            message: ['[게시 중단 요청] Takedown request', '', ...lines, `URLs: ${input.urls.join(' ')}`, `Request id: ${row.id}`].join('\n'),
          },
        }),
        signal: AbortSignal.timeout(10_000),
      }),
    )
  }
  tasks.push(pushReportToHandler({ title: 'Takedown request', body: `${input.company} · ${input.reason}` }))
  const results = await Promise.allSettled(tasks)
  for (const result of results) {
    if (result.status === 'rejected') console.error('[takedown] alert error:', result.reason)
  }
}

export async function submitTakedownRequest(input: TakedownInput): Promise<{ id: string; hidden: number }> {
  const id = randomUUID()
  const companyDomain = isCompanyEmail(input.email)
  const postIds = postIdsFromUrls(input.urls)
  const row = {
    id,
    brand: 'misaeng',
    requester_name: input.name,
    requester_email: input.email,
    company: input.company,
    requester_role: input.role,
    company_domain: companyDomain,
    urls: input.urls,
    post_ids: postIds,
    hidden_post_ids: [] as string[],
    reason: input.reason,
    message: input.message,
    locale: input.locale,
    ip: input.ip,
    user_agent: input.userAgent,
  }
  let saved = false
  try {
    await protectRest('legal_takedown_requests', { method: 'POST', prefer: 'return=minimal', body: JSON.stringify(row) })
    saved = true
  } catch (error) {
    // Table missing: nothing is hidden (the ERP could not show why); the mail below still carries everything
    if (!(error instanceof ProtectTableMissing)) console.error('[takedown] save failed:', error)
    console.warn('[takedown] request (not saved to the table):', JSON.stringify({ ...row, message: row.message.slice(0, 200) }))
  }
  // Hidden pending review only when the request is in the ERP queue (so the team can restore them from there)
  const hidden: string[] = []
  if (saved && companyDomain) {
    for (const postId of postIds) {
      if (await hidePost(postId, id, input.reason)) hidden.push(postId)
    }
    if (hidden.length) {
      await protectRest(`legal_takedown_requests?id=eq.${id}`, {
        method: 'PATCH',
        prefer: 'return=minimal',
        body: JSON.stringify({ hidden_post_ids: hidden, updated_at: new Date().toISOString() }),
      }).catch((error) => console.error('[takedown] hidden ids save failed:', error))
    }
  }
  await alertOwner(input, { id, postIds, hidden, companyDomain })
  return { id, hidden: hidden.length }
}
