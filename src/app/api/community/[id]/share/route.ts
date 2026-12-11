import { NextResponse } from 'next/server'

import { resolveAuthenticatedUser } from '../../../agent-auth/lib/authHelpers'
import { recordFeedShare, withFeedSaveShareCounts } from '@lib/community/feedCounts.server'
import { isPostInViewerSpace } from '@lib/community/space.server'
import { isFeedBoard } from '@lib/constants/nyc'
import { getStoredCommunityPost } from '@lib/supabase/community.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface RouteContext {
  params: Promise<{ id: string }>
}

/**
 * 피드 공유 수 (owner 2026-12-11): the app calls this when a member opens the share sheet for a feed post.
 *   POST /api/community/{id}/share → { shareCount } (null when shares are not stored yet — supabase/feed_post_shares.sql)
 * One count per member per post (opening it again doesn't add). Signed out → 401, nothing counted.
 */
export async function POST(_request: Request, context: RouteContext) {
  const user = await resolveAuthenticatedUser()
  if (!user?.uid) return NextResponse.json({ error: 'Login required' }, { status: 401 })
  const { id } = await context.params
  const post = await getStoredCommunityPost(id)
  if (!post || post.status !== 'open' || !isFeedBoard(post.categoryId) || !(await isPostInViewerSpace(post, user.uid))) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }
  const stored = await recordFeedShare(post.id, user.uid)
  if (!stored) return NextResponse.json({ shareCount: null })
  const [counted] = await withFeedSaveShareCounts([post])
  return NextResponse.json({ shareCount: counted.shareCount ?? null })
}
