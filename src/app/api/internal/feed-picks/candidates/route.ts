import { NextResponse } from 'next/server'

import { listCandidates } from '@lib/push/popularPosts.server'
import { feedPicksAuth, feedPicksError } from '@lib/push/popularPostsHttp.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** GET /api/internal/feed-picks/candidates?hours=24 — top 5 feed posts per community space with score breakdown. */
export async function GET(request: Request) {
  const auth = feedPicksAuth(request)
  if (auth instanceof NextResponse) return auth
  const params = new URL(request.url).searchParams
  const hours = Number(params.get('hours')) || 24
  // minAuthorDays: local testing only (ignored in production builds)
  const minAuthorDays = params.has('minAuthorDays') ? Number(params.get('minAuthorDays')) : undefined
  try {
    return NextResponse.json(await listCandidates({ hours, minAuthorDays }))
  } catch (error) {
    return feedPicksError(error)
  }
}
