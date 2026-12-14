import { NextResponse } from 'next/server'

import { InquiryError, openThread, replyInThread } from '@lib/marketplace/inquiries.server'
import { resolveAuthenticatedUser } from '../../../agent-auth/lib/authHelpers'
import { CONTENT_BLOCKED_CODE, findBlockedContent } from '@lib/community/contentFilter'
import { getRequestT } from '@lib/i18n/server'
import { accountSuspendedResponse } from '@lib/supabase/profile.server'
import { webChatRefusal } from '@lib/auth/appOnly.server'
import { requireVerifiedMember } from '@lib/verification/memberGate.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface RouteContext {
  params: Promise<{ id: string }>
}

/**
 *   GET               → { thread, messages }  (opening clears the viewer's unread count)
 *   POST { body }     → { ok }                 a reply from either side (push to the other)
 * Replies are app only on Misaeng (owner 12-14): a web cookie session gets 403 APP_ONLY; reading stays open.
 */
export async function GET(_request: Request, context: RouteContext) {
  const user = await resolveAuthenticatedUser()
  if (!user?.uid) return NextResponse.json({ error: 'Login required.' }, { status: 401 })
  const { id } = await context.params
  try {
    return NextResponse.json(await openThread(user.uid, id))
  } catch (error) {
    return failure(error)
  }
}

export async function POST(request: Request, context: RouteContext) {
  const user = await resolveAuthenticatedUser()
  if (!user?.uid) return NextResponse.json({ error: 'Login required.' }, { status: 401 })
  const { id } = await context.params
  const body = ((await request.json().catch(() => null)) || {}) as { body?: unknown }
  // Same rules as comments: suspended accounts can't write, objectionable words are refused
  const t = await getRequestT(request, 'api')
  // 채팅은 앱에서만 (owner 12-14): 웹 쿠키 세션은 403 APP_ONLY
  const webOnly = await webChatRefusal(t)
  if (webOnly) return webOnly
  const suspended = await accountSuspendedResponse(user.uid, t)
  if (suspended) return suspended
  // 인증 게이트 (owner 12-11): 학교·직장 인증 회원만 (src/lib/verification/memberGate.server.ts)
  const gate = await requireVerifiedMember(user, t)
  if (gate) return gate
  if (findBlockedContent(body.body)) {
    return NextResponse.json({ error: t('community.contentBlocked'), code: CONTENT_BLOCKED_CODE }, { status: 400 })
  }
  try {
    await replyInThread({ uid: user.uid, inquiryId: id, body: String(body.body || '') })
    return NextResponse.json({ ok: true })
  } catch (error) {
    return failure(error)
  }
}

function failure(error: unknown) {
  if (error instanceof InquiryError) return NextResponse.json({ error: error.code, code: error.code }, { status: error.status })
  console.error('Marketplace thread error:', error)
  return NextResponse.json({ error: 'Failed to load the inquiry.' }, { status: 500 })
}
