import { NextResponse } from 'next/server'

import { isInternalAuthorized, UNAUTHORIZED_INTERNAL } from '@lib/points/http.server'
import { membersSummary, type MembersSort } from '@lib/analytics/kpi.server'
import { analyticsError, canViewTimeline, clampInt } from '@lib/analytics/reports.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const SORTS: MembersSort[] = ['last_seen', 'sessions', 'screens']

/**
 * GET /api/internal/analytics/users?days=7&sort=last_seen|sessions|screens&q=&offset=0&limit=50 — one row per member
 * active in the window (internal accounts left out): last seen, sessions, screens, top 3 pages, actions.
 * Super Admin only (header x-admin-email), like the timeline.
 */
export async function GET(request: Request) {
  if (!isInternalAuthorized(request)) return UNAUTHORIZED_INTERNAL()
  const viewer = request.headers.get('x-admin-email')?.trim() || ''
  if (!canViewTimeline(viewer)) return NextResponse.json({ error: 'Only the Super Admin can view member activity.', code: 'FORBIDDEN' }, { status: 403 })
  const params = new URL(request.url).searchParams
  const sortRaw = params.get('sort') as MembersSort | null
  try {
    return NextResponse.json(
      await membersSummary({
        days: clampInt(params.get('days'), 1, 31, 7),
        sort: sortRaw && SORTS.includes(sortRaw) ? sortRaw : 'last_seen',
        q: (params.get('q') ?? '').slice(0, 100),
        offset: clampInt(params.get('offset'), 0, 100000, 0),
        limit: clampInt(params.get('limit'), 1, 100, 50),
      }),
    )
  } catch (error) {
    return analyticsError(error)
  }
}
