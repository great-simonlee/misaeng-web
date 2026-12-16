import { headers } from 'next/headers'

import { accountCreatedAt } from '@lib/auth/accountCreatedAt.server'
import { hasPremiumAccess } from '@lib/premium/access.server'
import { pointsRest, pointsRpc, PointsStoreError } from '@lib/points/rest.server'
import { TtlCache } from '@lib/supabase/listCache.server'
import { getViewerCommunitySpace } from '@lib/community/space.server'
import {
  DEFAULT_REVIEW_SPACE,
  effectiveReviewSpace,
  parseReviewSpace,
  type DevicePeer,
  type ReviewSpace,
  type ReviewSpaceViewer,
} from '@lib/community/reviewSpaceLock'

/*
 * Server side of the other-community review lock (rules: reviewSpaceLock.ts).
 *
 * - Author spaces: one read of analytics_user_space (uid → space, supabase/analytics_communities.sql) for all
 *   members, cached 5 minutes per server — lists, search and counts decide every review without a profile read.
 *   Table missing / unreadable → empty map (old reviews count as 'ko' until it is readable again).
 * - Same phone: account_devices (supabase/account_devices.sql) — account_device_peers(uid) gives the accounts seen on
 *   the viewer's phones; the earliest-created one decides the viewer's free community. Cached 10 minutes per viewer.
 *   Recorded from /api/track (install id) and /api/app/push/device (push token), best effort.
 */

const AUTHOR_SPACES_TTL_MS = 5 * 60_000
const PAGE = 1000
const authorSpacesCache = new TtlCache<Map<string, string | null>>(AUTHOR_SPACES_TTL_MS, 1)
let authorSpacesMissingUntil = 0

async function readAuthorSpaces(): Promise<Map<string, string | null>> {
  const out = new Map<string, string | null>()
  if (Date.now() < authorSpacesMissingUntil) return out
  try {
    for (let offset = 0; offset < 200_000; offset += PAGE) {
      const rows = await pointsRest<{ uid: string; space: string | null }[]>(
        `analytics_user_space?select=uid,space&order=uid.asc&limit=${PAGE}&offset=${offset}`,
      )
      for (const row of rows ?? []) if (row?.uid) out.set(row.uid, row.space ?? null)
      if (!rows || rows.length < PAGE) break
    }
  } catch (error) {
    if (error instanceof PointsStoreError && error.setupRequired) authorSpacesMissingUntil = Date.now() + 10 * 60_000
    else console.error('[reviewSpaceLock] author spaces', error)
  }
  return out
}

/** uid → current community of every member (cached). Never throws. */
export function getAuthorSpaces(): Promise<Map<string, string | null>> {
  return authorSpacesCache.get('all', readAuthorSpaces).catch(() => new Map())
}

/** Forget the cached map (a member switched community on this server). */
export function forgetAuthorSpaces() {
  authorSpacesCache.clear()
}

// MARK: devices

const peersCache = new TtlCache<DevicePeer[]>(10 * 60_000, 20_000)
let devicesMissingUntil = 0

async function readPeers(uid: string): Promise<DevicePeer[]> {
  if (Date.now() < devicesMissingUntil) return []
  let rows: { uid: string; first_seen_at: string }[] = []
  try {
    rows = (await pointsRpc<{ uid: string; first_seen_at: string }[]>('account_device_peers', { p_uid: uid })) ?? []
  } catch (error) {
    if (error instanceof PointsStoreError && error.setupRequired) devicesMissingUntil = Date.now() + 10 * 60_000
    else console.error('[reviewSpaceLock] device peers', error)
    return []
  }
  const others = rows.filter((row) => row.uid && row.uid !== uid).slice(0, 20)
  if (!others.length) return []
  const spaces = await getAuthorSpaces()
  const viewer: DevicePeer = { uid, createdAt: await accountCreatedAt(uid), space: null }
  const peers = await Promise.all(
    others.map(async (row) => ({ uid: row.uid, createdAt: await accountCreatedAt(row.uid), space: spaces.get(row.uid) ?? null })),
  )
  return [viewer, ...peers]
}

