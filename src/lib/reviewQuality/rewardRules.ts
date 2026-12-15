/**
 * Review rewards (owner 2026-12-15) — pure decisions (unit tested by rewardRules.test.mjs); storage, the 72-hour run,
 * the Premium grant and the push are in rewards.server.ts.
 *
 *   quality  AI score ≥ 4 on a NEW interview / visa review → 3 months of Premium. Below 4 → nothing. Likes → nothing.
 *   offer    the review's offer step verified with proof (the existing 합격 인증 flow: the member uploads the offer, the
 *            team approves it in the ERP → Verifications) → +3 more months. Job reviews only; the review's AI score must be ≥ 4 too (owner 12-15).
 * Guards
 *   - paid only after a 72-hour hold; a review removed / hidden by then doesn't pay (hidden by reports: waits until
 *     the team decides, up to 14 days after the hold)
 *   - only members whose school or workplace is verified (checked when the review is posted and again when paid)
 *   - one rewarded review per company per member (visa reviews: per visa type), max 2 rewarded reviews per rolling
 *     30 days (a review waiting in the hold holds its place)
 *   - clawback: the grant ends when the review is later removed for policy reasons (ERP remove / admin or legal hide)
 *   - the score is decided once, when the review is posted: edits never re-score, so editing can't raise a reward
 * Premium: a premium_entitlements row (source 'gift', plan 'gift', external_id `review-reward:<id>`) — the apps show it
 * as "N일 남음" like any gift. Stacking: a reward starts when the member's current free Premium ends (launch gift,
 * codes, gifts, earlier rewards; a paid subscription's current period) and runs 3 months from there.
 */

export const REVIEW_REWARD_MONTHS = 3
export const REVIEW_REWARD_HOLD_MS = 72 * 60 * 60 * 1000
export const REVIEW_REWARD_WINDOW_MS = 30 * 24 * 60 * 60 * 1000
export const REVIEW_REWARD_MAX_PER_WINDOW = 2
/** A review hidden by reports at the end of the hold waits this long for the team's decision, then doesn't pay. */
export const REVIEW_REWARD_HIDDEN_GRACE_MS = 14 * 24 * 60 * 60 * 1000

export type RewardKind = 'quality' | 'offer'
/** scoring = waiting for the AI score; pending = in the 72-hour hold; ineligible = never pays (reason says why). */
export type RewardStatus = 'scoring' | 'pending' | 'granted' | 'revoked' | 'ineligible'

export type RewardReason =
  | 'score_below_4'
  | 'not_verified'
  | 'company_limit'
  | 'monthly_limit'
  | 'removed'
  | 'hidden'
  | 'deleted'
  | 'policy_removed'
  | 'manual'
  | 'not_scored'

export type RewardRow = {
  id: string
  post_id: string
  kind: RewardKind
  user_uid: string
  status: RewardStatus
  company_key: string | null
  created_at: string
  due_at: string | null
  granted_at?: string | null
  period_start?: string | null
  period_end?: string | null
}

