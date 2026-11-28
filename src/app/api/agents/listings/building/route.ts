import { NextResponse } from 'next/server'

import { isInHouseAgent } from '@lib/agents/agentLicense.server'
import { lookupBuilding, NO_BUILDING } from '@lib/agents/buildingLookup.server'

import { errorResponse, loginRequired, notMisaeng, signedInUid } from '@lib/agents/http.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * GET ?street=<street line>&zip=<5 digits> → { building, matchedAddress } (owner 11-28): the building info of
 * Misaeng's own ERP listing at that address, in the composer's `building` shape, for in-house agents only. Anyone
 * else, an unknown address or bad input → { building: null, matchedAddress: null } (never says whether it exists).
 */
export async function GET(request: Request) {
  const blocked = notMisaeng()
  if (blocked) return blocked
  try {
    const uid = await signedInUid()
    if (!uid) return loginRequired()
    const params = new URL(request.url).searchParams
    const street = (params.get('street') ?? '').slice(0, 160)
    const zip = (params.get('zip') ?? '').trim()
    const headers = { 'Cache-Control': 'no-store' }
    if (!(await isInHouseAgent(uid))) return NextResponse.json(NO_BUILDING, { headers })
    return NextResponse.json(await lookupBuilding(street, zip), { headers })
  } catch (error) {
    return errorResponse(error, 'building lookup')
  }
}
