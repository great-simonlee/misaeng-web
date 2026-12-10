import { NextResponse } from 'next/server'

import { resolveAuthenticatedUser } from '../../../agent-auth/lib/authHelpers'
import { isSpaceScopedBoard } from '@lib/community/space'
import { isPostInViewerSpace } from '@lib/community/space.server'
import { getStoredCommunityPost, incrementStoredCommunityViewCount } from '@lib/supabase/community.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface RouteContext {
  params: Promise<{ id: string }>
}

export async function POST(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params
    // 질문·자유 feed (12-10): a post of another community space → not found (no view counted)
    const stored = await getStoredCommunityPost(id)
    if (stored && isSpaceScopedBoard(stored.categoryId)) {
      const user = await resolveAuthenticatedUser()
      if (!(await isPostInViewerSpace(stored, user?.uid))) {
        return NextResponse.json({ viewCount: 0, error: 'Not found' }, { status: 404 })
      }
    }
    const post = stored ? await incrementStoredCommunityViewCount(id) : null
    if (!post) {
      return NextResponse.json(
        { viewCount: 0, error: 'Not found' },
        { status: 404 },
      )
    }
    return NextResponse.json({ viewCount: post.viewCount })
  } catch (error) {
    console.error('Community view increment error:', error)
    return NextResponse.json(
      { viewCount: 0, error: 'Failed to record view.' },
      { status: 500 },
    )
  }
}
