import { NextResponse } from 'next/server'

import { isInternalAuthorized, UNAUTHORIZED_INTERNAL } from '@lib/points/http.server'
import { communityDetail } from '@lib/analytics/communities.server'
import { parseSpaceFilter } from '@lib/analytics/communities'
import { analyticsError, clampInt } from '@lib/analytics/reports.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * GET /api/internal/analytics/community?space=ko&days=7 (1–31) — one space: top screens, the most opened listings /
 * posts / companies / jobs with their titles, actions (posts, comments, job clicks …), platforms, top searches.
 * No member is named here.
 */
export async function GET(request: Request) {
  if (!isInternalAuthorized(request)) return UNAUTHORIZED_INTERNAL()
  const params = new URL(request.url).searchParams
  const space = parseSpaceFilter(params.get('space'))
  if (space === 'all') return NextResponse.json({ error: 'space is required (ko, vi, cn, tw, ja, th, global).' }, { status: 400 })
  try {
    return NextResponse.json(await communityDetail(space, clampInt(params.get('days'), 1, 31, 7)))
  } catch (error) {
    return analyticsError(error)
  }
}
