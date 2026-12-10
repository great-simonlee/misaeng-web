import { NextResponse } from 'next/server'
import { getRequestLocale } from '@lib/i18n/server'
import { parseCityId } from '@lib/constants/cities'
import { isAttachmentKind } from '@lib/community/attachment'
import { searchAttachables } from '@lib/community/attachment.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * GET /api/community/attachments?kind=housing|job|food|company&q=…&city=nyc — the feed composer's "미생에서 첨부" sheet
 * (owner 2026-12-10). Up to 30 items as card snapshots `{ kind, id, title, subtitle, imageUrl, deepLink }`, the same
 * shape posts read back in `attachment`. Public data only (open listings, public postings, active companies, open
 * 맛집 posts), so no sign-in.
 */
export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams
    const kind = params.get('kind')
    if (!isAttachmentKind(kind)) {
      return NextResponse.json({ items: [], error: 'Unknown kind.' }, { status: 400 })
    }
    const locale = await getRequestLocale(request)
    const items = await searchAttachables({
      kind,
      q: params.get('q') ?? '',
      locale,
      city: parseCityId(params.get('city')) ?? undefined,
    })
    return NextResponse.json({ items })
  } catch (error) {
    console.error('Community attachments search error:', error)
    return NextResponse.json({ items: [], error: 'Failed to search.' }, { status: 500 })
  }
}