/** Accounts seen on the same phone as `uid` (with uid itself first), [] when none / unknown. */
export function getDevicePeers(uid: string): Promise<DevicePeer[]> {
  return peersCache.get(uid, () => readPeers(uid)).catch(() => [])
}

/**
 * Remember that this account used this device: `a:<install id>` (/api/track) or `p:<push token>` (push device).
 * Fire and forget; once per (device, account) per server per hour.
 */
const seen = new Map<string, number>()
export function recordAccountDevice(uid: string | null | undefined, deviceId: string | null | undefined, platform?: string | null) {
  const id = String(uid || '').trim()
  const device = String(deviceId || '').trim()
  if (!id || !device || device.length > 300 || Date.now() < devicesMissingUntil) return
  const key = `${device}|${id}`
  const last = seen.get(key) ?? 0
  if (Date.now() - last < 60 * 60_000) return
  seen.set(key, Date.now())
  if (seen.size > 50_000) seen.clear()
  void pointsRpc('account_device_seen', { p_device_id: device, p_uid: id, p_platform: platform ?? null }).catch((error) => {
    if (error instanceof PointsStoreError && error.setupRequired) devicesMissingUntil = Date.now() + 10 * 60_000
    else console.error('[reviewSpaceLock] record device', error)
  })
}

// MARK: viewer

/**
 * Outside production only (local / staging tests, like `x-verification-gate`): `x-review-space: vi` acts as a viewer
 * of that community and `x-review-premium: on | off` forces Premium. Never read in production.
 */
async function debugOverrides(): Promise<{ space: ReviewSpace | null; premium: boolean | null }> {
  if (process.env.NODE_ENV === 'production') return { space: null, premium: null }
  try {
    const h = await headers()
    const premium = (h.get('x-review-premium') || '').trim().toLowerCase()
    return {
      space: parseReviewSpace(h.get('x-review-space')),
      premium: premium === 'on' ? true : premium === 'off' ? false : null,
    }
  } catch {
    return { space: null, premium: null }
  }
}

/**
 * Who is looking, for the review lock: their effective community (same-phone rule), Premium, and the author map.
 * Staff preview emails count as Premium (getPremiumState). Never throws: an unknown Premium state is "not Premium".
 */
export async function getReviewSpaceViewer(
  user: { uid?: string | null; email?: string | null } | null | undefined,
): Promise<ReviewSpaceViewer> {
  const uid = user?.uid?.trim() || null
  const [own, premium, authorSpaces] = await Promise.all([
    getViewerCommunitySpace(uid),
    user ? hasPremiumAccess(user).catch(() => false) : Promise.resolve(false),
    getAuthorSpaces(),
  ])
  const ownSpace: ReviewSpace = parseReviewSpace(own) ?? 'ko'
  const debug = await debugOverrides()
  if (debug.space || debug.premium != null) {
    return { uid, space: debug.space ?? ownSpace, premium: debug.premium ?? premium, authorSpaces }
  }
  if (premium || !uid) return { uid, space: ownSpace, premium, authorSpaces }
  const peers = await getDevicePeers(uid)
  return { uid, space: effectiveReviewSpace(ownSpace, uid, peers), premium, authorSpaces }
}

/**
 * Same community for coffee chat (owner 2026-12-15): a mentor only shows to, and takes requests from, members of
 * their own community. `others` → the uids among them in the viewer's community (unknown / not picked → ko, like
 * reviewAuthorSpace).
 */
export async function inViewerCommunity(viewerUid: string, others: string[]): Promise<Set<string>> {
  const spaceOf = (value: unknown): ReviewSpace => parseReviewSpace(value) ?? DEFAULT_REVIEW_SPACE
  // a few uids (one mentor): their profile, exact; a whole list: the uid → space mirror (one read, 5-minute cache)
  const few = others.length <= 3
  const [own, spaces, exact] = await Promise.all([
    getViewerCommunitySpace(viewerUid),
    few ? Promise.resolve(null) : getAuthorSpaces(),
    few ? Promise.all(others.map((uid) => getViewerCommunitySpace(uid))) : Promise.resolve(null),
  ])
  const viewerSpace = spaceOf(own)
  return new Set(
    others.filter((uid, index) => spaceOf(exact ? exact[index] : spaces?.get(uid)) === viewerSpace),
  )
}
