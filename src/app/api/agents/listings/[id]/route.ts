import { NextResponse } from 'next/server'

import { deleteListing, editListing, getListing, listingEditFor, type ListingInput } from '@lib/agents/listings.server'

import { errorResponse, jsonBody, loginRequired, notMisaeng, signedInUid } from '@lib/agents/http.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ id: string }> }

const UUID = /^[0-9a-f-]{36}$/i
/** The owner's view (edit payload, private street + unit) is never stored by a cache. */
const PRIVATE = { headers: { 'Cache-Control': 'private, no-store' } }

export async function GET(_request: Request, { params }: Props) {
  const blocked = notMisaeng()
  if (blocked) return blocked
  try {
    const { id } = await params
    const viewer = await signedInUid()
    const listing = UUID.test(id) ? await getListing(id, viewer) : null
    if (!listing) return NextResponse.json({ error: 'Listing not found.', code: 'NOT_FOUND' }, { status: 404 })
    return NextResponse.json(await withEdit(listing, id, viewer), listing.mine ? PRIVATE : undefined)
  } catch (error) {
    return errorResponse(error, 'listing')
  }
}

/** Owner only: `edit` = the listing as the create body, for the composer's edit mode (see listingEdit.ts). */
async function withEdit<T extends { mine?: boolean }>(listing: T, id: string, viewer: string | null) {
  const edit = listing.mine ? await listingEditFor(id, viewer) : null
  return edit ? { listing, edit } : { listing }
}

/**
 * The owner edits a live or expired listing: the create body minus listingPlan (ignored). Street, unit, ZIP, area,
 * neighborhood and city can't change (400 LOCATION_LOCKED when sent with another value). No credits. 200 = the GET.
 */
export async function PATCH(request: Request, { params }: Props) {
  const blocked = notMisaeng()
  if (blocked) return blocked
  try {
    const uid = await signedInUid()
    if (!uid) return loginRequired()
    const { id } = await params
    if (!UUID.test(id)) return NextResponse.json({ error: 'Listing not found.', code: 'NOT_FOUND' }, { status: 404 })
    const body = (await jsonBody(request)) as unknown as ListingInput
    await editListing(id, uid, body)
    const listing = await getListing(id, uid)
    if (!listing) return NextResponse.json({ error: 'Listing not found.', code: 'NOT_FOUND' }, { status: 404 })
    return NextResponse.json(await withEdit(listing, id, uid), PRIVATE)
  } catch (error) {
    return errorResponse(error, 'edit listing')
  }
}

/** The owner deletes it: hidden now, gone for good after 7 days. */
export async function DELETE(_request: Request, { params }: Props) {
  const blocked = notMisaeng()
  if (blocked) return blocked
  try {
    const uid = await signedInUid()
    if (!uid) return loginRequired()
    const { id } = await params
    if (!UUID.test(id)) return NextResponse.json({ error: 'Listing not found.', code: 'NOT_FOUND' }, { status: 404 })
    await deleteListing(id, uid)
    return NextResponse.json({ ok: true })
  } catch (error) {
    return errorResponse(error, 'delete listing')
  }
}
