import { BRAND_CONFIG } from '@lib/brand'
import type { Locale } from '@lib/i18n/locales'
import { notifyUsersInChunks } from './notify.server'
import { isVerificationGateOn } from '@lib/verification/memberGate.server'

import { verifiedAlertAudience } from './postingAlerts.server'
import { COMMUNITY_SPACES, type CommunitySpace } from '@lib/community/space'
import { getViewerCommunitySpace } from '@lib/community/space.server'
import { claimFirstTime } from './postEngagementNotify.server'
import { listPushUserIds, type PushType } from './store.server'
import {
  SWITCH_NOTICE,
  SWITCH_NOTICE_KEY,
  alertTiersOn,
  isNewYorkMonday,
  listPremiumUids,
  weeklyPostingsText,
} from './alertTiers.server'

/*
 * Broadcasts written by the ERP's scheduled runs (ellieo-erp lib/scheduledRuns.js, owner 2026-11-17) and the Visa
 * Bulletin publish — to Misaeng app users (every kind: school / approved-workplace verified members — postings since
 * 11-17, visa news + Visa Bulletin since 12-12 — plus paid Premium members since 12-13), only when there is
 * something new:
 *   postings_digest  "12개 회사에서 새 채용 공고 18개가 올라왔어요 · …"  (switch `posting`, Mon–Fri 13:00)
 *   visa_news_digest "H-1B 추첨 등록 기간 발표 … 외 새 소식 2건"        (switch `visa_news`, Mon / Fri 17:00)
 *   visa_bulletin    "3월 Visa Bulletin이 나왔어요 · EB-2 한국 2주 …"    (switch `visa_news`)
 * The ERP sends the text in ko + en (vi devices get en). Once per dedupeKey (notification_dedupe), so a retried ERP
 * step never sends it twice.
 * postings_digest per community (owner 2026-12-14): the ERP also sends `spaces: { ko: { title, body, postingId? }, … }`
 * counting only the postings that space sees (misaeng-web lib/jobs/postingSpace.ts, ellieo-erp postingSpaceRules); each
 * member gets their own space's text, and a space missing from the map (nothing new for it) gets no push. Without
 * `spaces` (older ERP) everyone gets the one text. Data keys are `type` / `…Id` only (Android keeps just those when FCM shows the alert).
 */

export type DigestKind = 'postings_digest' | 'visa_news_digest' | 'visa_bulletin'

const SWITCH: Record<DigestKind, PushType> = {
  postings_digest: 'posting',
  visa_news_digest: 'visa_news',
  visa_bulletin: 'visa_news',
}

type Text = { ko: string; en: string }

type SpaceDigest = { title: Text; body: Text; postingId: string }

/** body.spaces → per-space texts (null when the ERP sent none: one text for everyone). */
function spaceDigests(value: unknown): Map<CommunitySpace, SpaceDigest> | null {
  if (!value || typeof value !== 'object') return null
  const out = new Map<CommunitySpace, SpaceDigest>()
  for (const space of COMMUNITY_SPACES) {
    const v = (value as Record<string, unknown>)[space] as Record<string, unknown> | undefined
    const title = text(v?.title, 60)
    const body = text(v?.body, 160)
    if (title && body) {
      const postingId = typeof v?.postingId === 'string' ? v.postingId.trim().slice(0, 120) : ''
      out.set(space, { title, body, postingId })
    }
  }
  return out
}

/** userIds grouped by community space (guests / unpicked → ko), 20 profile reads at a time (15-second space cache). */
async function usersBySpace(userIds: string[]): Promise<Map<CommunitySpace, string[]>> {
  const out = new Map<CommunitySpace, string[]>()
  for (let i = 0; i < userIds.length; i += 20) {
    const chunk = userIds.slice(i, i + 20)
    const spaces = await Promise.all(chunk.map((uid) => getViewerCommunitySpace(uid).catch(() => 'ko' as CommunitySpace)))
    chunk.forEach((uid, k) => out.set(spaces[k], [...(out.get(spaces[k]) || []), uid]))
  }
  return out
}

function text(value: unknown, max: number): Text | null {
  const v = (value || {}) as Record<string, unknown>
  const clean = (s: unknown) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
  const ko = clean(v.ko)
  const en = clean(v.en) || ko
  return ko ? { ko, en } : null
}

