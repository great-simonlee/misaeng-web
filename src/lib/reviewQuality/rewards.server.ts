import { isModerationHidden } from '@lib/community/moderation'
import { isIdentityVerifiedProfile } from '@lib/points/account.server'
import {
  approvedWorkplaceByLaunchEnd,
  invalidatePremium,
  isActiveEntitlement,
  LAUNCH_FREE_UNTIL,
  LAUNCH_VERIFIED_UNTIL,
  verifiedSchoolByLaunchEnd,
} from '@lib/premium/access.server'
import { listEntitlements, rest, upsertEntitlement } from '@lib/premium/entitlements.server'
import { notifyUsers } from '@lib/push/notify.server'
import { getCommunityPostsByIds, getStoredCommunityPost } from '@lib/supabase/community.server'
import { getSupabaseProfile } from '@lib/supabase/profile.server'
import { getOfferVerifiedPostIds } from '@lib/supabase/reviewVerification.server'
import { listVerifiedSchools } from '@lib/verification/verifiedSchools'
import type { CommunityPost } from '@/types/nyc'

import {
  decideAtDue,
  decideQuality,
  limitProblem,
  REVIEW_REWARD_HOLD_MS,
  revokeShift,
  rewardCompanyKey,
  rewardPeriod,
  shouldClawBack,
  type PostState,
  type RewardKind,
  type RewardReason,
  type RewardRow,
  type RewardStatus,
} from './rewardRules'
import { REVIEW_REWARD_MIN_SCORE } from './scoring'
import { draftHash, getQualityCheck, linkCheckToPost, qualityBoardOf, reviewDraftOf, scoreReviewDraft } from './score.server'
import { reviewRewardText } from './texts'

/**
 * Review rewards on the server (owner 2026-12-15). Rules: rewardRules.ts. Table: supabase/review_rewards.sql
 * (review_rewards; one row per review × kind). Before that SQL runs nothing is recorded and nothing is granted
 * (reviews still post normally).
 *   recordReviewForRewards  after a new interview / visa review is saved: its score (the pre-post check when the text
 *                           is unchanged, else a background Claude call) and the decision (pending / ineligible)
 *   runReviewRewards        the scheduled run (scripts/scheduled-runs.mjs → POST /api/internal/review-rewards/run):
 *                           retries missing scores, adds offer bonuses, pays rewards whose 72-hour hold ended,
 *                           claws back rewards whose review was removed for policy reasons
 *   revokeReviewReward      ERP manual revoke (and the clawback)
 */

export type ReviewRewardRecord = RewardRow & {
  email: string | null
  board: string
  company_label: string | null
  score: number | null
  score_detail: Record<string, unknown> | null
  reason: RewardReason | null
  decided_at: string | null
  granted_at: string | null
  period_start: string | null
  period_end: string | null
  entitlement_external_id: string | null
  revoked_at: string | null
  revoked_by: string | null
  updated_at: string
}

let tableMissingUntil = 0

function tableReady() {
  return Date.now() >= tableMissingUntil
}

async function select(filter: string): Promise<ReviewRewardRecord[]> {
  if (!tableReady()) return []
  const res = await rest(`review_rewards?select=*&${filter}`).catch(() => null)
  if (!res) return []
  if (res.status === 404 || (res.status === 400 && (await res.clone().text()).includes('review_rewards'))) {
    tableMissingUntil = Date.now() + 5 * 60_000
    return []
  }
  if (!res.ok) throw new Error(`Reading review_rewards failed (HTTP ${res.status}).`)
  return (await res.json()) as ReviewRewardRecord[]
}

async function insert(row: Partial<ReviewRewardRecord>): Promise<ReviewRewardRecord | null> {
  if (!tableReady()) return null
  const res = await rest('review_rewards?on_conflict=post_id,kind', {
    method: 'POST',
    prefer: 'resolution=ignore-duplicates,return=representation',
    body: JSON.stringify(row),
  }).catch(() => null)
  if (!res) return null
  if (res.status === 404) {
    tableMissingUntil = Date.now() + 5 * 60_000
    return null
  }
  if (!res.ok) {
    console.error('[review-rewards] insert failed', res.status, await res.text().catch(() => ''))
    return null
  }
  return ((await res.json().catch(() => [])) as ReviewRewardRecord[])[0] ?? null
}

