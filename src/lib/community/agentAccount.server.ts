import { getSupabaseServiceClient } from '@lib/supabase/server'

/**
 * The Misaeng account of an ERP agent, found by the agent's ERP email (agent roommate posts, owner 2026-12-24).
 * The ERP and Misaeng share no agent id, so the email is the link, in this order:
 *   1. auth_accounts.email   — the agent signs in to Misaeng with that email (supabase/misaeng_auth.sql)
 *   2. misaeng_in_house      — an active in-house account with that email (supabase/agent_accounts.sql)
 *   3. misaeng_agent_licenses.contact_email of an APPROVED license (supabase/agent_contact_split.sql; skipped when the
 *      column does not exist yet)
 * null = no linked account: the post is written without an author account and shows the agent's name.
 * Never throws (a lookup failure reads as "no account").
 */
export async function findMisaengUidByEmail(email: string | null | undefined): Promise<{ uid: string; via: string } | null> {
  const target = String(email ?? '').trim().toLowerCase()
  if (!target || !target.includes('@')) return null
  // ilike for case only: escape its wildcards (an email may contain "_")
  const pattern = target.replace(/[\\%_]/g, (c) => `\\${c}`)
  let db
  try {
    db = getSupabaseServiceClient()
  } catch {
    return null
  }
  try {
    const auth = await db.from('auth_accounts').select('uid').ilike('email', pattern).limit(1).returns<{ uid: string }[]>()
    const uid = String(auth.data?.[0]?.uid ?? '').trim()
    if (uid) return { uid, via: 'auth' }
  } catch {
    // next source
  }
  try {
    const inHouse = await db.from('misaeng_in_house').select('user_id').ilike('email', pattern).eq('status', 'active').limit(1).returns<{ user_id: string }[]>()
    const uid = String(inHouse.data?.[0]?.user_id ?? '').trim()
    if (uid) return { uid, via: 'in_house' }
  } catch {
    // next source
  }
  try {
    const license = await db
      .from('misaeng_agent_licenses')
      .select('user_id')
      .ilike('contact_email', pattern)
      .eq('status', 'approved')
      .order('created_at', { ascending: false })
      .limit(1)
      .returns<{ user_id: string }[]>()
    const uid = String(license.data?.[0]?.user_id ?? '').trim()
    if (!license.error && uid) return { uid, via: 'license' }
  } catch {
    // no account
  }
  return null
}
