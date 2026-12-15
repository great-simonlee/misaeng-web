import { NextResponse } from 'next/server'

import { isInternalAuthorized, UNAUTHORIZED_INTERNAL } from '@lib/points/http.server'
import { memberActivity, parseActivityFilter } from '@lib/analytics/communities.server'
import { analyticsError, canViewTimeline, clampInt } from '@lib/analytics/reports.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const ITEM_TYPES = new Set(['housing', 'roommate', 'sublet', 'market', 'food', 'community', 'review', 'visa_news', 'company', 'job', 'post'])

/**
 * GET /api/internal/analytics/activity?uid=…&days=30 (1–90)&type=all|views|actions|screens&item=housing|job|…
 * &before=ISO&limit=300 — one member's activity made readable: New York day → session → events, each with a label
 * ("Viewed housing listing"), the screen and the opened item's title (listing address, company + posting title,
 * company, post first line …). Super Admin only (header x-admin-email); every view is logged in
 * analytics_timeline_views.
 */
export async function GET(request: Request) {
  if (!isInternalAuthorized(request)) return UNAUTHORIZED_INTERNAL()
  const viewer = request.headers.get('x-admin-email')?.trim() || ''
  if (!canViewTimeline(viewer)) return NextResponse.json({ error: 'Only the Super Admin can open member activity.', code: 'FORBIDDEN' }, { status: 403 })
  const params = new URL(request.url).searchParams
  const uid = params.get('uid')?.trim() || ''
  if (!uid || uid.length > 128) return NextResponse.json({ error: 'uid is required.' }, { status: 400 })
  const before = params.get('before')
  const item = params.get('item')
  try {
    return NextResponse.json(
      await memberActivity(uid, viewer, {
        days: clampInt(params.get('days'), 1, 90, 30),
        filter: parseActivityFilter(params.get('type')),
        itemType: item && ITEM_TYPES.has(item) ? item : null,
        before: before && Number.isFinite(Date.parse(before)) ? new Date(before).toISOString() : null,
        limit: clampInt(params.get('limit'), 20, 1000, 300),
      }),
    )
  } catch (error) {
    return analyticsError(error)
  }
}
