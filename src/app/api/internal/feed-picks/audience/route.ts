import { NextResponse } from 'next/server'

import { audienceFor } from '@lib/push/popularPosts.server'
import { feedPicksAuth, feedPicksError } from '@lib/push/popularPostsHttp.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** GET /api/internal/feed-picks/audience?postId=… — the real audience of a popular-post push and who is left out. */
export async function GET(request: Request) {
  const auth = feedPicksAuth(request)
  if (auth instanceof NextResponse) return auth
  try {
    return NextResponse.json(await audienceFor(new URL(request.url).searchParams.get('postId') || ''))
  } catch (error) {
    return feedPicksError(error)
  }
}
