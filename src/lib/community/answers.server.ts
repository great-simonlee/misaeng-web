/*
 * 답변 채택 points (owner 2026-12-10) — supabase/community_answers.sql.
 *
 * The adopted answerer earns earn.accepted_answer (20P), paid by the system (nothing moves from the asker, who earns
 * nothing for adopting), only when every rule passes:
 *   (a) answerer account ≥ rule.accepted_answer_min_account_days (7) old            — SQL (auth / legacy / analytics)
 *   (b) answerer verified: school email, approved workplace, Instagram or phone      — here (profile)
 *   (c) the same asker → answerer pair not paid / pending in rule.accepted_answer_pair_days (30)  — SQL
 *   (d) the answerer's adoption points today + 20 ≤ cap.accepted_answer_daily (60)   — SQL (New York day)
 *   (e) asker and answerer not linked: same phone, same (normalized) email, same Instagram, parent ↔ student link
 *       (here) or a shared app install / browser / push token (SQL, analytics + push_devices)
 *   (f) the question is not hidden / deleted / held                                  — the route refuses those
 * A payable adoption stays pending for rule.accepted_answer_pending_hours (72), then settleAnswerAdoptions pays it
 * if the question, the answer and the adoption are all still there (otherwise → cancelled). Undo, deleted post or
 * answer cancel at once. The adoption itself (post JSON) never depends on any of this: failures are logged only.
 * Users are never told why nothing was paid; the ERP sees unpaid_reason and flag.
 */
import { normalizeEmailForPoints, normalizeInstagramForPoints } from '@lib/points/identity'
import { getPointsConfig, ruleAmount, ruleCap, ruleThreshold } from '@lib/points/config.server'
import { isPointsLedgerActive } from '@lib/points/engine.server'
import { earnPoints } from '@lib/points/ledger.server'
import { notifyPointsEarned } from '@lib/points/notify.server'
import { enc, pointsRest, pointsRpc, PointsStoreError } from '@lib/points/rest.server'
import { getViewerBlockedUids } from '@lib/community/blocks.server'
import { isHeldPost } from '@lib/community/heldPosts'
import { isModerationHidden } from '@lib/community/moderation'
import { postCommunitySpace } from '@lib/community/space'
import { notifyUsers, previewText } from '@lib/push/notify.server'
import { getStoredCommunityPost } from '@lib/supabase/community.server'
import { listStoredCommunityComments } from '@lib/supabase/communityComments.server'
import { getSupabaseProfile, type SupabaseProfileRecord } from '@lib/supabase/profile.server'
import type { CommunityComment, CommunityPost } from '@/types/nyc'

export const ACCEPTED_ANSWER_REASON = 'accepted_answer'

export type AdoptionStatus = 'pending' | 'paid' | 'cancelled' | 'unpaid'

export type AdoptionRow = {
  id: string
  post_id: string
  comment_id: string
  asker_id: string
  answerer_id: string
  status: AdoptionStatus
  unpaid_reason: string | null
  cancel_reason: string | null
  points: number
  flag: string | null
  space: string | null
  created_at: string
  settles_at: string
  resolved_at: string | null
  ledger_id: string | null
  reviewed_by: string | null
  reviewed_at: string | null
  review_note: string | null
}

type AdoptRpcResult = {
  ok: boolean
  error?: string
  duplicate?: boolean
  id?: string
  status?: AdoptionStatus
  unpaid_reason?: string | null
  points?: number
  settles_at?: string
  flag?: string | null
}

function isSetupMissing(error: unknown) {
  return error instanceof PointsStoreError && error.setupRequired
}

let warnedMissing = false
function logStoreError(where: string, error: unknown) {
  if (isSetupMissing(error)) {
    if (!warnedMissing) {
      warnedMissing = true
      console.warn('Answer adoptions: run supabase/community_answers.sql to record adoptions and pay points.')
    }
    return
  }
  console.error(`Answer adoptions ${where} error:`, error)
}

// MARK: checks on the profiles (Storage JSON)

function isVerifiedAnswerer(profile: SupabaseProfileRecord) {
  return (
    Boolean(profile.schoolEmailVerified) ||
    profile.workplaceStatus === 'approved' ||
    Boolean(profile.instagramVerified) ||
    Boolean(profile.phoneVerified)
  )
}

function phoneKey(phone: string | null | undefined) {
  const digits = String(phone || '').replace(/\D/g, '')
  if (digits.length < 7) return null
  // US numbers with / without the leading 1 are the same phone
  return digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits
}

function emailKeys(profile: SupabaseProfileRecord) {
  const out = new Set<string>()
  const schools = Array.isArray(profile.verifiedSchools) ? profile.verifiedSchools : []
  for (const raw of [profile.email, profile.schoolEmail, profile.workEmail, ...schools.map((s) => s.email)]) {
    const key = normalizeEmailForPoints(raw)
    if (key) out.add(key)
  }
  return out
}

