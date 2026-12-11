import { NextResponse } from 'next/server'

import { sendPopularPost } from '@lib/push/popularPosts.server'
import { feedPicksAuth, feedPicksError } from '@lib/push/popularPostsHttp.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * POST /api/internal/feed-picks/send { postId, title, body } — Super Admin only. While POPULAR_PUSH_LIVE is off the
 * push goes only to the Super Admin's account (the real audience size is still recorded).
 */
export async function POST(request: Request) {
  const auth = feedPicksAuth(request, { superAdmin: true })
  if (auth instanceof NextResponse) return auth
  const body = ((await request.json().catch(() => null)) || {}) as Record<string, unknown>
  try {
    return NextResponse.json(
      await sendPopularPost({
        postId: String(body.postId || ''),
        title: String(body.title || ''),
        body: String(body.body || ''),
        sentBy: auth.email,
      }),
    )
  } catch (error) {
    return feedPicksError(error)
  }
}
