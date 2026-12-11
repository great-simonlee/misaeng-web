/*
 * 피드 공유 · 저장 수 (owner 2026-12-11) — supabase/feed_post_shares.sql.
 * Saves come from post_saves (kind 'community'); shares from community_post_shares (one per member per post).
 * Counts are cached a minute per post and fetched for a whole list page in one RPC. A missing table / function
 * (SQL not run yet) means no numbers: posts go out without saveCount / shareCount and sharing still works.
 */
import { isFeedBoard } from '@lib/constants/nyc'
import type { CommunityPost } from '@/types/nyc'

type Counts = { saveCount: number; shareCount: number }

const TTL_MS = 60_000
const MAX_ENTRIES = 5000
const cache = new Map<string, { at: number; counts: Counts }>()

function cached(id: string): Counts | null {
  const hit = cache.get(id)
  return hit && Date.now() - hit.at < TTL_MS ? hit.counts : null
}

function remember(id: string, counts: Counts) {
  cache.delete(id)
  cache.set(id, { at: Date.now(), counts })
  if (cache.size > MAX_ENTRIES) {
    const oldest = cache.keys().next().value
    if (oldest !== undefined) cache.delete(oldest)
  }
}
/** When the table / function was found missing; checked again after MISSING_RECHECK_MS (the SQL may run later). */
let missingAt = 0
const MISSING_RECHECK_MS = 5 * 60_000
const isMissing = () => missingAt > 0 && Date.now() - missingAt < MISSING_RECHECK_MS
let warnedMissing = false

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  return url && key ? { url, key } : null
}

async function rest(path: string, body: unknown, prefer?: string): Promise<unknown> {
  const c = config()
  if (!c || isMissing()) return null
  const res = await fetch(`${c.url}/rest/v1/${path}`, {
    method: 'POST',
    headers: {
      apikey: c.key,
      Authorization: `Bearer ${c.key}`,
      'Content-Type': 'application/json',
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: JSON.stringify(body),
    cache: 'no-store',
    signal: AbortSignal.timeout(6000),
  })
  const text = await res.text()
  const data = text ? (JSON.parse(text) as unknown) : null
  if (!res.ok) {
    const code = (data as { code?: string } | null)?.code
    if (code === 'PGRST202' || code === 'PGRST205' || code === '42P01' || code === '42883') {
      missingAt = Date.now()
      if (!warnedMissing) {
        warnedMissing = true
        console.warn('Feed share / save counts: run supabase/feed_post_shares.sql to show them.')
      }
      return null
    }
    throw new Error(`Feed counts request failed (${res.status}).`)
  }
  return data
}

/** Adds saveCount / shareCount to the feed posts (others untouched). Never throws. */
export async function withFeedSaveShareCounts<T extends CommunityPost>(posts: T[]): Promise<T[]> {
  const ids = [...new Set(posts.filter((post) => isFeedBoard(post.categoryId)).map((post) => post.id))]
  if (!ids.length) return posts
  const known = new Map<string, Counts>()
  const wanted: string[] = []
  for (const id of ids) {
    const hit = cached(id)
    if (hit) known.set(id, hit)
    else wanted.push(id)
  }
  if (wanted.length) {
    try {
      const rows = (await rest('rpc/feed_post_counts', { p_ids: wanted })) as
        | { post_id: string; saves: number | string; shares: number | string }[]
        | null
      for (const row of rows ?? []) {
        const counts = { saveCount: Number(row.saves) || 0, shareCount: Number(row.shares) || 0 }
        remember(row.post_id, counts)
        known.set(row.post_id, counts)
      }
    } catch (error) {
      console.error('Feed counts error:', error)
    }
  }
  if (!known.size) return posts
  return posts.map((post) => {
    const counts = known.get(post.id)
    return counts && isFeedBoard(post.categoryId) ? { ...post, ...counts } : post
  })
}

export function invalidateFeedCounts(postId: string) {
  cache.delete(String(postId || '').trim())
}

/** Counts a member's first share of a post. Returns false when shares are not stored (SQL not run). */
export async function recordFeedShare(postId: string, uid: string): Promise<boolean> {
  try {
    const result = await rest('community_post_shares?on_conflict=post_id,user_id', { post_id: postId, user_id: uid },
      'resolution=ignore-duplicates,return=minimal')
    if (isMissing()) return false
    void result
    invalidateFeedCounts(postId)
    return true
  } catch (error) {
    console.error('Feed share record error:', error)
    return false
  }
}
