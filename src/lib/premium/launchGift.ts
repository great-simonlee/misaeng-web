/**
 * Launch gift dates and rules (owner 2026-11-23, 12-07, 12-15, 12-26, 12-27). No server imports: the hub banner reads
 * the end date too. Who gets the gift is decided in access.server.ts.
 */
export const LAUNCH_FREE_SINCE = '2026-11-23T05:00:00.000Z'
/** Every member: free until the end of 2026-12-31 New York time. */
export const LAUNCH_FREE_UNTIL = '2027-01-01T04:59:59.000Z'
/** Verify a school, or send the workplace request, by the end of 2027-01-31 New York time (owner 2026-12-27; was 12-31). */
export const LAUNCH_VERIFY_BY = '2027-02-01T04:59:59.000Z'
/** Members verified in time: free until the end of 2027-03-31 New York time (EDT by then). */
export const LAUNCH_VERIFIED_UNTIL = '2027-04-01T03:59:59.000Z'

/** The "verify by Jan 31, free until Mar 31" offer is still running. */
export function launchOfferOpen(now = Date.now()): boolean {
  return now <= Date.parse(LAUNCH_VERIFY_BY)
}

type WorkplaceDecision = {
  uid?: string | null
  workplaceStatus?: string | null
  workplaceRequestId?: string | null
  workplaceReviewedAt?: number | null
}

/**
 * When the member sent the workplace request: request ids are `${uid}-${ms}` (api/verifications/workplace and
 * api/agent-auth/work-email) and stay on the profile after the ERP decides. Null for ids made by the ERP (UUID).
 */
export function workplaceSubmittedAt(profile: WorkplaceDecision): number | null {
  const id = profile.workplaceRequestId
  if (!id || !profile.uid || !id.startsWith(`${profile.uid}-`)) return null
  const stamp = id.slice(profile.uid.length + 1)
  return /^\d{13}$/.test(stamp) ? Number(stamp) : null
}

/**
 * An approved workplace whose request was sent by LAUNCH_VERIFY_BY, even when the review came later (owner 2026-12-26).
 * Without a send time the approval time counts (unknown on old profiles: counted while approved).
 */
export function approvedWorkplaceByLaunchEnd(profile: WorkplaceDecision): boolean {
  if (profile.workplaceStatus !== 'approved') return false
  const end = Date.parse(LAUNCH_VERIFY_BY)
  const submitted = workplaceSubmittedAt(profile)
  if (submitted !== null && submitted <= end) return true
  const reviewed = Number(profile.workplaceReviewedAt) || 0
  return !reviewed || reviewed <= end
}
