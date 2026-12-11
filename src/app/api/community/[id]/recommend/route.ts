import { NextResponse } from 'next/server'

import { apiErrorMessage } from '@lib/i18n/apiError'
import { getRequestT } from '@lib/i18n/server'
import { notifyPostEngagement } from '@lib/push/postEngagementNotify.server'

import { resolveAuthenticatedUser } from '../../../agent-auth/lib/authHelpers'
import { accountSuspendedResponse } from '@lib/supabase/profile.server'
import {
  isCommunityEngagementStorageConfigured,
  listStoredRecommends,
  saveStoredRecommends,
} from '@lib/supabase/communityEngagement.server'
import type { CommunityRecommend } from '@/types/nyc'
import { isPostInViewerSpace } from '@lib/community/space.server'
import { getCommunityPostsByIds } from '@lib/supabase/community.server'
import { requireVerifiedMember } from '@lib/verification/memberGate.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface RouteContext {
  params: Promise<{ id: string }>
}

function buildSummary(
  recommends: CommunityRecommend[],
  viewerUid?: string | null,
) {
  const postRecommends = recommends.filter(
    (item) => item.targetType === 'post' && item.targetId === item.postId,
  )
  return {
    count: postRecommends.length,
    recommendedByMe: viewerUid
      ? postRecommends.some((item) => item.authorUid === viewerUid)
      : false,
  }
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id: postId } = await context.params
    const user = await resolveAuthenticatedUser()
    const recommends = isCommunityEngagementStorageConfigured()
      ? await listStoredRecommends(postId)
      : []

    return NextResponse.json({
      recommends,
      summary: buildSummary(recommends, user?.uid),
    })
  } catch (error) {
    console.error('Community recommend list error:', error)
    return NextResponse.json(
      {
        recommends: [],
        summary: { count: 0, recommendedByMe: false },
        error: 'Failed to load recommends.',
      },
      { status: 500 },
    )
  }
}

type ToggleBody = {
  boardId?: string
}

export async function POST(request: Request, context: RouteContext) {
  const t = await getRequestT(request, 'api')
  if (!isCommunityEngagementStorageConfigured()) {
    return NextResponse.json(
      {
        error: t('common.supabaseNotConfiguredLocal'),
        code: 'STORAGE_UNAVAILABLE',
      },
      { status: 503 },
    )
  }

  const user = await resolveAuthenticatedUser()
  if (!user?.uid) {
    return NextResponse.json({ error: t('common.loginRequired') }, { status: 401 })
  }
  const suspended = await accountSuspendedResponse(user.uid, t)
  if (suspended) return suspended

  const { id: postId } = await context.params
  const payload = (await request.json().catch(() => null)) as ToggleBody | null
  const boardId = String(payload?.boardId || '').trim()
  // 질문·자유 feed (12-10): a post of another community space → not found
  if (!postId.startsWith('mock-')) {
    // board + space never change: the 60-second post list cache (falls back to Storage for a post not in it yet)
    const post = (await getCommunityPostsByIds([postId]).catch(() => new Map())).get(postId)
    if (post && !(await isPostInViewerSpace(post, user.uid))) {
      return NextResponse.json({ error: t('common.postNotFound') }, { status: 404 })
    }
  }

  const existing = await listStoredRecommends(postId)
  const mineIndex = existing.findIndex(
    (item) =>
      item.targetType === 'post' &&
      item.targetId === postId &&
      item.authorUid === user.uid,
  )

  if (mineIndex < 0) {
    // 인증 게이트 (owner 12-11): 새 추천만 막는다 (예전 추천은 취소할 수 있다)
    const gate = await requireVerifiedMember(user, t)
    if (gate) return gate
  }

  let next = existing
  let recommend: CommunityRecommend | null = null

  if (mineIndex >= 0) {
    next = existing.filter((_, index) => index !== mineIndex)
  } else {
    const now = Date.now()
    recommend = {
      id: `rec_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      targetType: 'post',
      targetId: postId,
      postId,
      boardId,
      authorUid: user.uid,
      createdAt: now,
    }
    next = [...existing, recommend]
  }

  try {
    await saveStoredRecommends(postId, next)
    // Author notification: first recommend by this user only (dedupe inside), never to yourself
    if (recommend) notifyPostEngagement({ type: 'post_recommend', postId, actorUid: user.uid })
    return NextResponse.json({
      recommend,
      summary: buildSummary(next, user.uid),
    })
  } catch (error) {
    console.error('Community recommend toggle error:', error)
    return NextResponse.json(
      {
        error: apiErrorMessage(t, error, 'community.recommendFailed'),
      },
      { status: 500 },
    )
  }
}
