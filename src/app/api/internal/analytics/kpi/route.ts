import { NextResponse } from 'next/server'

import { isInternalAuthorized, UNAUTHORIZED_INTERNAL } from '@lib/points/http.server'
import { kpiSummary } from '@lib/analytics/kpi.server'
import { analyticsError } from '@lib/analytics/reports.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * GET /api/internal/analytics/kpi — the simple ERP KPI page: DAU, WAU, sign-ups (7d), week-1 retention, push opens (7d),
 * purchases (7d), each vs a week before with a 30-point sparkline, and the 8 most used screens (7d, unique people).
 */
export async function GET(request: Request) {
  if (!isInternalAuthorized(request)) return UNAUTHORIZED_INTERNAL()
  try {
    return NextResponse.json(await kpiSummary())
  } catch (error) {
    return analyticsError(error)
  }
}
