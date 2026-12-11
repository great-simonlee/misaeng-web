import { NextResponse } from 'next/server'

import { getRequestLocale, getT } from '@lib/i18n/server'

import { resolveAuthenticatedUser } from '../../../agent-auth/lib/authHelpers'
import { getSupabaseProfile } from '@lib/supabase/profile.server'
import { getStoredCommunityPost } from '@lib/supabase/community.server'
import { isShareToFeedBoard } from '@lib/community/attachment'
import { parseShareToFeedInput, shareCommunityPostToFeed } from '@lib/community/shareToFeed.server'
import { requireVerifiedMember } from '@lib/verification/memberGate.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface RouteContext {
  params: Promise<{ id: string }>
}

/**
 * POST /api/community/{id}/share-to-feed { text? } — "피드에도 공유" for an existing 맛집 / 중고거래 / 면접·취업 / 비자 post
 * of the caller (a retry when the create call's share failed). Idempotent: an already shared post returns the same
 * feed post. → { shared: true, feedPostId } | { shared: false, shareSkippedReason }. No points.
 */
export async function POST(request: Request, context: RouteContext) {
  const locale = await getRequestLocale(request)
  const t = await getT(locale, 'api')
  const user = await resolveAuthenticatedUser()
  if (!user?.uid) return NextResponse.json({ error: t('common.loginRequired') }, { status: 401 })
  const profile = await getSupabaseProfile(user.uid)
  if (profile?.status === 'suspended') {
    return NextResponse.json({ error: t('common.accountSuspended') }, { status: 403 })
  }
  // 인증 게이트 (owner 12-11): 학교·직장 인증 회원만 (src/lib/verification/memberGate.server.ts)
  const gate = await requireVerifiedMember(user, t, { profile })
  if (gate) return gate
  const { id } = await context.params
  const original = await getStoredCommunityPost(id)
  if (!original || original.authorUid !== user.uid || !isShareToFeedBoard(original.categoryId)) {
    return NextResponse.json({ error: t('common.postNotFound'), shared: false, shareSkippedReason: 'not_found' }, { status: 404 })
  }
  const body = (await request.json().catch(() => null)) as { text?: unknown } | null
  const input = parseShareToFeedInput(body ?? {}) ?? { text: '' }
  const result = await shareCommunityPostToFeed({ original, profile, text: input.text, locale })
  return NextResponse.json(result)
}
