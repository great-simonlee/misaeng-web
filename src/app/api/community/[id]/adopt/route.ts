import { NextResponse } from 'next/server'

import { getRequestT } from '@lib/i18n/server'

import { resolveAuthenticatedUser } from '../../../agent-auth/lib/authHelpers'
import { accountSuspendedResponse } from '@lib/supabase/profile.server'
import { getStoredCommunityPost, patchStoredCommunityPost } from '@lib/supabase/community.server'
import { listStoredCommunityComments } from '@lib/supabase/communityComments.server'
import { isPostInViewerSpace } from '@lib/community/space.server'
import { getViewerBlockedUids } from '@lib/community/blocks.server'
import { isHeldPost } from '@lib/community/heldPosts'
import { isModerationHidden } from '@lib/community/moderation'
import { isFeedBoard } from '@lib/constants/nyc'
import { ADOPT_ERROR_CODES, ADOPT_UNDO_MS, canUndoAdoption } from '@lib/community/answers'
import { notifyAnswerAdopted } from '@lib/community/answers.server'
import type { CommunityPost } from '@/types/nyc'
import { requireVerifiedMember } from '@lib/verification/memberGate.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface RouteContext {
  params: Promise<{ id: string }>
}

/**
 * 답변 채택 on a 질문 feed post (owner 2026-12-10).
 *   POST   /api/community/{id}/adopt { commentId } → { adoptedCommentId, adoptedAt, undoUntil }
 *   DELETE /api/community/{id}/adopt               → { adoptedCommentId: null } — only within 10 minutes
 * Only the question's author; one adopted answer per question; top-level comments of someone else only.
 * A post the caller can't see is 404 (same rules as reading it); a hidden / held / closed question can't be changed.
 * No points: the feed is separate from points (owner 2026-12-11).
 */
export async function POST(request: Request, context: RouteContext) {
  const t = await getRequestT(request, 'api')
  const user = await resolveAuthenticatedUser()
  if (!user?.uid) return NextResponse.json({ error: t('common.loginRequired') }, { status: 401 })
  const suspended = await accountSuspendedResponse(user.uid, t)
  if (suspended) return suspended
  // 인증 게이트 (owner 12-11): 학교·직장 인증 회원만 (src/lib/verification/memberGate.server.ts)
  const gate = await requireVerifiedMember(user, t)
  if (gate) return gate

  const body = (await request.json().catch(() => null)) as { commentId?: unknown } | null
  const commentId = typeof body?.commentId === 'string' ? body.commentId.trim() : ''
  if (!commentId) return NextResponse.json({ error: t('common.badRequest') }, { status: 400 })

  const { id } = await context.params
  const found = await loadQuestion(id, user.uid)
  if ('response' in found) return found.response
  const { post } = found

  if (post.adoptedCommentId) {
    if (post.adoptedCommentId === commentId) return NextResponse.json(adoptionBody(post))
    return NextResponse.json(
      { error: 'This question already has an adopted answer.', code: ADOPT_ERROR_CODES.alreadyAdopted },
      { status: 409 },
    )
  }

  const comments = await listStoredCommunityComments(post.id)
  const comment = comments.find((item) => item.id === commentId)
  if (!comment || comment.status !== 'open' || isModerationHidden(comment) || comment.authorDeleted) {
    return NextResponse.json({ error: t('comments.notFound'), code: ADOPT_ERROR_CODES.commentGone }, { status: 404 })
  }
  if (comment.parentId) {
    return NextResponse.json(
      { error: 'Only a top-level answer can be adopted.', code: ADOPT_ERROR_CODES.replyComment },
      { status: 400 },
    )
  }
  if (comment.authorUid === user.uid) {
    return NextResponse.json(
      { error: 'You cannot adopt your own answer.', code: ADOPT_ERROR_CODES.ownComment },
      { status: 400 },
    )
  }
  if ((await getViewerBlockedUids(user.uid)).has(comment.authorUid)) {
    return NextResponse.json({ error: t('comments.notFound'), code: ADOPT_ERROR_CODES.commentGone }, { status: 404 })
  }

  const adoptedAt = Date.now()
  const ok = await patchStoredCommunityPost(post.id, { adoptedCommentId: comment.id, adoptedAt })
  if (!ok) return NextResponse.json({ error: t('community.updateFailed') }, { status: 500 })
  const adopted: CommunityPost = { ...post, adoptedCommentId: comment.id, adoptedAt }

  await notifyAnswerAdopted(adopted, comment)
  return NextResponse.json(adoptionBody(adopted))
}

export async function DELETE(request: Request, context: RouteContext) {
  const t = await getRequestT(request, 'api')
  const user = await resolveAuthenticatedUser()
  if (!user?.uid) return NextResponse.json({ error: t('common.loginRequired') }, { status: 401 })
  const suspended = await accountSuspendedResponse(user.uid, t)
  if (suspended) return suspended

  const { id } = await context.params
  const found = await loadQuestion(id, user.uid)
  if ('response' in found) return found.response
  const { post } = found

  if (!post.adoptedCommentId) {
    return NextResponse.json({ error: 'Nothing is adopted.', code: ADOPT_ERROR_CODES.notAdopted }, { status: 409 })
  }
  if (!canUndoAdoption(post.adoptedAt)) {
    return NextResponse.json(
      { error: 'An adoption can only be undone within 10 minutes.', code: ADOPT_ERROR_CODES.locked },
      { status: 409 },
    )
  }
  const ok = await patchStoredCommunityPost(post.id, { adoptedCommentId: null, adoptedAt: null })
  if (!ok) return NextResponse.json({ error: t('community.updateFailed') }, { status: 500 })
  return NextResponse.json({ adoptedCommentId: null, adoptedAt: null, undoUntil: null })
}

function adoptionBody(post: CommunityPost) {
  const adoptedAt = post.adoptedAt ?? null
  return {
    adoptedCommentId: post.adoptedCommentId ?? null,
    adoptedAt,
    undoUntil: adoptedAt ? adoptedAt + ADOPT_UNDO_MS : null,
  }
}

/** The question when the caller is its author and may still change it; otherwise the error response. */
async function loadQuestion(
  id: string,
  uid: string,
): Promise<{ post: CommunityPost } | { response: NextResponse }> {
  const post = await getStoredCommunityPost(id)
  if (!post || !isFeedBoard(post.categoryId) || !(await isPostInViewerSpace(post, uid))) {
    return { response: NextResponse.json({ error: 'Not found' }, { status: 404 }) }
  }
  if (post.authorUid !== uid) {
    return {
      response: NextResponse.json(
        { error: 'Only the question author can adopt an answer.', code: ADOPT_ERROR_CODES.notAuthor },
        { status: 403 },
      ),
    }
  }
  if (!post.isQuestion) {
    return {
      response: NextResponse.json({ error: 'This post is not a question.', code: ADOPT_ERROR_CODES.notQuestion }, { status: 400 }),
    }
  }
  if (post.status === 'closed' || isHeldPost(post) || isModerationHidden(post)) {
    return { response: NextResponse.json({ error: 'Not found' }, { status: 404 }) }
  }
  return { post }
}
