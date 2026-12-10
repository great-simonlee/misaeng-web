import { NextResponse } from 'next/server'

import { editCompanyListing, setCompanyListingStatus } from '@lib/agents/companyListings.server'
import { errorResponse, jsonBody, loginRequired, notMisaeng, signedInUid } from '@lib/agents/http.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

/** POST { action: 'hide' | 'show' } → { item } (lib/agents/companyListings.server.ts). */
export async function POST(request: Request, { params }: Params) {
  const blocked = notMisaeng()
  if (blocked) return blocked
  try {
    const uid = await signedInUid()
    if (!uid) return loginRequired()
    const { id } = await params
    const body = await jsonBody(request)
    if (body.action !== 'hide' && body.action !== 'show') {
      return NextResponse.json({ error: 'Unknown action.', code: 'INVALID' }, { status: 400 })
    }
    return NextResponse.json({ item: await setCompanyListingStatus(uid, id, body.action === 'hide' ? 'closed' : 'open') })
  } catch (error) {
    return errorResponse(error, 'company listing status')
  }
}

/** PATCH { description?, youtubeUrl?, images?: [url] } → { item } (prices / concessions stay the ERP's). */
export async function PATCH(request: Request, { params }: Params) {
  const blocked = notMisaeng()
  if (blocked) return blocked
  try {
    const uid = await signedInUid()
    if (!uid) return loginRequired()
    const { id } = await params
    return NextResponse.json({ item: await editCompanyListing(uid, id, await jsonBody(request)) })
  } catch (error) {
    return errorResponse(error, 'company listing edit')
  }
}
