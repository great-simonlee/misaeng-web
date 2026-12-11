import { NextResponse } from 'next/server'

import { sendHistory } from '@lib/push/popularPosts.server'
import { feedPicksAuth, feedPicksError } from '@lib/push/popularPostsHttp.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** GET /api/internal/feed-picks/history?limit=30 — popular-post sends with opens (push_opened events) and open rate. */
export async function GET(request: Request) {
  const auth = feedPicksAuth(request)
  if (auth instanceof NextResponse) return auth
  try {
    return NextResponse.json(await sendHistory(Number(new URL(request.url).searchParams.get('limit')) || 30))
  } catch (error) {
    return feedPicksError(error)
  }
}