/** PATCH; `onlyStatus` makes it conditional (a claim). Returns the updated rows. */
async function patch(id: string, values: Partial<ReviewRewardRecord>, onlyStatus?: RewardStatus): Promise<ReviewRewardRecord[]> {
  const res = await rest(`review_rewards?id=eq.${id}${onlyStatus ? `&status=eq.${onlyStatus}` : ''}`, {
    method: 'PATCH',
    prefer: 'return=representation',
    body: JSON.stringify({ ...values, updated_at: new Date().toISOString() }),
  })
  if (!res.ok) throw new Error(`Saving review_rewards failed (HTTP ${res.status}).`)
  return (await res.json()) as ReviewRewardRecord[]
}

function rowsOfUser(uid: string) {
  return select(`user_uid=eq.${encodeURIComponent(uid)}&order=created_at.desc&limit=200`)
}

/** Has this review a reward row (= written under the 12-15 rules: edits must keep the minimum bar)? */
export async function isQualityRuledReview(postId: string): Promise<boolean> {
  const rows = await select(`post_id=eq.${encodeURIComponent(postId)}&kind=eq.quality&limit=1`).catch(() => [])
  return rows.length > 0
}

// MARK: post state

function postStateOf(post: CommunityPost | null | undefined): PostState {
  if (!post) return { exists: false, hidden: false, policyRemoved: false }
  const moderation = post.moderation
  const hidden = isModerationHidden(post)
  return {
    exists: true,
    hidden,
    // ERP "remove", or hidden by the team; a legal takedown hide waits for the team's decision like a reports hide
    policyRemoved: Boolean(moderation?.removed) || (hidden && moderation?.reason === 'admin'),
    closed: post.status === 'closed',
  }
}

/** A deleted post the team removed (community_moderation_log 'remove'), as opposed to the author deleting it. */
async function removedByTeam(postId: string): Promise<boolean> {
  const res = await rest(
    `community_moderation_log?select=id&post_id=eq.${encodeURIComponent(postId)}&action=in.(remove,hide)&limit=1`,
  ).catch(() => null)
  if (!res?.ok) return false
  return ((await res.json().catch(() => [])) as unknown[]).length > 0
}

async function memberVerified(uid: string): Promise<boolean> {
  const profile = await getSupabaseProfile(uid).catch(() => null)
  return isIdentityVerifiedProfile(profile)
}

function companyLabel(post: CommunityPost): string {
  return post.categoryId === 'job-review' ? String(post.location || '').trim() : String(post.detail || post.cptOptType || '').trim()
}

// MARK: new review

/**
 * After a NEW interview / visa review is saved (never for edits). `checkId` = the app's pre-post AI check; its score is
 * used when the saved text is the text that was checked, else the review is scored now. Never throws.
 */
export async function recordReviewForRewards(post: CommunityPost, options: { checkId?: unknown; locale?: unknown } = {}) {
  try {
    const board = qualityBoardOf(post.categoryId)
    const uid = String(post.authorUid || '').trim()
    if (!board || !uid || !tableReady()) return
    const parsed = reviewDraftOf(post as unknown as Parameters<typeof reviewDraftOf>[0])
    if (!parsed) return

    let score: number | null = null
    let detail: Record<string, unknown> | null = null
    const check = options.checkId ? await getQualityCheck(options.checkId, uid) : null
    if (check && check.status === 'ok' && check.score != null && check.board === board && check.text_hash === draftHash(parsed.input)) {
      score = check.score
      detail = { ...(check.detail ?? {}), model: check.model, costUsd: check.cost_usd, source: 'precheck', checkId: check.id }
      void linkCheckToPost(check.id, post.id)
    } else {
      const result = await scoreReviewDraft(parsed.draft, options.locale ?? post.sourceLocale, 60_000)
      if (result.ok) {
        score = result.score.score
        detail = { ...result.score, model: result.model, costUsd: result.costUsd, source: 'background' }
      } else {
        detail = { source: 'background', error: result.reason }
      }
    }

    const companyKey = rewardCompanyKey(post)
    const verified = await memberVerified(uid)
    const limit = limitProblem({ postId: post.id, companyKey }, await rowsOfUser(uid))
    const decision = decideQuality({ score, verified, limit })
    await insert({
      post_id: post.id,
      kind: 'quality',
      user_uid: uid,
      email: post.authorEmail ?? null,
      board,
      company_key: companyKey,
      company_label: companyLabel(post) || null,
      score,
      score_detail: detail,
      status: decision.status,
      reason: decision.reason,
      due_at: new Date((Number(post.createdAt) || Date.now()) + REVIEW_REWARD_HOLD_MS).toISOString(),
      decided_at: decision.status === 'scoring' ? null : new Date().toISOString(),
    })
  } catch (error) {
    console.error('[review-rewards] record failed', post.id, error)
  }
}

