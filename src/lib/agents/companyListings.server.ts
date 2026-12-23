import { getBrokerageSettings, agentPhotosForListings, withMisaengDisclosure } from '@lib/agents/brokerage.server'
import { agentListingEmails, isInHouseAgent } from '@lib/agents/agentLicense.server'
import { ListingError } from '@lib/agents/listings.server'
import { normalizeHousingListing } from '@lib/housing/normalize'
import { getSupabaseServiceClient } from '@lib/supabase/server'
import { listAllStoredHousingListings, readRawHousingListing, writeRawHousingListing } from '@lib/supabase/housing.server'
import type { HousingListing } from '@/types/nyc'

/**
 * Company listings (owner 2026-12-09): Misaeng's own (ERP) listings — e.g. the OP units the crawl posts by itself — whose
 * responsible agent is this in-house agent (listing.listedBy.email = the business email on their approved license).
 * They show in the agent hub's 내 리스팅 under their own section, only for the agent named on them; no credits, expiry or
 * Boost. The agent can hide / show them (the crawl never reopens a listing hidden by hand) and edit the description,
 * photos and video; prices, concessions, OP and the move-in date stay the ERP's (the crawl keeps them current).
 */

export type CompanyListing = { status: 'open' | 'closed'; listing: HousingListing }

const MAX_PHOTOS = 30
const MAX_DESCRIPTION = 5000

/** The emails the ERP may name this in-house agent by (license business email + sign-in email), null for others. */
async function ownerEmail(uid: string) {
  if (!(await isInHouseAgent(uid))) return null
  const emails = await agentListingEmails(uid)
  return emails.length ? emails : null
}

const isCompanyListing = (l: { listedBy?: { source?: string | null; email?: string | null } | null }, emails: string[]) =>
  l.listedBy?.source !== 'agent' && emails.includes(String(l.listedBy?.email || '').trim().toLowerCase())

/** This agent's company listings, newest first ([] for anyone else — the hub then shows no section). */
export async function listCompanyListings(uid: string): Promise<CompanyListing[]> {
  const email = await ownerEmail(uid)
  if (!email) return []
  // fresh: the author sees their own edits / ERP changes at once, whichever server answers (the feed's cache is 5 min)
  const mine = (await listAllStoredHousingListings({ fresh: true })).filter((l) => isCompanyListing(l, email))
  const disclosed = withMisaengDisclosure(mine, await getBrokerageSettings(), await agentPhotosForListings(mine))
  return disclosed.map((listing) => ({ status: listing.status === 'closed' ? 'closed' : 'open', listing }))
}

/** The stored file of one of this agent's company listings (404 for anything else). */
async function ownRaw(uid: string, id: string) {
  const email = await ownerEmail(uid)
  if (!email) throw new ListingError('Only the agent on this listing can change it.', 'FORBIDDEN', 403)
  const found = await readRawHousingListing(id)
  const listedBy = (found?.raw.listedBy ?? null) as { source?: string; email?: string } | null
  if (!found || !isCompanyListing({ listedBy }, email)) throw new ListingError('Listing not found.', 'NOT_FOUND', 404)
  return found
}

function toItem(raw: Record<string, unknown>): CompanyListing {
  const listing = normalizeHousingListing(raw) as HousingListing
  return { status: raw.status === 'closed' ? 'closed' : 'open', listing }
}

/** Hide / show on Misaeng — the ERP's "Hide on Misaeng" (withManualListingStatus: drops the crawl's autoClosed flag). */
export async function setCompanyListingStatus(uid: string, id: string, status: 'open' | 'closed') {
  const { bucket, raw } = await ownRaw(uid, id)
  const next: Record<string, unknown> = { ...raw, status, updatedAt: Date.now() }
  const erpSync = raw.erpSync as Record<string, unknown> | undefined
  if (erpSync && ('autoClosed' in erpSync || 'autoClosedAt' in erpSync)) {
    const rest = { ...erpSync }
    delete rest.autoClosed
    delete rest.autoClosedAt
    next.erpSync = rest
  }
  await writeRawHousingListing(bucket, next)
  return toItem(next)
}

export type CompanyListingEdit = { description?: unknown; youtubeUrl?: unknown; images?: unknown }

/**
 * Description, photos (urls: the listing's own, kept in order, plus new ones from /api/agents/uploads) and YouTube link.
 * Own photos replace the same-layout photos on Misaeng (the apps show unit.images first).
 */
export async function editCompanyListing(uid: string, id: string, edit: CompanyListingEdit) {
  const { bucket, raw } = await ownRaw(uid, id)
  const unit = { ...((raw.unit as Record<string, unknown>) || {}) }
  const next: Record<string, unknown> = { ...raw, unit, updatedAt: Date.now() }
  if (edit.description !== undefined) {
    next.description = String(edit.description ?? '').trim().slice(0, MAX_DESCRIPTION)
  }
  if (edit.youtubeUrl !== undefined) {
    const url = String(edit.youtubeUrl ?? '').trim()
    if (url && !/^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(url)) {
      throw new ListingError('Use a YouTube link.', 'INVALID')
    }
    unit.youtubeUrl = url || null
  }
  if (edit.images !== undefined) {
    if (!Array.isArray(edit.images)) throw new ListingError('Photos must be a list.', 'INVALID')
    const own = new Set(
      ((Array.isArray(unit.images) ? unit.images : []) as unknown[]).map((v) =>
        String(typeof v === 'string' ? v : (v as { src?: string; url?: string })?.src || (v as { url?: string })?.url || ''),
      ),
    )
    const base = `${process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '')}/storage/v1/object/public/`
    const images = [...new Set((edit.images as unknown[]).map((v) => String(v ?? '').trim()).filter(Boolean))]
    // Only this listing's photos and files the agent just uploaded (same Supabase project)
    if (images.some((url) => !own.has(url) && !url.startsWith(base))) throw new ListingError('Unknown photo.', 'INVALID')
    if (images.length > MAX_PHOTOS) throw new ListingError(`Up to ${MAX_PHOTOS} photos.`, 'INVALID')
    unit.images = images
    await claimUploads(uid, images.filter((url) => !own.has(url)))
  }
  await writeRawHousingListing(bucket, next)
  return toItem(next)
}

/** New uploads stay (an unclaimed upload deletes itself after 24 h, see listings.server.ts uploadListingFile). */
async function claimUploads(uid: string, urls: string[]) {
  const paths = urls.map((url) => url.split('/storage/v1/object/public/')[1]?.split('/').slice(1).join('/')).filter(Boolean)
  if (!paths.length) return
  await getSupabaseServiceClient()
    .from('misaeng_files')
    .update({ purge_after: null } as never)
    .eq('owner_id', uid)
    .in('path', paths)
}
