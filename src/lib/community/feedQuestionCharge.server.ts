import { getPointsConfig, ruleAmount } from '@lib/points/config.server'
import { isPointsLedgerActive } from '@lib/points/engine.server'
import { captureHold, getPointsState, holdPoints, releaseHold } from '@lib/points/ledger.server'
import { enc, pointsRest, PointsStoreError } from '@lib/points/rest.server'
import { nyMonthStart } from '@lib/points/time'

/*
 * 피드 질문 = 미생포인트 (owner 12-11). A feed post tagged 질문 costs spend.feed_question (5P) after
 * quota.feed_question_free_monthly (2) free ones per New York month. Charged only (no reward to the answerer) and never
 * refunded: deleting the question keeps the charge, and the free ones are counted from feed_question_charges, so
 * deleting a free question doesn't give it back (supabase/feed_questions.sql).
 *
 * Off (questions free, nothing recorded) while the points ledger isn't active or the table hasn't been created yet, so
 * posting never breaks on points.
 */

const SOURCE = 'feed_question'

export type FeedQuestionQuote = {
  /** Charging is on (ledger active + table ready). Off = every question is free. */
  enabled: boolean
  cost: number
  freeMonthly: number
  freeLeft: number
  /** Points the member can spend now (null when off). */
  available: number | null
  /** What the next question costs: 0 while free ones are left. */
  charge: number
}

const OFF: FeedQuestionQuote = { enabled: false, cost: 0, freeMonthly: 0, freeLeft: 0, available: null, charge: 0 }

type ChargeRow = { post_id: string; amount: number; created_at: string }

let missingAt = 0

async function chargesThisMonth(uid: string): Promise<ChargeRow[] | null> {
  if (missingAt && Date.now() - missingAt < 5 * 60_000) return null
  try {
    const since = nyMonthStart().toISOString()
    return (
      (await pointsRest<ChargeRow[]>(
        `feed_question_charges?user_id=eq.${enc(uid)}&created_at=gte.${enc(since)}&select=post_id,amount,created_at`,
      )) ?? []
    )
  } catch (error) {
    if (error instanceof PointsStoreError && error.setupRequired) {
      missingAt = Date.now()
      return null
    }
    throw error
  }
}

export async function feedQuestionQuote(uid: string): Promise<FeedQuestionQuote> {
  if (!(await isPointsLedgerActive().catch(() => false))) return OFF
  const config = await getPointsConfig()
  const cost = ruleAmount(config, 'spend.feed_question')
  if (!config.tablesReady || cost <= 0) return OFF
  const rows = await chargesThisMonth(uid)
  if (!rows) return OFF
  const freeMonthly = ruleAmount(config, 'quota.feed_question_free_monthly')
  const freeUsed = rows.filter((r) => r.amount === 0).length
  const freeLeft = Math.max(0, freeMonthly - freeUsed)
  const state = await getPointsState(uid)
  return { enabled: true, cost, freeMonthly, freeLeft, available: state.available, charge: freeLeft > 0 ? 0 : cost }
}

export type FeedQuestionHold = { postId: string; uid: string; amount: number; holdId: string | null } | null

/**
 * Before the question is saved: hold the points (or take a free one). Throws pointsErrors.insufficient (409
 * INSUFFICIENT_POINTS) when the member can't pay. null = charging is off.
 */
export async function holdFeedQuestion(uid: string, postId: string): Promise<FeedQuestionHold> {
  const quote = await feedQuestionQuote(uid)
  if (!quote.enabled) return null
  if (quote.charge === 0) return { postId, uid, amount: 0, holdId: null }
  const hold = await holdPoints({
    uid,
    amount: quote.charge,
    sourceType: SOURCE,
    sourceId: postId,
    key: `feed_question:${postId}`,
  })
  return { postId, uid, amount: quote.charge, holdId: hold.holdId }
}

/** The question was saved: capture the hold and record the charge (free ones too, so they stay counted). */
export async function commitFeedQuestion(hold: FeedQuestionHold) {
  if (!hold) return
  if (hold.holdId) await captureHold(hold.holdId, 'feed_question')
  await pointsRest('feed_question_charges?on_conflict=post_id', {
    method: 'POST',
    prefer: 'resolution=ignore-duplicates,return=minimal',
    body: JSON.stringify({ post_id: hold.postId, user_id: hold.uid, amount: hold.amount }),
  })
}

/** Saving failed: give the held points back. */
export async function cancelFeedQuestion(hold: FeedQuestionHold) {
  if (hold?.holdId) await releaseHold(hold.holdId, 'system', 'feed question not saved').catch((e) => console.error('Feed question release:', e))
}