// MARK: granting

function launchGiftEnd(profile: Awaited<ReturnType<typeof getSupabaseProfile>>): string | null {
  const now = Date.now()
  if (now < Date.parse(LAUNCH_VERIFIED_UNTIL) && profile && (verifiedSchoolByLaunchEnd(listVerifiedSchools(profile)) || approvedWorkplaceByLaunchEnd(profile))) {
    return LAUNCH_VERIFIED_UNTIL
  }
  return now < Date.parse(LAUNCH_FREE_UNTIL) ? LAUNCH_FREE_UNTIL : null
}

async function grant(row: ReviewRewardRecord, post: CommunityPost): Promise<boolean> {
  const [profile, entitlements] = await Promise.all([getSupabaseProfile(row.user_uid).catch(() => null), listEntitlements(row.user_uid)])
  const currentEnds = [
    ...entitlements.filter((e) => isActiveEntitlement(e)).map((e) => e.current_period_end),
    launchGiftEnd(profile),
  ]
  const period = rewardPeriod({ currentEnds })
  const externalId = `review-reward:${row.id}`
  // Claim it first (two runs at once never grant twice)
  const claimed = await patch(row.id, { status: 'granted', granted_at: new Date().toISOString(), period_start: period.start, period_end: period.end, entitlement_external_id: externalId }, 'pending')
  if (!claimed.length) return false
  try {
    await upsertEntitlement({
      user_uid: row.user_uid,
      email: row.email ?? profile?.email ?? null,
      source: 'gift',
      plan: 'gift',
      status: 'active',
      current_period_end: period.end,
      cancel_at_period_end: true,
      external_id: externalId,
      product_id: `review-reward-${row.kind}`,
      raw: { postId: row.post_id, kind: row.kind, periodStart: period.start, score: row.score },
    })
  } catch (error) {
    await patch(row.id, { status: 'pending', granted_at: null, period_start: null, period_end: null, entitlement_external_id: null }).catch(() => null)
    throw error
  }
  invalidatePremium(row.user_uid)
  const kind = row.kind
  notifyUsers({
    type: 'account',
    userIds: [row.user_uid],
    build: (_t, locale) => ({
      ...reviewRewardText(locale, { kind, company: companyLabel(post), until: period.end }),
      data: { type: 'review_reward', postId: post.id, boardId: post.categoryId === 'cpt-opt' ? 'status' : post.categoryId, kind },
      threadId: `review-reward-${row.id}`,
    }),
  })
  return true
}

export type RewardRunReport = {
  scored: number
  offersAdded: number
  granted: number
  waiting: number
  ineligible: number
  clawedBack: number
  errors: string[]
}

async function loadPosts(ids: string[]): Promise<Map<string, CommunityPost | null>> {
  const found = await getCommunityPostsByIds(ids)
  const out = new Map<string, CommunityPost | null>()
  for (const id of ids) {
    const post = found.get(id) ?? (await getStoredCommunityPost(id).catch(() => null))
    out.set(id, post ?? null)
  }
  return out
}

