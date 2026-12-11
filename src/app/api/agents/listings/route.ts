import { NextResponse } from 'next/server'

import { createListing, listListings, type ListingInput } from '@lib/agents/listings.server'

import { errorResponse, loginRequired, notMisaeng, signedInUid } from '@lib/agents/http.server'
import { requireVerifiedMember } from '@lib/verification/memberGate.server'
import { getRequestT } from '@lib/i18n/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** The housing board: live listings, plus the viewer's own expired ones (`mineExpired`) for the repost bar. */
export async function GET(request: Request) {
  const blocked = notMisaeng()
  if (blocked) return blocked
  try {
    const limit = Number(new URL(request.url).searchParams.get('limit') ?? 50) || 50
    return NextResponse.json(await listListings(await signedInUid(), limit))
  } catch (error) {
    return errorResponse(error, 'listings')
  }
}

/** Posts a listing from uploaded photos (see /api/agents/uploads). */
export async function POST(request: Request) {
  const blocked = notMisaeng()
  if (blocked) return blocked
  try {
    const uid = await signedInUid()
    if (!uid) return loginRequired()
    // 인증 게이트 (owner 12-11): 매물 등록은 인증 회원만 (면허 승인 에이전트도 인증으로 친다)
    const gate = await requireVerifiedMember({ uid }, await getRequestT(request, 'api'))
    if (gate) return gate
    const body = ((await request.json().catch(() => null)) || {}) as ListingInput
    return NextResponse.json({ listing: await createListing(uid, body) })
  } catch (error) {
    return errorResponse(error, 'post listing')
  }
}
