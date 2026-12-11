import { NextResponse } from 'next/server'

import { getRequestT } from '@lib/i18n/server'

import { resolveAuthenticatedUser } from '../../../../agent-auth/lib/authHelpers'
import { accountSuspendedResponse } from '@lib/supabase/profile.server'
import { getStoredCommunityPost } from '@lib/supabase/community.server'
import { isPostInViewerSpace } from '@lib/community/space.server'
import { getViewerBlockedUids } from '@lib/community/blocks.server'
import { isHeldPost } from '@lib/community/heldPosts'
import { isModerationHidden } from '@lib/community/moderation'
import { isFeedBoard } from '@lib/constants/nyc'
import {
  isPollClosed,
  normalizeStoredPoll,
  POLL_CLOSED_CODE,
  POLL_INVALID_CODE,
  POLL_RATE_LIMIT_CODE,
  validPollChoice,
  type StoredPoll,
} from '@lib/community/poll'
import {
  allowPollVoteChange,
  pollViewsFor,
  PollVotesMissing,
  setPollVotes,
} from '@lib/supabase/pollVotes.server'
import type { CommunityPost } from '@/types/nyc'
import { requireVerifiedMember } from '@lib/verification/memberGate.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface RouteContext {
  params: Promise<{ id: string }>
}

/**
 * Feed poll votes (owner 2026-12-10).
 *   POST   /api/community/{id}/poll/vote { optionIds: string[] } → { poll } — sets / changes the caller's choice
 *   DELETE /api/community/{id}/poll/vote                         → { poll } — takes it back
 * Login required; a post the caller can't see (other community space, hidden, held, blocked author) is 404, a closed
 * poll 409 POLL_CLOSED, a bad choice 400 POLL_INVALID, more than 20 changes a minute 429. Authors can vote too.
 * Voting earns no points.
 */
export async function POST(request: Request, context: RouteContext) {
  const body = (await request.json().catch(() => null)) as { optionIds?: unknown } | null
  return vote(request, context, body?.optionIds ?? null)
}

export async function DELETE(request: Request, context: RouteContext) {
  return vote(request, context, [])
}

async function vote(request: Request, context: RouteContext, rawOptionIds: unknown) {
  const t = await getRequestT(request, 'api')
  const user = await resolveAuthenticatedUser()
  if (!user?.uid) {
    return NextResponse.json({ error: t('common.loginRequired') }, { status: 401 })
  }
  const suspended = await accountSuspendedResponse(user.uid, t)
  if (suspended) return suspended
  // 인증 게이트 (owner 12-11): 투표는 인증 회원만 (DELETE = 투표 취소는 그대로)
  if (Array.isArray(rawOptionIds) && rawOptionIds.length > 0) {
    const gate = await requireVerifiedMember(user, t)
    if (gate) return gate
  }

  const { id } = await context.params
  const found = await loadVisiblePoll(id, user.uid)
  if (!found) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const { post, poll } = found

  if (isPollClosed(poll)) {
    return NextResponse.json({ error: 'Poll closed', code: POLL_CLOSED_CODE }, { status: 409 })
  }
  const retract = Array.isArray(rawOptionIds) && rawOptionIds.length === 0
  const optionIds = retract ? [] : validPollChoice(poll, rawOptionIds)
  if (!optionIds) {
    return NextResponse.json(
      {
        error: poll.multi ? 'Choose at least one option.' : 'Choose exactly one option.',
        code: POLL_INVALID_CODE,
      },
      { status: 400 },
    )
  }
  if (!allowPollVoteChange(user.uid)) {
    return NextResponse.json(
      { error: 'Too many votes. Try again in a minute.', code: POLL_RATE_LIMIT_CODE },
      { status: 429 },
    )
  }

  try {
    await setPollVotes(post.id, user.uid, optionIds)
  } catch (error) {
    if (error instanceof PollVotesMissing) {
      return NextResponse.json({ error: 'Polls are not available yet.', code: 'STORAGE_UNAVAILABLE' }, { status: 503 })
    }
    console.error('Poll vote error:', error)
    return NextResponse.json({ error: 'Could not save your vote.' }, { status: 500 })
  }
  const views = await pollViewsFor([post], user.uid)
  return NextResponse.json({ poll: views.get(post.id) ?? null })
}

/** The post and its poll when the caller may vote on it; null = 404 (same rules as reading the post). */
async function loadVisiblePoll(
  id: string,
  uid: string,
): Promise<{ post: CommunityPost; poll: StoredPoll } | null> {
  const post = await getStoredCommunityPost(id)
  if (!post || !isFeedBoard(post.categoryId)) return null
  const poll = normalizeStoredPoll(post.poll)
  if (!poll) return null
  const isAuthor = post.authorUid === uid
  if (!isAuthor) {
    if (post.status === 'closed' || isHeldPost(post) || isModerationHidden(post)) return null
    if (post.authorUid && (await getViewerBlockedUids(uid)).has(post.authorUid)) return null
  }
  if (!(await isPostInViewerSpace(post, uid))) return null
  return { post, poll }
}