export async function runReviewRewards(options: { dryRun?: boolean } = {}): Promise<RewardRunReport> {
  const report: RewardRunReport = { scored: 0, offersAdded: 0, granted: 0, waiting: 0, ineligible: 0, clawedBack: 0, errors: [] }
  if (!tableReady()) return report
  const now = Date.now()
  const dryRun = Boolean(options.dryRun)

  // 1. Reviews whose score failed when they were posted
  for (const row of await select('status=eq.scoring&kind=eq.quality&order=created_at.asc&limit=10')) {
    try {
      const post = await getStoredCommunityPost(row.post_id)
      if (!post) {
        if (!dryRun) await patch(row.id, { status: 'ineligible', reason: 'deleted', decided_at: new Date().toISOString() })
        continue
      }
      const parsed = reviewDraftOf(post as unknown as Parameters<typeof reviewDraftOf>[0])
      const result = parsed ? await scoreReviewDraft(parsed.draft, post.sourceLocale, 60_000) : null
      if (!result?.ok) continue
      const others = await rowsOfUser(row.user_uid)
      const decision = decideQuality({
        score: result.score.score,
        verified: await memberVerified(row.user_uid),
        limit: limitProblem({ postId: row.post_id, companyKey: row.company_key }, others),
      })
      report.scored += 1
      if (!dryRun) {
        await patch(row.id, {
          score: result.score.score,
          score_detail: { ...result.score, model: result.model, costUsd: result.costUsd, source: 'background' },
          status: decision.status,
          reason: decision.reason,
          decided_at: new Date().toISOString(),
        })
      }
    } catch (error) {
      report.errors.push(`score ${row.post_id}: ${(error as Error).message}`)
    }
  }

  // 2. Offer bonus: job reviews of the last 90 days scored ≥ 4 whose offer step was verified (합격 인증 approved)
  try {
    const since = new Date(now - 90 * 24 * 60 * 60 * 1000).toISOString()
    const quality = await select(`kind=eq.quality&board=eq.job-review&created_at=gte.${encodeURIComponent(since)}&order=created_at.desc&limit=500`)
    const offers = new Set(
      (await select(`kind=eq.offer&created_at=gte.${encodeURIComponent(since)}&select=post_id&limit=1000`)).map((r) => r.post_id),
    )
    const candidates = quality.filter((r) => !offers.has(r.post_id))
    if (candidates.length) {
      const verifiedIds = await getOfferVerifiedPostIds(candidates.map((r) => ({ id: r.post_id, authorUid: r.user_uid })))
      for (const q of candidates.filter((r) => verifiedIds.has(r.post_id))) {
        const others = await rowsOfUser(q.user_uid)
        // The same review already holding a place (its quality reward) doesn't count against itself
        const placed = q.status === 'pending' || q.status === 'granted'
        const limit = placed ? null : limitProblem({ postId: q.post_id, companyKey: q.company_key }, others)
        const verified = await memberVerified(q.user_uid)
        // Owner 12-15: the offer bonus needs the review's AI score ≥ 4 too (still being scored → next run)
        if (q.score == null) continue
        const reason = q.score < 4 ? 'score_below_4' : !verified ? 'not_verified' : limit
        const status: RewardStatus = reason ? 'ineligible' : 'pending'
        report.offersAdded += 1
        if (!dryRun) {
          await insert({
            post_id: q.post_id,
            kind: 'offer',
            user_uid: q.user_uid,
            email: q.email,
            board: q.board,
            company_key: q.company_key,
            company_label: q.company_label,
            score: q.score,
            status,
            reason,
            due_at: new Date(Math.max(now, Date.parse(q.due_at || q.created_at))).toISOString(),
            decided_at: new Date().toISOString(),
          })
        }
      }
    }
  } catch (error) {
    report.errors.push(`offers: ${(error as Error).message}`)
  }

  // 3. Rewards whose 72-hour hold ended
  const due = await select(`status=eq.pending&due_at=lte.${encodeURIComponent(new Date(now).toISOString())}&order=due_at.asc&limit=50`)
  const duePosts = await loadPosts([...new Set(due.map((r) => r.post_id))])
  for (const row of due) {
    try {
      const post = duePosts.get(row.post_id) ?? null
      const others = await rowsOfUser(row.user_uid)
      const decision = decideAtDue({
        post: postStateOf(post),
        verified: await memberVerified(row.user_uid),
        limit: limitProblem({ postId: row.post_id, companyKey: row.company_key }, others),
        dueAt: Date.parse(row.due_at || row.created_at),
        now,
      })
      if (decision.action === 'wait') {
        report.waiting += 1
      } else if (decision.action === 'ineligible') {
        report.ineligible += 1
        if (!dryRun) await patch(row.id, { status: 'ineligible', reason: decision.reason, decided_at: new Date().toISOString() }, 'pending')
      } else if (dryRun) {
        report.granted += 1
      } else if (post && (await grant(row, post))) {
        report.granted += 1
      }
    } catch (error) {
      report.errors.push(`grant ${row.id}: ${(error as Error).message}`)
    }
  }

  // 4. Clawback: granted rewards whose review was removed for policy reasons
  try {
    const granted = await select('status=eq.granted&order=granted_at.desc&limit=500')
    const posts = await getCommunityPostsByIds([...new Set(granted.map((r) => r.post_id))])
    for (const row of granted) {
      let post: CommunityPost | null | undefined = posts.get(row.post_id)
      if (!post) post = await getStoredCommunityPost(row.post_id).catch(() => null)
      const claw = post ? shouldClawBack(postStateOf(post)) : await removedByTeam(row.post_id)
      if (!claw) continue
      report.clawedBack += 1
      if (!dryRun) await revokeReviewReward(row.id, { actor: 'system', reason: 'policy_removed' })
    }
  } catch (error) {
    report.errors.push(`clawback: ${(error as Error).message}`)
  }

  if (report.granted || report.clawedBack || report.errors.length) {
    console.log(`[review-rewards]${dryRun ? ' (dry run)' : ''}`, JSON.stringify(report))
  }
  return report
}

