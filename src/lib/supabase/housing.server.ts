import {
  housingListingMatchesCity,
  type CityId,
} from '@lib/constants/cities'
import { normalizeHousingListing } from '@lib/housing/normalize'
import { TtlCache } from '@lib/supabase/listCache.server'
import type { HousingListing } from '@/types/nyc'

const DEFAULT_BUCKET = 'housing'
const FALLBACK_BUCKET = 'avatars'

function getSupabaseUrl() {
  return process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || null
}

function getSupabaseSecretKey() {
  return process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || null
}

function getPreferredBucket() {
  return process.env.SUPABASE_HOUSING_BUCKET?.trim() || DEFAULT_BUCKET
}

export function isHousingStorageConfigured() {
  return Boolean(getSupabaseUrl() && getSupabaseSecretKey())
}

function storageHeaders(contentType?: string) {
  const secretKey = getSupabaseSecretKey()
  const headers: Record<string, string> = {
    apikey: secretKey || '',
    Authorization: `Bearer ${secretKey || ''}`,
  }
  if (contentType) headers['Content-Type'] = contentType
  return headers
}

async function storageFetch(path: string, init: RequestInit = {}) {
  const url = getSupabaseUrl()
  if (!url || !getSupabaseSecretKey()) return null
  try {
    return await fetch(`${url}${path}`, {
      ...init,
      signal: init.signal ?? AbortSignal.timeout(12000),
    })
  } catch {
    return null
  }
}

async function bucketExists(bucket: string) {
  const res = await storageFetch(`/storage/v1/bucket/${bucket}`, {
    method: 'GET',
    headers: storageHeaders(),
  })
  return Boolean(res?.ok)
}

async function resolveBucket() {
  const preferred = getPreferredBucket()
  if (await bucketExists(preferred)) return preferred
  if (preferred !== FALLBACK_BUCKET && (await bucketExists(FALLBACK_BUCKET))) {
    return FALLBACK_BUCKET
  }
  return preferred
}

async function fetchListingJson(bucket: string, objectPath: string) {
  const res = await storageFetch(`/storage/v1/object/${bucket}/${objectPath}`, {
    method: 'GET',
    headers: storageHeaders(),
  })
  if (!res?.ok) return null
  const data = await res.json().catch(() => null)
  return normalizeHousingListing(data)
}

/** Storage object list page size (its maximum) */
const STORAGE_LIST_PAGE = 1000
/**
 * Every listing file (open and closed), read once per 5 min per server (owner 2026-12-23, egress guard: was 30 s, and
 * each reload downloads every listing JSON with the service key — uncached Supabase egress that grows with the number of
 * listings × reloads). Concurrent misses share one load (TtlCache keeps the in-flight promise), failures are not
 * cached. Listings are written by the ERP (shows up here within 5 min; the detail page reads its file directly, so it
 * is always current) and by writeRawHousingListing below (patches this server's copy at once). The housing feed uses
 * the open ones; the agents' building lookup (src/lib/agents/buildingLookup.server.ts) uses all of them.
 */
export const HOUSING_LIST_TTL_MS = 5 * 60_000
const housingCache = new TtlCache<HousingListing[]>(HOUSING_LIST_TTL_MS, 1)

async function loadAllHousingListings(): Promise<HousingListing[]> {
  const bucket = await resolveBucket()
  // 1000개씩 끝까지 넘겨 읽는다 (예전엔 1000개 넘는 매물이 목록에서 빠졌다)
  const names: string[] = []
  for (let offset = 0; ; offset += STORAGE_LIST_PAGE) {
    const res = await storageFetch(`/storage/v1/object/list/${bucket}`, {
      method: 'POST',
      headers: storageHeaders('application/json'),
      body: JSON.stringify({
        prefix: 'listings/',
        limit: STORAGE_LIST_PAGE,
        offset,
        sortBy: { column: 'updated_at', order: 'desc' },
      }),
    })
    // 실패는 캐시하지 않는다
    if (!res?.ok) throw new Error('Housing list failed')
    const items = ((await res.json().catch(() => null)) as Array<{ name?: string }> | null) || []
    names.push(...items.map((item) => String(item?.name || '').trim()).filter((name) => name.endsWith('.json')))
    if (items.length < STORAGE_LIST_PAGE) break
  }

  const listings = (
    await Promise.all(
      names.map((name) => fetchListingJson(bucket, name.startsWith('listings/') ? name : `listings/${name}`)),
    )
  ).filter((listing): listing is HousingListing => Boolean(listing))

  return listings.sort((a, b) => b.createdAt - a.createdAt)
}

/**
 * Every stored listing, open and closed (newest first). [] when storage is not set up or the read fails.
 * `fresh`: skip this server's cached copy (and refresh it) — only for a listing's own author (agents' company listings,
 * a handful of signed-in agents), so they see an ERP change at once; never for public feeds.
 */
export async function listAllStoredHousingListings({ fresh = false }: { fresh?: boolean } = {}): Promise<HousingListing[]> {
  if (!isHousingStorageConfigured()) return []
  if (fresh) housingCache.delete('all')
  return housingCache.get('all', loadAllHousingListings).catch(() => [] as HousingListing[])
}

export async function listStoredHousingListings(
  city?: CityId,
): Promise<HousingListing[]> {
  if (!isHousingStorageConfigured()) return []
  const listings = await listAllStoredHousingListings()
  return listings.filter((listing) => listing.status === 'open' && (city ? housingListingMatchesCity(listing, city) : true))
}

/**
 * The listing file exactly as stored (not normalized), for the few writers here (agents' company listings, owner
 * 2026-12-09) that must keep every field the ERP wrote — translations, erpSync, sharedMedia …
 */
export async function readRawHousingListing(id: string): Promise<{ bucket: string; raw: Record<string, unknown> } | null> {
  if (!isHousingStorageConfigured()) return null
  const listingId = String(id || '').trim()
  if (!/^[A-Za-z0-9_-]+$/.test(listingId)) return null
  const bucket = await resolveBucket()
  const res = await storageFetch(`/storage/v1/object/${bucket}/listings/${listingId}.json`, { method: 'GET', headers: storageHeaders() })
  if (!res?.ok) return null
  const raw = await res.json().catch(() => null)
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? { bucket, raw: raw as Record<string, unknown> } : null
}

/** Writes a listing file back (upsert) and drops this server's listing cache. */
export async function writeRawHousingListing(bucket: string, raw: Record<string, unknown>) {
  const id = String(raw.id || '').trim()
  if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new Error('Listing id is required.')
  const res = await storageFetch(`/storage/v1/object/${bucket}/listings/${id}.json`, {
    method: 'POST',
    headers: { ...storageHeaders('application/json'), 'x-upsert': 'true', 'cache-control': 'no-cache' },
    body: JSON.stringify(raw),
  })
  if (!res?.ok) throw new Error(`Could not save listing ${id}.`)
  // Put the saved listing into this server's cached list right away (no full reload of every file after each edit)
  const saved = normalizeHousingListing(raw)
  housingCache.patch('all', (list) => {
    const rest = list.filter((listing) => listing.id !== id)
    return saved ? [saved, ...rest].sort((a, b) => b.createdAt - a.createdAt) : rest
  })
}

export async function getStoredHousingListing(
  id: string,
): Promise<HousingListing | null> {
  if (!isHousingStorageConfigured()) return null
  const listingId = String(id || '').trim()
  if (!listingId) return null
  const bucket = await resolveBucket()
  return fetchListingJson(bucket, `listings/${listingId}.json`)
}
