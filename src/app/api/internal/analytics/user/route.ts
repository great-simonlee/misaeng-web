import { NextResponse } from 'next/server'

import { isInternalAuthorized, UNAUTHORIZED_INTERNAL } from '@lib/points/http.server'
import { memberSummary } from '@lib/analytics/kpi.server'
import { analyticsError, canViewTimeline, clampInt } from '@lib/analytics/reports.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * GET /api/internal/analytics/user?uid=…&days=30 — one member: visits per day (heatmap), top pages, the latest 20 page
 * views, actions. Super Admin only (header x-admin-email); every view is logged in analytics_timeline_views.
 */
export async function GET(request: Request) {
  if (!isInternalAuthorized(request)) return UNAUTHORIZED_INTERNAL()
  const viewer = request.headers.get('x-admin-email')?.trim() || ''
  if (!canViewTimeline(viewer)) return NextResponse.json({ error: 'Only the Super Admin can view member activity.', code: 'FORBIDDEN' }, { status: 403 })
  const params = new URL(request.url).searchParams
  const uid = params.get('uid')?.trim() || ''
  if (!uid || uid.length > 128) return NextResponse.json({ error: 'uid is required.' }, { status: 400 })
  try {
    return NextResponse.json(await memberSummary(uid, viewer, clampInt(params.get('days'), 7, 90, 30)))
  } catch (error) {
    return analyticsError(error)
  }
}
