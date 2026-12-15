import { isIdentityVerified } from '@lib/community/schoolGate'
import { profileCommunitySpace, type CommunitySpace } from '@lib/community/space'
import { pointsRest, PointsStoreError } from '@lib/points/rest.server'
import { getSupabaseProfile, type SupabaseProfileRecord } from '@lib/supabase/profile.server'

import { ANALYTICS_SPACES } from './communities'

/*
 * Community spaces in analytics (owner 12-15, supabase/analytics_communities.sql).
 * - analytics_user_space mirrors the profile fields analytics needs (profiles are Storage JSON, not SQL): upserted on
 *   every profile save on this server and whenever /api/track reads a member's profile and sees a change.
 * - /api/track stamps props.space with the member's picked space (null until they pick one).
 * Both are best effort: a failure (or the SQL not run yet) never blocks a profile save or an event.
 */

// compile-time check: the pure list in communities.ts is the same as COMMUNITY_SPACES
const _spacesMatch: readonly CommunitySpace[] = ANALYTICS_SPACES
void _spacesMatch

type UserSpaceRow = {
  uid: string
  space: CommunitySpace | null
  nickname: string | null
  verified: boolean
  account_type: string | null
  status: string | null
}

export function userSpaceRow(profile: SupabaseProfileRecord): UserSpaceRow {
  return {
    uid: profile.uid,
    space: profileCommunitySpace(profile),
    nickname: profile.nickname?.trim() || null,
    verified: isIdentityVerified(profile),
    account_type: profile.accountType ?? null,
    status: profile.status ?? null,
  }
}

/** Last row written per uid on this server (skip writes that change nothing). */
const written = new Map<string, string>()
/** Table missing (SQL not run here): stop trying for 10 minutes. */
let missingUntil = 0

export async function syncUserSpace(profile: SupabaseProfileRecord | null | undefined): Promise<void> {
  if (!profile?.uid || Date.now() < missingUntil) return
  const row = userSpaceRow(profile)
  const fingerprint = JSON.stringify(row)
  if (written.get(row.uid) === fingerprint) return
  try {
    await pointsRest('analytics_user_space?on_conflict=uid', {
      method: 'POST',
      body: JSON.stringify({ ...row, updated_at: new Date().toISOString() }),
      prefer: 'resolution=merge-duplicates,return=minimal',
    })
    if (written.size > 50_000) written.clear()
    written.set(row.uid, fingerprint)
  } catch (error) {
    if (error instanceof PointsStoreError && error.setupRequired) missingUntil = Date.now() + 10 * 60_000
    else console.error('[analytics] user space sync', error)
  }
}

/** Fire and forget (profile saves never wait for analytics). Also forgets the cached space for /api/track. */
export function syncUserSpaceSoon(profile: SupabaseProfileRecord | null | undefined) {
  if (!profile?.uid) return
  trackSpaces.delete(profile.uid)
  void syncUserSpace(profile).catch(() => undefined)
}

// MARK: /api/track

const TRACK_SPACE_TTL_MS = 60_000
const trackSpaces = new Map<string, { at: number; space: Promise<CommunitySpace | null> }>()

/**
 * The member's picked space for stamping events (null = not picked yet / profile unreadable). One profile read per
 * member per minute per server; the read also refreshes analytics_user_space when something changed.
 */
export function trackSpaceOf(uid: string | null | undefined): Promise<CommunitySpace | null> {
  const id = String(uid || '').trim()
  if (!id) return Promise.resolve(null)
  const hit = trackSpaces.get(id)
  if (hit && Date.now() - hit.at < TRACK_SPACE_TTL_MS) return hit.space
  const space = getSupabaseProfile(id)
    .then((profile) => {
      if (profile) void syncUserSpace(profile).catch(() => undefined)
      return profile ? profileCommunitySpace(profile) : null
    })
    .catch(() => null)
  trackSpaces.set(id, { at: Date.now(), space })
  if (trackSpaces.size > 20_000) trackSpaces.delete(trackSpaces.keys().next().value as string)
  return space
}
