import { NextResponse } from 'next/server'

import { isInternalAuthorized, UNAUTHORIZED_INTERNAL } from '@lib/points/http.server'
import { communitiesOverview } from '@lib/analytics/communities.server'
import { analyticsError } from '@lib/analytics/reports.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * GET /api/internal/analytics/communities?days=7|28 — one card per community space (ko, vi, cn, tw, ja, th, global):
 * members (not picked → ko), verified, Premium, new members, DAU / WAU / MAU / engaged WAU, D1 / D7 / D30, posts,
 * comments, job clicks …, each vs the window before, plus a 30-day trend (supabase/analytics_communities.sql).
 */
export async function GET(request: Request) {
  if (!isInternalAuthorized(request)) return UNAUTHORIZED_INTERNAL()
  const days = new URL(request.url).searchParams.get('days') === '28' ? 28 : 7
  try {
    return NextResponse.json(await communitiesOverview(days))
  } catch (error) {
    return analyticsError(error)
  }
}
