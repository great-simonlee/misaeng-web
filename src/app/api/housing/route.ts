import { NextResponse } from 'next/server'
import { localizeListings } from '@lib/translations/localize.server'
import { getRequestContentLocale } from '@lib/i18n/server'

import { parseCityId } from '@lib/constants/cities'
import { toPublicHousingListing } from '@lib/housing/publicListing'
import { listStoredHousingListings } from '@lib/supabase/housing.server'
import { pageAfter, pageLimit } from '@lib/community/listPage'
import { getListingArea } from '@lib/constants/housingMock'
import { matchesHousingFilter, readHousingFilter } from '@lib/housing/listFilter'
import { normalizeHousingListing } from '@lib/housing/normalize'
import { waitingRoommateCounts } from '@lib/housing/roommateFilter'
import { getListingMediaRank, partitionListingsByMedia } from '@lib/housing/listing'
import type { HousingListing } from '@/types/nyc'
import { agentHousingListings } from '@lib/agents/listings.server'
import { agentPhotosForListings, getBrokerageSettings, withMisaengDisclosure } from '@lib/agents/brokerage.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams
    const city = parseCityId(params.get('city'))
    // The app's own language (vi, ja, zh, th) picks that translation, then English (owner 2026-12-17)
    const locale = await getRequestContentLocale(request)
    const [stored, agents, brokerage] = await Promise.all([
      listStoredHousingListings(city ?? undefined),
      agentHousingListings(city),
      getBrokerageSettings(),
    ])
    // Misaeng's own (ERP) listings get the brokerage disclosure; licensed agents' listings (Premium first) carry their own.
    // Listings with photos always come first, floor-plan-only next, no media last (owner 12-07);
    // agents-first-then-newest stays as is inside each bucket.
    const listings = partitionListingsByMedia(
      [
        ...agents,
        ...localizeListings(withMisaengDisclosure(stored, brokerage, await agentPhotosForListings(stored)), locale),
      ].map(toPublicHousingListing),
      (raw) => normalizeHousingListing(raw),
    )
    // ?limit= (web list, owner 11-23): open listings newest first, filtered here, one page at a time.
    // Without it the full list as before (apps, hub).
    const limit = pageLimit(params.get('limit'))
    if (limit != null) {
      const open = listings
        .map((raw) => ({ raw, listing: normalizeHousingListing(raw) }))
        .filter((item): item is { raw: (typeof listings)[number]; listing: HousingListing } => Boolean(item.listing) && item.listing!.status === 'open')
        .sort((a, b) => getListingMediaRank(a.listing) - getListingMediaRank(b.listing) || b.listing.createdAt - a.listing.createdAt)
      // 동네 칩 숫자는 필터와 상관없이 전체 매물 기준 (화면이 예전에 하던 것과 같다)
      const areaCounts: Record<string, number> = {}
      for (const { listing } of open) areaCounts[getListingArea(listing)] = (areaCounts[getListingArea(listing)] ?? 0) + 1
      const filter = readHousingFilter(params)
      const matching = open.filter(({ listing }) => matchesHousingFilter(listing, filter)).map(({ raw, listing }) => ({ id: listing.id, raw }))
      // 룸메이트 대기 chip (owner 2026-12-23): shown only when the city has such listings; its number = what it would leave
      const waitingRoommates = waitingRoommateCounts(
        open.map(({ listing }) => listing),
        (listing) => matchesHousingFilter(listing, { ...filter, roommates: false }),
      )
      const { page, nextCursor } = pageAfter(matching, params.get('cursor'), limit)
      return NextResponse.json({ listings: page.map((item) => item.raw), nextCursor, total: matching.length, areaCounts, waitingRoommates })
    }
    return NextResponse.json({ listings })
  } catch (error) {
    console.error('Housing list error:', error)
    return NextResponse.json(
      { listings: [], error: 'Failed to load housing listings.' },
      { status: 500 },
    )
  }
}
