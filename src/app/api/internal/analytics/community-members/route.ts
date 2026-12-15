import { NextResponse } from 'next/server'

import { isInternalAuthorized, UNAUTHORIZED_INTERNAL } from '@lib/points/http.server'
import { SPACE_MEMBER_SORTS, spaceMembers, type SpaceMembersSort } from '@lib/analytics/communities.server'
import { parseSpaceFilter } from '@lib/analytics/communities'
import { analyticsError, canViewTimeline, clampInt } from '@lib/analytics/reports.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * GET /api/internal/analytics/community-members?space=ko&q=&sort=last_seen|signup|events|nickname&offset=0&limit=50 —
 * members of one space (not picked yet → ko): nickname, masked email, sign-up, last active, verified, Premium (paid),
 * events in 7 days. Super Admin only (header x-admin-email), like the member summaries.
 */
export async function GET(request: Request) {
  if (!isInternalAuthorized(request)) return UNAUTHORIZED_INTERNAL()
  const viewer = request.headers.get('x-admin-email')?.trim() || ''
  if (!canViewTimeline(viewer)) return NextResponse.json({ error: 'Only the Super Admin can view member activity.', code: 'FORBIDDEN' }, { status: 403 })
  const params = new URL(request.url).searchParams
  const space = parseSpaceFilter(params.get('space'))
  if (space === 'all') return NextResponse.json({ error: 'space is required (ko, vi, cn, tw, ja, th, global).' }, { status: 400 })
  const sort = params.get('sort') as SpaceMembersSort | null
  try {
    return NextResponse.json(
      await spaceMembers({
        space,
        q: (params.get('q') ?? '').trim().slice(0, 100),
        sort: sort && SPACE_MEMBER_SORTS.includes(sort) ? sort : 'last_seen',
        offset: clampInt(params.get('offset'), 0, 100000, 0),
        limit: clampInt(params.get('limit'), 1, 200, 50),
      }),
    )
  } catch (error) {
    return analyticsError(error)
  }
}
