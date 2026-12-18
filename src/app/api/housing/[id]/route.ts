import { NextResponse } from 'next/server'
import { localizeListing } from '@lib/translations/localize.server'
import { getRequestContentLocale } from '@lib/i18n/server'

import { toPublicHousingListing } from '@lib/housing/publicListing'
import { getStoredHousingListing } from '@lib/supabase/housing.server'
import { agentHousingListing } from '@lib/agents/listings.server'
import { agentPhotosForListings, getBrokerageSettings, withMisaengDisclosure } from '@lib/agents/brokerage.server'
import { signedInUid } from '@lib/agents/http.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface HousingDetailRouteProps {
  params: Promise<{ id: string }>
}

export async function GET(request: Request, { params }: HousingDetailRouteProps) {
  try {
    const { id } = await params
    // Licensed agents' listings (misaeng_listings) use ids `agent-<uuid>`. Its owner also gets it when it isn't live
    // (expired / rented / removed: agentListing.status, status 'closed'); everyone else 404 unless it is live.
    if (id.startsWith('agent-')) {
      const viewer = await signedInUid().catch(() => null)
      const agent = await agentHousingListing(id, viewer)
      if (!agent) return NextResponse.json({ listing: null }, { status: 404 })
      return NextResponse.json(
        { listing: toPublicHousingListing(agent) },
        agent.agentListing?.mine ? { headers: { 'Cache-Control': 'private, no-store' } } : undefined,
      )
    }
    const listing = await getStoredHousingListing(id)
    if (!listing || listing.status === 'closed') {
      return NextResponse.json({ listing: null }, { status: 404 })
    }
    // The app's own language (vi, ja, zh, th) picks that translation, then English (owner 2026-12-17)
    const locale = await getRequestContentLocale(request)
    const [disclosed] = withMisaengDisclosure([listing], await getBrokerageSettings(), await agentPhotosForListings([listing]))
    return NextResponse.json({
      listing: toPublicHousingListing(localizeListing(disclosed, locale)),
    })
  } catch (error) {
    console.error('Housing detail error:', error)
    return NextResponse.json(
      { listing: null, error: 'Failed to load housing listing.' },
      { status: 500 },
    )
  }
}
