import { NextResponse } from 'next/server'

import { isInternalAuthorized } from '@lib/points/http.server'
import { runReviewRewards } from '@lib/reviewQuality/rewards.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

/**
 * Review rewards run (owner 2026-12-15): scripts/scheduled-runs.mjs calls it with each postings call (every 15 minutes,
 * 10:00–16:00 New York), and the ERP's "Run now". Header `x-internal-secret: $INTERNAL_POINTS_SECRET`.
 * Retries missing AI scores, adds offer bonuses (합격 인증 approved), pays rewards whose 72-hour hold ended and claws
 * back rewards whose review was removed for policy reasons. Idempotent. Body { dryRun: true } changes nothing.
 */
export async function POST(request: Request) {
  if (!isInternalAuthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = ((await request.json().catch(() => null)) || {}) as Record<string, unknown>
  try {
    return NextResponse.json(await runReviewRewards({ dryRun: body.dryRun === true }))
  } catch (error) {
    console.error('[review-rewards] run failed', error)
    return NextResponse.json({ error: (error as Error)?.message || 'Review rewards run failed.' }, { status: 500 })
  }
}
