import { TtlCache } from '@lib/supabase/listCache.server'

import { parseStoredWaitingRoommates, type StoredWaitingRoommates } from './waitingRoommates'

/** PRIVATE bucket (never public) the ERP writes the profiles to; read here with the service key only. */
const PRIVATE_BUCKET = process.env.SUPABASE_HOUSING_PRIVATE_BUCKET?.trim() || 'housing-private'

/**
 * Per listing, 5 min per server (owner 2026-12-23, same egress guard as the housing list): the ERP's changes show up
 * within 5 min. Concurrent misses share one read; failures are not cached; "no object" (404) is cached as none.
 */
export const WAITING_ROOMMATES_TTL_MS = 5 * 60_000
const cache = new TtlCache<StoredWaitingRoommates | null>(WAITING_ROOMMATES_TTL_MS, 2000)

async function readPrivateObject(listingId: string): Promise<StoredWaitingRoommates | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!url || !key) return null
  const res = await fetch(`${url}/storage/v1/object/${PRIVATE_BUCKET}/waiting-roommates/${encodeURIComponent(listingId)}.json`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  })
  // Storage answers 400 "Object not found" (older API) or 404 for a missing object; the bucket may not exist yet either
  if (res.status === 404 || res.status === 400) return null
  if (!res.ok) throw new Error(`Waiting roommates read failed (${res.status})`)
  return parseStoredWaitingRoommates(await res.json().catch(() => null), listingId)
}

export function loadWaitingRoommates(listingId: string): Promise<StoredWaitingRoommates | null> {
  return cache.get(listingId, () => readPrivateObject(listingId))
}
