import { isAccountSuspended } from '@lib/community/schoolGate'
import { getSupabaseProfile, type SupabaseProfileRecord } from '@lib/supabase/profile.server'
import { COMMUNITY_SPACES } from '@lib/community/space'
import { getViewerCommunitySpace } from '@lib/community/space.server'
import { isPostingVisibleInSpace } from '@lib/jobs/postingSpace'
import { inPostingAlertGrace, verifiedUidsAmong } from '@lib/verification/memberGate.server'

import { listPremiumUids } from './alertTiers.server'
import { notifyUsers } from './notify.server'
import { claimFirstTime } from './postEngagementNotify.server'

/*
 * Who gets new job posting pushes (and, since owner 2026-12-12, visa / status news pushes — verifiedAlertAudience, which
 * also lets in paid Premium members since 12-13).
 *   postings_digest (Mon–Fri 13:00): owner 2026-11-17 — members who verified a school or whose workplace is approved
 *     (same rule as the app's `identityVerified`, /api/app/me); a pending or rejected workplace alone doesn't count.
 *   company followers ('posting', a followed company has a new posting): every follower.
 * Verification gate (owner 2026-12-11, src/lib/verification/memberGate.server.ts) — when it is on, both go to VERIFIED
 * members only (school, approved workplace, parent linked to a child, licensed agent). Unverified members who got them
 * before (company followers) keep getting them for POSTING_ALERT_GRACE_DAYS after VERIFICATION_GATE_START, with a
 * one-time notice (push + inbox) "학교·직장 인증을 하면 새 채용 공고 알림을 계속 받을 수 있어요"; then they stop.
 * The gate state is read when the push is triggered (in the request) and passed in, because the audience runs later
 * in the background.
 */

export function canReceivePostingAlerts(profile: SupabaseProfileRecord | null): boolean {
  if (!profile || isAccountSuspended(profile)) return false
  return Boolean(profile.schoolEmailVerified) || profile.workplaceStatus === 'approved'
}

/** Profiles of `uids`, 20 at a time; null where the read failed. */
async function readProfiles(uids: string[]): Promise<(SupabaseProfileRecord | null)[]> {
  const out: (SupabaseProfileRecord | null)[] = []
  for (let i = 0; i < uids.length; i += 20) {
    out.push(...(await Promise.all(uids.slice(i, i + 20).map((uid) => getSupabaseProfile(uid).catch(() => null)))))
  }
  return out
}

/** Profiles with one retry for the ones that failed (a Storage hiccup at 13:00 must not silently skip people). */
async function readProfilesWithRetry(userIds: string[]) {
  const profiles = new Map<string, SupabaseProfileRecord>()
  const first = await readProfiles(userIds)
  let missing: string[] = []
  userIds.forEach((uid, k) => {
    const profile = first[k]
    if (profile) profiles.set(uid, profile)
    else missing.push(uid)
  })
  if (missing.length) {
    const retry = await readProfiles(missing)
    const still: string[] = []
    missing.forEach((uid, k) => {
      const profile = retry[k]
      if (profile) profiles.set(uid, profile)
      else still.push(uid)
    })
    missing = still
  }
  return { profiles, missing }
}

/**
 * The users (of `userIds`) who may get the postings digest. A profile that can't be read is tried once more; still
 * unreadable → no push for them, and the log says how many. `gateOn`: verified members (superset of the old rule).
 */
export async function postingAlertUsers(userIds: string[], gateOn = false): Promise<string[]> {
  const { profiles, missing } = await readProfilesWithRetry(userIds)
  // getSupabaseProfile is null for "no profile" too (404), so this counts accounts without a profile as well
  if (missing.length) console.error(`Verified-only push: ${missing.length} of ${userIds.length} profiles unreadable or missing`)
  if (gateOn) {
    const verified = await verifiedUidsAmong([...profiles].map(([uid, profile]) => ({ uid, profile })))
    return userIds.filter((uid) => verified.has(uid))
  }
  return userIds.filter((uid) => canReceivePostingAlerts(profiles.get(uid) ?? null))
}

