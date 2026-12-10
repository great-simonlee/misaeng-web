import { NextResponse } from 'next/server'

import { listCompanyListings } from '@lib/agents/companyListings.server'
import { errorResponse, loginRequired, notMisaeng, signedInUid } from '@lib/agents/http.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** GET → { items: [{ status: 'open' | 'closed', listing }] } — the signed-in agent's company listings ([] for others). */
export async function GET() {
  const blocked = notMisaeng()
  if (blocked) return blocked
  try {
    const uid = await signedInUid()
    if (!uid) return loginRequired()
    return NextResponse.json({ items: await listCompanyListings(uid) })
  } catch (error) {
    return errorResponse(error, 'company listings')
  }
}
