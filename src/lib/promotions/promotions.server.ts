import { TtlCache } from '@lib/supabase/listCache.server'

import { DEFAULT_PROMOTIONS, normalizePromotions, type Promotion } from './promotions'

/**
 * The list the ERP saves (Misaeng › Premium › Promotions), in the PRIVATE bucket: promotions scheduled for later must
 * not be readable before they start. Never saved yet → DEFAULT_PROMOTIONS, so this can go live before the ERP screen.
 */
const PRIVATE_BUCKET = process.env.SUPABASE_HOUSING_PRIVATE_BUCKET?.trim() || 'housing-private'
const CONFIG_PATH = 'config/promotions.json'
const TTL_MS = 30_000

async function fetchPromotions(): Promise<Promotion[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || process.env.SUPABASE_URL?.trim()
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!url || !key) return DEFAULT_PROMOTIONS
  const res = await fetch(`${url}/storage/v1/object/authenticated/${PRIVATE_BUCKET}/${CONFIG_PATH}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'cache-control': 'no-cache' },
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) {
    // Storage answers a missing object with 404, or 400 + "not_found" in the body
    const text = await res.text().catch(() => '')
    if (res.status === 404 || (res.status === 400 && /not.?found/i.test(text))) return DEFAULT_PROMOTIONS
    throw new Error(`Promotions file: HTTP ${res.status}`)
  }
  const list = normalizePromotions(await res.json().catch(() => null))
  if (!list) throw new Error('Promotions file: not a promotions list')
  return list
}

const cache = new TtlCache<Promotion[]>(TTL_MS, 1)
let lastGood: Promotion[] | null = null

/**
 * An ERP change shows within about 30 s here. When Storage can't be read: the last list this server read, else it
 * throws (callers show nothing; the built-in default may be long out of date by then).
 */
export async function getPromotions(): Promise<Promotion[]> {
  try {
    lastGood = await cache.get('list', fetchPromotions)
    return lastGood
  } catch (error) {
    if (lastGood) return lastGood
    throw error
  }
}