// MARK: revoke (ERP + clawback)

async function setEntitlementEnd(externalId: string, end: string, canceled: boolean) {
  const res = await rest(`premium_entitlements?external_id=eq.${encodeURIComponent(externalId)}`, {
    method: 'PATCH',
    prefer: 'return=minimal',
    body: JSON.stringify({ current_period_end: end, ...(canceled ? { status: 'canceled' } : {}), updated_at: new Date().toISOString() }),
  })
  if (!res.ok) throw new Error(`Updating the Premium grant failed (HTTP ${res.status}).`)
}

/** Ends a reward: a granted one stops now (rewards stacked after it move earlier); a waiting one never pays. */
export async function revokeReviewReward(id: string, input: { actor: string; reason?: RewardReason; note?: string }) {
  const row = (await select(`id=eq.${encodeURIComponent(id)}&limit=1`))[0]
  if (!row) throw new Error('Reward not found.')
  if (row.status === 'revoked') return { revoked: false, row }
  const reason: RewardReason = input.reason ?? 'manual'
  const values = {
    status: 'revoked' as const,
    reason,
    revoked_at: new Date().toISOString(),
    revoked_by: input.actor.slice(0, 200),
    ...(input.note ? { score_detail: { ...(row.score_detail ?? {}), revokeNote: input.note.slice(0, 500) } } : {}),
  }
  if (row.status !== 'granted' || !row.period_start || !row.period_end || !row.entitlement_external_id) {
    const [updated] = await patch(row.id, values)
    return { revoked: true, row: updated ?? row }
  }
  const later = (await rowsOfUser(row.user_uid)).filter(
    (r) => r.id !== row.id && r.status === 'granted' && r.period_start && r.period_end && r.entitlement_external_id,
  ) as (ReviewRewardRecord & { period_start: string; period_end: string })[]
  const shift = revokeShift({ id: row.id, period_start: row.period_start, period_end: row.period_end }, later)
  await setEntitlementEnd(row.entitlement_external_id, shift.revokedEnd, true)
  for (const moved of shift.moved) {
    const target = later.find((r) => r.id === moved.id)
    if (!target?.entitlement_external_id) continue
    await setEntitlementEnd(target.entitlement_external_id, moved.period_end, false)
    await patch(moved.id, { period_start: moved.period_start, period_end: moved.period_end })
  }
  const [updated] = await patch(row.id, { ...values, period_end: shift.revokedEnd })
  invalidatePremium(row.user_uid)
  return { revoked: true, row: updated ?? row }
}

// MARK: ERP list

export type RewardListItem = ReviewRewardRecord & { postTitle: string | null; postExists: boolean; postHidden: boolean }

export async function listReviewRewards(filter: { status?: string; kind?: string; limit?: number; uid?: string }): Promise<{
  rows: RewardListItem[]
  setupRequired: boolean
}> {
  const parts = ['order=created_at.desc', `limit=${Math.min(Math.max(Number(filter.limit) || 200, 1), 500)}`]
  if (filter.status && ['scoring', 'pending', 'granted', 'revoked', 'ineligible'].includes(filter.status)) parts.push(`status=eq.${filter.status}`)
  if (filter.kind === 'quality' || filter.kind === 'offer') parts.push(`kind=eq.${filter.kind}`)
  if (filter.uid) parts.push(`user_uid=eq.${encodeURIComponent(filter.uid)}`)
  const rows = await select(parts.join('&'))
  if (!tableReady()) return { rows: [], setupRequired: true }
  const posts = await getCommunityPostsByIds([...new Set(rows.map((r) => r.post_id))])
  return {
    setupRequired: false,
    rows: rows.map((row) => {
      const post = posts.get(row.post_id)
      return { ...row, postTitle: post?.title ?? null, postExists: Boolean(post), postHidden: post ? isModerationHidden(post) : false }
    }),
  }
}

export const REVIEW_REWARD_KINDS: RewardKind[] = ['quality', 'offer']
export { REVIEW_REWARD_MIN_SCORE }
