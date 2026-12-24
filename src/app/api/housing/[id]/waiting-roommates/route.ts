import { NextResponse } from 'next/server'

import { resolveAuthenticatedUser } from '@/app/api/agent-auth/lib/authHelpers'
import { getRequestContentLocale, getRequestT } from '@lib/i18n/server'
import { normalizeErpRoomType } from '@lib/housing/listing'
import { waitingRoommatesResult } from '@lib/housing/waitingRoommates'
import { loadWaitingRoommates } from '@lib/housing/waitingRoommates.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const NO_STORE = { 'Cache-Control': 'private, no-store' }

/**
 * GET → 200 { listingId, count, roommates: [{ id, type, school, field, gender, country, intro, translated, roomType, since }] }
 * Waiting roommates on a rent listing (owner 2026-12-23): signed-in members only (app Bearer token or web cookie
 * session); logged out → 401 { error, code: 'LOGIN_REQUIRED' } and the screen shows the listing's public count instead.
 * The intro comes in the member's app language (x-locale), then English, then as written. Never cached by browsers.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const t = await getRequestT(request, 'api')
  try {
    const { id } = await params
    const user = await resolveAuthenticatedUser().catch(() => null)
    const result = await waitingRoommatesResult({
      uid: user?.uid,
      listingId: id,
      locale: await getRequestContentLocale(request),
      load: loadWaitingRoommates,
    })
    if (result.status === 401) {
      return NextResponse.json({ error: t('common.loginRequired'), ...result.body }, { status: 401, headers: NO_STORE })
    }
    if (result.status !== 200) return NextResponse.json(result.body, { status: result.status, headers: NO_STORE })
    // Room type as the listing's room keys (master-w-bath …) so every client labels it like 룸 옵션; unknown stays as is
    const roommates = result.body.roommates.map((roommate) => ({
      ...roommate,
      roomType: roommate.roomType ? normalizeErpRoomType(roommate.roomType) ?? roommate.roomType : null,
    }))
    return NextResponse.json({ ...result.body, roommates }, { headers: NO_STORE })
  } catch (error) {
    console.error('Waiting roommates error:', error)
    return NextResponse.json({ error: t('common.requestFailed'), code: 'LOAD_FAILED' }, { status: 500, headers: NO_STORE })
  }
}