/** → { sent, users } | { error } */
export async function broadcastDigest(kind: DigestKind, body: Record<string, unknown>) {
  const title = text(body.title, 60)
  const message = text(body.body, 160)
  const dedupeKey = String(body.dedupeKey || '').trim().slice(0, 120)
  if (!title || !message || !dedupeKey) return { error: 'title, body and dedupeKey are required.' }
  // Only misaeng.com serves the app
  if (BRAND_CONFIG.id !== 'misaeng') return { sent: false, users: 0 }
  // Verification gate (owner 12-11): read now, in the request — the audience runs later in the background
  const audience = verifiedAlertAudience(await isVerificationGateOn())
  // Plan-based posting alerts (alertTiers.server.ts). If the Premium list can't be read, today's push goes out the old
  // way (every verified member) rather than not at all — paying members must never miss it.
  if (kind === 'postings_digest' && alertTiersOn()) {
    let tiers: { premium: Set<string>; weekly: Awaited<ReturnType<typeof weeklyPostingsText>> } | null = null
    try {
      const premium = await listPremiumUids()
      tiers = { premium, weekly: isNewYorkMonday() ? await weeklyPostingsText() : null }
    } catch (error) {
      console.error('[postings push] reading plans failed — sending to every verified member today', error)
    }
    if (tiers) {
      if (!(await claimFirstTime(`broadcast:${kind}:${dedupeKey}`))) return { sent: false, users: 0, duplicate: true }
      return sendTieredPostings(body, title, message, tiers.premium, tiers.weekly, audience)
    }
  }
  if (!(await claimFirstTime(`broadcast:${kind}:${dedupeKey}`))) return { sent: false, users: 0, duplicate: true }

  const id = (key: string) => (typeof body[key] === 'string' ? (body[key] as string).trim().slice(0, 120) : '')
  const data: Record<string, string> = { type: kind }
  if (kind === 'postings_digest' && id('postingId')) data.postingId = id('postingId')
  if (kind === 'visa_news_digest' && id('newsId')) data.newsId = id('newsId')

  const pick = (t: Text, locale: Locale) => (locale === 'ko' ? t.ko : t.en)
  const userIds = await listPushUserIds()
  const perSpace = kind === 'postings_digest' ? spaceDigests(body.spaces) : null
  if (perSpace) {
    const groups = await usersBySpace(userIds)
    let users = 0
    for (const [space, digest] of perSpace) {
      const ids = groups.get(space) || []
      if (!ids.length) continue
      users += ids.length
      notifyUsersInChunks({
        type: SWITCH[kind],
        userIds: ids,
        audience,
        build: (_t, locale) => ({
          title: pick(digest.title, locale),
          body: pick(digest.body, locale),
          data: { type: kind, ...(digest.postingId ? { postingId: digest.postingId } : {}) },
          threadId: 'postings-digest',
        }),
      })
    }
    return { sent: true, users, audience: 'verified+paid-premium', spaces: [...perSpace.keys()] }
  }
  // Sent in the background, 100 users at a time (`sent` means queued). Every digest kind (postings, visa news, Visa
  // Bulletin) goes to verified + paid Premium members (owner 12-13, verifiedAlertAudience in postingAlerts.server.ts), checked
  // in that background job: `users` is then the app users it was checked for.
  notifyUsersInChunks({
    type: SWITCH[kind],
    userIds,
    audience,
    build: (_t, locale) => ({
      title: pick(title, locale),
      body: pick(message, locale),
      data,
      threadId: kind === 'postings_digest' ? 'postings-digest' : 'visa-news',
    }),
  })
  return { sent: true, users: userIds.length, audience: 'verified+paid-premium' }
}

/**
 * PREMIUM_ALERT_TIERS=on: Premium members get today's push (verified or not; every day incl. weekends since 2026-11-25);
 * free verified members get nothing on the other days and, on Monday, one digest of the last 7 days instead. The first run after switching tells free members once.
 */
async function sendTieredPostings(
  body: Record<string, unknown>,
  title: Text,
  message: Text,
  premium: Set<string>,
  weekly: Awaited<ReturnType<typeof weeklyPostingsText>>,
  audience: (userIds: string[]) => Promise<string[]>,
) {
  const pick = (t: Text, locale: Locale) => (locale === 'ko' ? t.ko : t.en)
  const postingId = typeof body.postingId === 'string' ? body.postingId.trim().slice(0, 120) : ''
  const userIds = await listPushUserIds()
  const paid = userIds.filter((uid) => premium.has(uid))
  const free = userIds.filter((uid) => !premium.has(uid))

  const perSpace = spaceDigests(body.spaces)
  if (paid.length && perSpace) {
    // per community (owner 12-14): each paying member gets their space's text; no text for the space → no push
    for (const [space, ids] of await usersBySpace(paid)) {
      const digest = perSpace.get(space)
      if (!digest) continue
      notifyUsersInChunks({
        type: 'posting',
        userIds: ids,
        build: (_t, locale) => ({
          title: pick(digest.title, locale),
          body: pick(digest.body, locale),
          data: { type: 'postings_digest', ...(digest.postingId ? { postingId: digest.postingId } : {}) },
          threadId: 'postings-digest',
        }),
      })
    }
  } else if (paid.length) {
    notifyUsersInChunks({
      type: 'posting',
      userIds: paid,
      build: (_t, locale) => ({
        title: pick(title, locale),
        body: pick(message, locale),
        data: { type: 'postings_digest', ...(postingId ? { postingId } : {}) },
        threadId: 'postings-digest',
      }),
    })
  }

  let weeklySent = false
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date())
  if (weekly && free.length && (await claimFirstTime(`broadcast:postings_weekly:${today}`))) {
    weeklySent = true
    notifyUsersInChunks({
      type: 'posting',
      userIds: free,
      audience,
      build: (_t, locale) => ({
        title: pick(weekly.title, locale),
        body: pick(weekly.body, locale),
        data: { type: 'postings_digest' },
        threadId: 'postings-digest',
      }),
    })
  }

  let noticeSent = false
  if (free.length && (await claimFirstTime(SWITCH_NOTICE_KEY))) {
    noticeSent = true
    notifyUsersInChunks({
      type: 'posting',
      userIds: free,
      audience,
      build: (_t, locale) => ({
        title: pick(SWITCH_NOTICE.title, locale),
        body: pick(SWITCH_NOTICE.body, locale),
        data: { type: 'postings_digest' },
        threadId: 'postings-plan-notice',
      }),
    })
  }
  return { sent: true, users: userIds.length, premium: paid.length, weekly: weeklySent, notice: noticeSent }
}