/** Shared identifiers found on the two profiles (anything here = linked → no payout, flagged). */
export function profileLinks(asker: SupabaseProfileRecord | null, answerer: SupabaseProfileRecord | null): string[] {
  if (!asker || !answerer) return []
  const links: string[] = []
  const phoneA = phoneKey(asker.phone)
  if (phoneA && phoneA === phoneKey(answerer.phone)) links.push('phone')
  const emailsA = emailKeys(asker)
  if ([...emailKeys(answerer)].some((key) => emailsA.has(key))) links.push('email')
  const igA = normalizeInstagramForPoints(asker.instagramHandle)
  if (igA && igA === normalizeInstagramForPoints(answerer.instagramHandle)) links.push('instagram')
  if (asker.invitedByUid === answerer.uid || answerer.invitedByUid === asker.uid) links.push('parent')
  return links
}

/** Review-only marks that don't block the payout. */
function profileFlags(asker: SupabaseProfileRecord | null, answerer: SupabaseProfileRecord | null): string[] {
  if (!asker || !answerer) return []
  return asker.referredByUid === answerer.uid || answerer.referredByUid === asker.uid ? ['referral'] : []
}

// MARK: adopt / cancel

/**
 * Records an adoption that was just saved on the post (never throws). Returns the row's outcome, or null when the
 * table is missing / the store failed (the adoption stays; nothing is paid).
 */
export async function recordAnswerAdoption(input: {
  post: CommunityPost
  comment: CommunityComment
}): Promise<AdoptRpcResult | null> {
  const { post, comment } = input
  try {
    const [config, asker, answerer] = await Promise.all([
      getPointsConfig(),
      getSupabaseProfile(post.authorUid).catch(() => null),
      getSupabaseProfile(comment.authorUid).catch(() => null),
    ])
    const points = ruleAmount(config, 'earn.accepted_answer')
    const precheck =
      points <= 0
        ? 'points_disabled'
        : !answerer || answerer.status === 'deleted' || answerer.status === 'suspended'
          ? 'answerer_unavailable'
          : !isVerifiedAnswerer(answerer)
            ? 'not_verified'
            : null
    return await pointsRpc<AdoptRpcResult>('community_answer_adopt', {
      p_post_id: post.id,
      p_comment_id: comment.id,
      p_asker_id: post.authorUid,
      p_answerer_id: comment.authorUid,
      p_points: points,
      p_daily_cap: ruleCap(config, 'cap.accepted_answer_daily'),
      p_min_account_days: ruleThreshold(config, 'rule.accepted_answer_min_account_days') ?? 0,
      p_pair_days: ruleThreshold(config, 'rule.accepted_answer_pair_days') ?? 0,
      p_pending_hours: ruleThreshold(config, 'rule.accepted_answer_pending_hours') ?? 0,
      p_precheck_reason: precheck,
      p_linked: profileLinks(asker, answerer),
      p_flags: profileFlags(asker, answerer),
      p_space: postCommunitySpace(post),
    })
  } catch (error) {
    logStoreError('record', error)
    return null
  }
}

/** Ends the live (pending / unpaid) adoption of a post: undo, deleted post or answer. Never throws. */
export async function cancelAnswerAdoption(postId: string, reason: string, commentId?: string | null): Promise<number> {
  try {
    const count = await pointsRpc<number>('community_answer_cancel', {
      p_post_id: postId,
      p_reason: reason,
      p_comment_id: commentId ?? null,
    })
    return Number(count) || 0
  } catch (error) {
    logStoreError('cancel', error)
    return 0
  }
}

/** "내 답변이 채택됐어요" to the answerer (inbox + push under the comment switch). No word about points or rules. */
export async function notifyAnswerAdopted(post: CommunityPost, comment: CommunityComment) {
  const answerer = comment.authorUid
  if (!answerer || answerer === post.authorUid) return
  try {
    if ((await getViewerBlockedUids(answerer)).has(post.authorUid)) return
  } catch {
    // a failed block lookup never sends to someone who may have blocked the asker
    return
  }
  const preview = previewText(comment.body, 60)
  notifyUsers({
    type: 'comment',
    userIds: [answerer],
    build: (t) => ({
      title: t('api.push.answerAdopted.title'),
      body: preview ? t('api.push.answerAdopted.body', { preview }) : t('api.push.answerAdopted.bodyShort'),
      data: { type: 'comment', postId: post.id, boardId: post.categoryId },
      threadId: `post-${post.id}`,
    }),
  })
}

// MARK: settle