/** Which "company" a review counts against: the linked company, else the company name; visa reviews: the visa type. */
export function rewardCompanyKey(post: {
  categoryId: string
  companyId?: string | null
  location?: string | null
  cptOptType?: string | null
}): string | null {
  if (post.categoryId === 'job-review') {
    if (post.companyId) return `company:${post.companyId}`
    const name = String(post.location ?? '')
      .toLowerCase()
      .normalize('NFKC')
      .replace(/[\s.,·'"()\-_/&]+/g, '')
      .replace(/(inc|llc|corp|corporation|ltd|co)$/u, '')
    return name ? `name:${name}` : null
  }
  if (post.categoryId === 'status') return post.cptOptType ? `visa:${post.cptOptType}` : 'visa:other'
  return null
}

/** Rows that hold a "rewarded review" place (one per review: the quality row, or the offer row on its own). */
function holdsPlace(row: RewardRow) {
  return row.status === 'pending' || row.status === 'granted'
}

/**
 * Can this review (post) become a rewarded review now? Looks at the member's other reward rows.
 * `others` = every reward row of the member except this post's.
 */
export function limitProblem(
  input: { postId: string; companyKey: string | null; now?: number },
  others: RewardRow[],
): 'company_limit' | 'monthly_limit' | null {
  const now = input.now ?? Date.now()
  const placed = others.filter((row) => row.post_id !== input.postId && holdsPlace(row))
  if (input.companyKey && placed.some((row) => row.company_key === input.companyKey)) return 'company_limit'
  const recentPosts = new Set(
    placed
      .filter((row) => now - Date.parse(row.granted_at || row.created_at) < REVIEW_REWARD_WINDOW_MS)
      .map((row) => row.post_id),
  )
  if (recentPosts.size >= REVIEW_REWARD_MAX_PER_WINDOW) return 'monthly_limit'
  return null
}

/** The decision when a review is posted (quality row). */
export function decideQuality(input: {
  score: number | null
  verified: boolean
  limit: 'company_limit' | 'monthly_limit' | null
}): { status: RewardStatus; reason: RewardReason | null } {
  if (input.score == null) return { status: 'scoring', reason: null }
  if (input.score < 4) return { status: 'ineligible', reason: 'score_below_4' }
  if (!input.verified) return { status: 'ineligible', reason: 'not_verified' }
  if (input.limit) return { status: 'ineligible', reason: input.limit }
  return { status: 'pending', reason: null }
}

export type PostState = {
  exists: boolean
  /** moderation.hidden and not restored */
  hidden: boolean
  /** ERP remove, or hidden by the team / a legal takedown (policy) */
  policyRemoved: boolean
  closed?: boolean
}

/** At the end of the hold: pay, wait (hidden by reports, still being decided) or never pay. */
export function decideAtDue(input: {
  post: PostState
  verified: boolean
  limit: 'company_limit' | 'monthly_limit' | null
  dueAt: number
  now?: number
}): { action: 'grant' } | { action: 'wait' } | { action: 'ineligible'; reason: RewardReason } {
  const now = input.now ?? Date.now()
  if (!input.post.exists) return { action: 'ineligible', reason: 'deleted' }
  if (input.post.policyRemoved) return { action: 'ineligible', reason: 'removed' }
  if (input.post.hidden) {
    return now - input.dueAt > REVIEW_REWARD_HIDDEN_GRACE_MS ? { action: 'ineligible', reason: 'hidden' } : { action: 'wait' }
  }
  if (!input.verified) return { action: 'ineligible', reason: 'not_verified' }
  if (input.limit) return { action: 'ineligible', reason: input.limit }
  return { action: 'grant' }
}

/** A granted reward whose review was later removed for policy reasons ends (author deletes don't). */
export function shouldClawBack(post: PostState): boolean {
  return post.exists ? post.policyRemoved : false
}

export function addMonths(iso: string | number, months: number): string {
  const date = new Date(typeof iso === 'number' ? iso : Date.parse(iso))
  const day = date.getUTCDate()
  date.setUTCMonth(date.getUTCMonth() + months)
  // Jan 31 + 1 month → Feb 28/29, not Mar 3
  if (date.getUTCDate() < day) date.setUTCDate(0)
  return date.toISOString()
}

/** Where a new reward period starts: now, or the latest end of the member's current Premium (stacking). */
export function rewardPeriod(input: { now?: number; currentEnds: (string | null | undefined)[]; months?: number }): {
  start: string
  end: string
} {
  const now = input.now ?? Date.now()
  const latest = input.currentEnds
    .map((value) => (value ? Date.parse(value) : NaN))
    .filter((ms) => Number.isFinite(ms) && ms > now)
    .reduce((max, ms) => Math.max(max, ms), now)
  const start = new Date(latest).toISOString()
  return { start, end: addMonths(start, input.months ?? REVIEW_REWARD_MONTHS) }
}

/**
 * Ending a reward early: its own end becomes now (or its start if it hadn't started), and rewards stacked after it
 * move earlier by the time it no longer covers. Returns the new ends by reward id.
 */
export function revokeShift(
  revoked: { id: string; period_start: string; period_end: string },
  later: { id: string; period_start: string; period_end: string }[],
  now = Date.now(),
): { revokedEnd: string; moved: { id: string; period_start: string; period_end: string }[] } {
  const start = Date.parse(revoked.period_start)
  const end = Date.parse(revoked.period_end)
  const cut = Math.max(now, start)
  const lost = Math.max(0, end - cut)
  const moved = later
    .filter((row) => row.id !== revoked.id && Date.parse(row.period_start) >= end - 1000)
    .map((row) => ({
      id: row.id,
      period_start: new Date(Math.max(now, Date.parse(row.period_start) - lost)).toISOString(),
      period_end: new Date(Math.max(now, Date.parse(row.period_end) - lost)).toISOString(),
    }))
  return { revokedEnd: new Date(Math.min(end, cut)).toISOString(), moved }
}