/**
 * THE audience rule for broadcast alerts (owner 2026-12-12, paid Premium 12-13) — postings digest (+ weekly / plan
 * notice), visa news digest and Visa Bulletin alike:
 *   - members verified by SCHOOL or an APPROVED WORKPLACE (= the app's identityVerified); with the verification gate
 *     on, also the gate's other verified members (parent linked to a child, licensed agent), same as postings; and
 *   - PAID Premium members, verified or not (listPremiumUids paidOnly: an active Stripe / App Store / Play row). Code,
 *     gift and staff Premium and the launch gift don't count: those members verify to get alerts (the apps' and web's
 *     verify-for-alerts prompt).
 * The gate state is captured in the request. Paid Premium is read once per broadcast; if it can't be read, that
 * broadcast goes to verified members only (logged).
 */
export function verifiedAlertAudience(gateOn: boolean) {
  let paid: Promise<Set<string>> | null = null
  return async (userIds: string[]) => {
    paid ??= listPremiumUids({ paidOnly: true }).catch((error) => {
      console.error('[alerts] reading paid Premium members failed — verified members only for this broadcast', error)
      return new Set<string>()
    })
    const [verified, paidUids] = await Promise.all([postingAlertUsers(userIds, gateOn), paid])
    const allowed = new Set(verified)
    return userIds.filter((uid) => allowed.has(uid) || paidUids.has(uid))
  }
}

/**
 * Company followers who get a new posting push. Gate off → everyone (as before). Gate on → verified followers, plus
 * (during the grace period) unverified ones, who get the one-time notice.
 */
export async function postingFollowerAudience(userIds: string[], gateOn: boolean): Promise<string[]> {
  if (!gateOn || userIds.length === 0) return userIds
  const { profiles } = await readProfilesWithRetry(userIds)
  const verified = await verifiedUidsAmong([...profiles].map(([uid, profile]) => ({ uid, profile })))
  const unverified = userIds.filter(
    (uid) => !verified.has(uid) && profiles.has(uid) && !isAccountSuspended(profiles.get(uid) ?? null),
  )
  if (!inPostingAlertGrace()) return userIds.filter((uid) => verified.has(uid))
  await sendPostingAlertGraceNotice(unverified)
  return [...userIds.filter((uid) => verified.has(uid)), ...unverified]
}

/**
 * Followers whose community space sees this posting (lib/jobs/postingSpace.ts). A posting every space sees costs no
 * profile reads; otherwise each follower's space is read (15-second cache, guests and unpicked → ko).
 */
export async function followersWhoSeePosting(userIds: string[], posting: { regions?: string[] | null }): Promise<string[]> {
  if (COMMUNITY_SPACES.every((space) => isPostingVisibleInSpace(posting, space))) return userIds
  const out: string[] = []
  for (let i = 0; i < userIds.length; i += 20) {
    const chunk = userIds.slice(i, i + 20)
    const spaces = await Promise.all(chunk.map((uid) => getViewerCommunitySpace(uid).catch(() => null)))
    chunk.forEach((uid, k) => {
      const space = spaces[k]
      if (space && isPostingVisibleInSpace(posting, space)) out.push(uid)
    })
  }
  return out
}

/** Once per member, ever: "verify to keep getting new job posting alerts" (push + in-app inbox). */
export async function sendPostingAlertGraceNotice(uids: string[]) {
  const fresh: string[] = []
  for (const uid of uids) {
    if (await claimFirstTime(`verification-gate:posting-alert-notice:${uid}`)) fresh.push(uid)
  }
  if (fresh.length === 0) return
  notifyUsers({
    type: 'posting',
    userIds: fresh,
    build: (t) => ({
      title: t('api.push.verificationGate.alertNotice.title'),
      body: t('api.push.verificationGate.alertNotice.body'),
      data: { type: 'verify_identity' },
      threadId: 'verification-gate',
    }),
  })
}
