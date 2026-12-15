import { NextResponse } from 'next/server'

import { internalActor, isInternalAuthorized } from '@lib/points/http.server'
import { listReviewRewards, revokeReviewReward } from '@lib/reviewQuality/rewards.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * ERP → Misaeng → Premium → Review rewards (owner 2026-12-15). Header `x-internal-secret: $INTERNAL_POINTS_SECRET`,
 * `x-admin-id` = the admin's email (recorded as revoked_by).
 *   GET  ?status=scoring|pending|granted|revoked|ineligible&kind=quality|offer&uid=&limit=  → { rows, setupRequired }
 *   POST { action: 'revoke', id, note? } → { revoked, row }   ends a granted reward now (Premium stacked after it moves
 *        earlier) or stops a waiting one
 */
export async function GET(request: Request) {
  if (!isInternalAuthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const params = new URL(request.url).searchParams
  try {
    return NextResponse.json(
      await listReviewRewards({
        status: params.get('status') || undefined,
        kind: params.get('kind') || undefined,
        uid: params.get('uid') || undefined,
        limit: Number(params.get('limit')) || undefined,
      }),
    )
  } catch (error) {
    console.error('[review-rewards] list failed', error)
    return NextResponse.json({ error: 'Failed to load review rewards.' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  if (!isInternalAuthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = ((await request.json().catch(() => null)) || {}) as Record<string, unknown>
  const id = String(body.id || '').trim()
  if (body.action !== 'revoke' || !/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: 'action revoke and id are required.' }, { status: 400 })
  }
  try {
    const note = typeof body.note === 'string' ? body.note.trim() : undefined
    return NextResponse.json(await revokeReviewReward(id, { actor: internalActor(request, body), reason: 'manual', note }))
  } catch (error) {
    const message = (error as Error)?.message || 'Revoke failed.'
    return NextResponse.json({ error: message }, { status: message === 'Reward not found.' ? 404 : 500 })
  }
}