/** Why a due adoption must not be paid any more (null = pay). */
async function settleBlocker(row: AdoptionRow): Promise<string | null> {
  const post = await getStoredCommunityPost(row.post_id)
  if (!post || post.status === 'closed') return 'post_deleted'
  if (isModerationHidden(post) || isHeldPost(post)) return 'post_hidden'
  if (post.adoptedCommentId !== row.comment_id) return 'adoption_changed'
  const comment = (await listStoredCommunityComments(row.post_id)).find((item) => item.id === row.comment_id)
  if (!comment || comment.status !== 'open') return 'comment_deleted'
  if (isModerationHidden(comment)) return 'comment_hidden'
  if (comment.authorUid !== row.answerer_id) return 'comment_deleted'
  const answerer = await getSupabaseProfile(row.answerer_id).catch(() => null)
  if (!answerer || answerer.status === 'deleted' || answerer.status === 'suspended') return 'answerer_unavailable'
  return null
}

/**
 * Pays (or cancels) pending adoptions whose 72 h are over. Idempotent: the ledger key is per adoption row and a row
 * is only marked once (status = 'pending' guard). With `answererUid` only that member's rows (lazy settle on read).
 * Leaves rows pending while the points ledger is not active yet (same as parent invite rewards).
 */
export async function settleAnswerAdoptions(input: { answererUid?: string; now?: number; limit?: number } = {}) {
  const now = input.now ?? Date.now()
  const filter = input.answererUid ? `&answerer_id=eq.${enc(input.answererUid)}` : ''
  const limit = Math.min(Math.max(input.limit ?? 100, 1), 500)
  const due = await pointsRest<AdoptionRow[]>(
    `community_answer_adoptions?status=eq.pending&settles_at=lte.${enc(new Date(now).toISOString())}${filter}` +
      `&order=settles_at.asc&limit=${limit}&select=*`,
  )
  const out = { paid: 0, cancelled: 0, waiting: 0 }
  if (!due?.length) return out
  const ledgerActive = await isPointsLedgerActive().catch(() => false)
  for (const row of due) {
    try {
      const blocker = await settleBlocker(row)
      if (blocker) {
        await pointsRpc('community_answer_mark', { p_id: row.id, p_status: 'cancelled', p_reason: blocker })
        out.cancelled += 1
        continue
      }
      if (!ledgerActive || row.points <= 0) {
        out.waiting += 1
        continue
      }
      const result = await earnPoints({
        uid: row.answerer_id,
        amount: row.points,
        reason: ACCEPTED_ANSWER_REASON,
        sourceType: 'comment',
        sourceId: row.comment_id,
        key: `earn:accepted_answer:${row.id}`,
        note: `post ${row.post_id}`,
      })
      if (!result.ok) {
        out.waiting += 1
        continue
      }
      const marked = await pointsRpc<boolean>('community_answer_mark', { p_id: row.id, p_status: 'paid' })
      if (marked && !result.duplicate) notifyPointsEarned(row.answerer_id, result.amount, ACCEPTED_ANSWER_REASON, result.balance)
      out.paid += 1
    } catch (error) {
      console.error('Answer adoption settle error:', row.id, error)
      out.waiting += 1
    }
  }
  return out
}

/** Lazy settle for one member (points / home reads). Never throws, never slows a read by much. */
export async function settleAnswerAdoptionsFor(uid: string | null | undefined) {
  const id = String(uid || '').trim()
  if (!id) return
  try {
    await settleAnswerAdoptions({ answererUid: id, limit: 20 })
  } catch (error) {
    logStoreError('lazy settle', error)
  }
}

// MARK: ERP

export async function listAnswerAdoptions(input: {
  status?: AdoptionStatus | null
  flagged?: boolean
  limit?: number
  before?: string | null
}): Promise<AdoptionRow[]> {
  const parts = ['select=*', 'order=created_at.desc', `limit=${Math.min(Math.max(input.limit ?? 50, 1), 200)}`]
  if (input.status) parts.push(`status=eq.${enc(input.status)}`)
  if (input.flagged) parts.push('flag=not.is.null')
  if (input.before) parts.push(`created_at=lt.${enc(input.before)}`)
  return (await pointsRest<AdoptionRow[]>(`community_answer_adoptions?${parts.join('&')}`)) ?? []
}

/** ERP marks a row as looked at (optionally cancelling a pending payout). */
export async function reviewAnswerAdoption(input: { id: string; actor: string; note?: string | null; cancel?: boolean }) {
  if (input.cancel) {
    await pointsRpc('community_answer_mark', { p_id: input.id, p_status: 'cancelled', p_reason: 'admin' })
  }
  await pointsRest(`community_answer_adoptions?id=eq.${enc(input.id)}`, {
    method: 'PATCH',
    prefer: 'return=minimal',
    body: JSON.stringify({
      reviewed_by: input.actor,
      reviewed_at: new Date().toISOString(),
      review_note: input.note ? String(input.note).slice(0, 1000) : null,
    }),
  })
}
