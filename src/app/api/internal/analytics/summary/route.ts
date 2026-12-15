import { NextResponse } from 'next/server'

import { isInternalAuthorized, UNAUTHORIZED_INTERNAL } from '@lib/points/http.server'
import { analyticsError, clampInt, summary } from '@lib/analytics/reports.server'
import { parseSpaceFilter } from '@lib/analytics/communities'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * GET /api/internal/analytics/summary?days=7|28&space=all|ko|vi|… — today vs the same weekday last week, a daily series,
 * platforms. A space reads space_metrics_daily (supabase/analytics_communities.sql).
 */
export async function GET(request: Request) {
  if (!isInternalAuthorized(request)) return UNAUTHORIZED_INTERNAL()
  const params = new URL(request.url).searchParams
  const days = clampInt(params.get('days'), 7, 90, 28)
  try {
    return NextResponse.json(await summary(days, parseSpaceFilter(params.get('space'))))
  } catch (error) {
    return analyticsError(error)
  }
}
