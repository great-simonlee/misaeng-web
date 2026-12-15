import { adminGetUser, isSupabaseAuthConfigured } from '@lib/auth/supabaseAuth.server'
import { TtlCache } from '@lib/supabase/listCache.server'

/**
 * When an account was created (ms), from Supabase Auth (`auth.users.created_at`; profiles don't store it).
 * Never changes, so it is cached for a day per server; null when unknown (older non-Supabase ids, Auth unreachable —
 * not cached then, tried again on the next call).
 */
const cache = new TtlCache<number | null>(24 * 60 * 60_000, 20_000)

export function accountCreatedAt(uid: string | null | undefined): Promise<number | null> {
  const id = String(uid || '').trim()
  if (!id || !isSupabaseAuthConfigured()) return Promise.resolve(null)
  return cache
    .get(id, async () => {
      const user = await adminGetUser(id)
      const at = Date.parse(user.createdAt || '')
      if (!Number.isFinite(at)) throw new Error('no created_at')
      return at
    })
    .catch(() => null)
}
