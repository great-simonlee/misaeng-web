import { headers } from 'next/headers'
import { NextResponse } from 'next/server'

import { agentLicenseStateSafe, licensedOwners } from '@lib/agents/agentLicense.server'
import {
  isAccountSuspended,
  isParentAccount,
  isProfessionalAccount,
  isSchoolVerified,
  isWorkplaceApproved,
} from '@lib/community/schoolGate'
import { enc, familyRest, linksOf } from '@lib/family/store.server'
import type { Translate } from '@lib/i18n/translate'
import { getSupabaseProfile, type SupabaseProfileRecord } from '@lib/supabase/profile.server'

/**
 * Verification gate (owner 2026-12-11). Once VERIFICATION_GATE_START is set and reached, a member who is not
 * VERIFIED may only read / search posts and comments and report; every other community action answers
 * 403 { code: 'VERIFICATION_REQUIRED', verificationRequired: true, pending, error } (routes that old app builds
 * already handle with SCHOOL_VERIFICATION_REQUIRED keep that code, see `legacyCode`).
 *
 * VERIFIED = any of
 *   - school email verified                       (profile.schoolEmailVerified)
 *   - workplace verification APPROVED             (profile.workplaceStatus === 'approved'; pending / rejected do not count)
 *   - parent linked to a child                    (an active parent_links row with parent_uid = uid — 학부모 invite
 *                                                  links and parent → child email links both write it; for a
 *                                                  학부모 account whose links can't be read, profile.invitedByUid)
 *   - licensed real-estate agent                  (misaeng_agent_licenses: approved and not expired)
 *   - the App Store review account / VERIFIED_MEMBER_EMAILS (comma-separated, server env)
 * PENDING (shown as "승인 대기 중" in the app) = workplace verification pending or agent license pending.
 *
 * 직장인 accounts (occupationType 'professional', owner 2026-12-24) are NOT verified but may still ACT: the write gate
 * lets them through (`canAct`), their posts / comments show "직장 미인증" until the workplace is approved. Reading
 * gated reviews and job posting alerts still follow `verified` (unchanged).
 *
 * Gate switch (read on every request, no restart needed for the override):
 *   VERIFICATION_GATE_START=2026-12-20 (YYYY-MM-DD = midnight New York, or an ISO time). Unset / invalid / in the
 *   future → the whole gate is OFF and every route behaves exactly as before.
 *   Outside production only: header `x-verification-gate: on | off` overrides it per request (local / staging tests).
 */

/** The App Store review account must always be able to do everything (memory: appstore-submission-resume). */
const ALWAYS_VERIFIED_EMAILS = ['simon+appreview@misaeng.com']

export const VERIFICATION_REQUIRED_CODE = 'VERIFICATION_REQUIRED'
/** Days unverified members keep getting new job posting alerts after the gate starts (with a one-time notice). */
export const POSTING_ALERT_GRACE_DAYS = 14

/** The configured start of the gate, or null (unset / unparsable). */
export function verificationGateStart(): Date | null {
  const raw = (process.env.VERIFICATION_GATE_START || '').trim()
  if (!raw) return null
  // A plain date starts at midnight in New York (EST; the gate launches in winter, an hour off in summer is fine)
  const ms = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? Date.parse(`${raw}T00:00:00-05:00`) : Date.parse(raw)
  return Number.isFinite(ms) ? new Date(ms) : null
}

/** Non-production per-request override (`x-verification-gate: on|off`); null = no override / not in a request. */
async function debugOverride(): Promise<boolean | null> {
  if (process.env.NODE_ENV === 'production') return null
  try {
    const value = ((await headers()).get('x-verification-gate') || '').trim().toLowerCase()
    if (value === 'on' || value === '1' || value === 'true') return true
    if (value === 'off' || value === '0' || value === 'false') return false
  } catch {
    // outside a request (cron / background job)
  }
  return null
}

/** Is the gate on now? (env start reached, or the non-production header override) */
export async function isVerificationGateOn(now = Date.now()): Promise<boolean> {
  const override = await debugOverride()
  if (override !== null) return override
  const start = verificationGateStart()
  return Boolean(start && now >= start.getTime())
}

function extraVerifiedEmails(): string[] {
  return [...ALWAYS_VERIFIED_EMAILS, ...(process.env.VERIFIED_MEMBER_EMAILS || '').split(',')]
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean)
}

export function isAlwaysVerifiedEmail(email: string | null | undefined): boolean {
  const value = String(email || '').trim().toLowerCase()
  return Boolean(value) && extraVerifiedEmails().includes(value)
}

export type MemberVerification = {
  verified: boolean
  /** may post / comment / act while the gate is on: verified, or a 직장인 account (owner 12-24) */
  canAct: boolean
  /** not verified yet, but a workplace or agent license verification is waiting for approval */
  pending: boolean
  via: 'school' | 'workplace' | 'parent' | 'agent' | 'review' | null
}

/**
 * The checks that need only the profile (no database). `verified: false` here can still become true through a
 * family link or an agent license — use getMemberVerification for the full answer.
 */
export function isVerifiedMember(
  profile: SupabaseProfileRecord | null | undefined,
  extra: { email?: string | null; hasChildLink?: boolean; agentApproved?: boolean } = {},
): boolean {
  if (isSchoolVerified(profile ?? undefined) || isWorkplaceApproved(profile ?? undefined)) return true
  if (isAlwaysVerifiedEmail(extra.email) || isAlwaysVerifiedEmail(profile?.email)) return true
  return Boolean(extra.hasChildLink || extra.agentApproved)
}

async function hasActiveChildLink(uid: string, profile: SupabaseProfileRecord | null): Promise<boolean> {
  try {
    return (await linksOf({ parentUid: uid, activeOnly: true })).length > 0
  } catch {
    // parent_links unreadable (table missing / hiccup): a 학부모 account joined through a student's link
    return isParentAccount(profile ?? undefined) && Boolean(profile?.invitedByUid)
  }
}

/** Full verification state of a member (profile + family link + agent license). Never throws. */
export async function getMemberVerification(
  uid: string,
  options: { email?: string | null; profile?: SupabaseProfileRecord | null } = {},
): Promise<MemberVerification> {
  const profile = options.profile !== undefined ? options.profile : await getSupabaseProfile(uid).catch(() => null)
  if (isSchoolVerified(profile ?? undefined)) return { verified: true, canAct: true, pending: false, via: 'school' }
  if (isWorkplaceApproved(profile ?? undefined)) return { verified: true, canAct: true, pending: false, via: 'workplace' }
  if (isAlwaysVerifiedEmail(options.email) || isAlwaysVerifiedEmail(profile?.email)) {
    return { verified: true, canAct: true, pending: false, via: 'review' }
  }
  // agentLicenseStateSafe: approved and not expired = 'approved'; a missing table reads as 'none'
  const [childLink, license] = await Promise.all([hasActiveChildLink(uid, profile), agentLicenseStateSafe(uid)])
  if (childLink) return { verified: true, canAct: true, pending: false, via: 'parent' }
  if (license.status === 'approved') return { verified: true, canAct: true, pending: false, via: 'agent' }
  const pending = profile?.workplaceStatus === 'pending' || license.status === 'pending'
  return { verified: false, canAct: isProfessionalAccount(profile ?? undefined), pending, via: null }
}

/** For /api/app/me: whether the gate is on and the member's state, so the app never copies these rules. */
export async function verificationGateState(
  uid: string,
  options: { email?: string | null; profile?: SupabaseProfileRecord | null } = {},
) {
  const [gate, state] = await Promise.all([isVerificationGateOn(), getMemberVerification(uid, options)])
  return {
    verificationGate: gate,
    verified: state.verified,
    /** the app's gate lets the member act (verified, or a 직장인 account — owner 12-24) */
    canAct: state.canAct,
    verificationPending: !state.verified && state.pending,
    verifiedVia: state.via,
  }
}

export function verificationRequiredBody(t: Translate, input: { pending?: boolean; legacyCode?: string } = {}) {
  return {
    error: t(input.pending ? 'common.verificationPending' : 'common.verificationRequired'),
    code: input.legacyCode || VERIFICATION_REQUIRED_CODE,
    verificationRequired: true,
    pending: Boolean(input.pending),
  }
}

/**
 * The one server gate. → null when the action may go ahead (gate off, a verified member, or a 직장인 account —
 * owner 12-24), else the 403 response.
 * `legacyCode`: the code older app builds already open their verification sheet for on that route
 * (SCHOOL_VERIFICATION_REQUIRED on post / comment writes). Suspended accounts are left to the routes' own checks.
 */
export async function requireVerifiedMember(
  user: { uid: string; email?: string | null } | null | undefined,
  t: Translate,
  options: { legacyCode?: string; profile?: SupabaseProfileRecord | null } = {},
): Promise<NextResponse | null> {
  if (!(await isVerificationGateOn())) return null
  if (!user?.uid) return null // the route answers 401 itself
  const state = await getMemberVerification(user.uid, { email: user.email, profile: options.profile })
  if (state.canAct) return null
  return NextResponse.json(verificationRequiredBody(t, { pending: state.pending, legacyCode: options.legacyCode }), {
    status: 403,
    headers: { 'Cache-Control': 'no-store' },
  })
}

/**
 * App request = the native apps (iOS / Android): they always send `x-locale` and, when signed in, a Bearer token.
 * The website uses cookies and never sends either, so web pages / SEO rendering are not affected by the review gate.
 */
export function isAppRequest(request: Request): boolean {
  if (/^Bearer\s+\S+/i.test(request.headers.get('authorization') || '')) return true
  return Boolean(request.headers.get('x-locale'))
}

/**
 * Review read gate (면접·취업 후기 + CPT/OPT/visa status boards): true when this request must get locked bodies.
 * The author always reads their own posts (reviewAccess.ts).
 *
 * Owner 2026-12-15 (review data protection): signed out → always locked, app or web, gate on or off (review bodies
 * were readable by anyone calling the API without a session — the web page's MemberGate only hid them in the browser).
 * Signed in: locked only while the verification gate is on and the member is not verified — now on the web too
 * (before 12-15 web requests were never locked).
 */
export async function reviewBodiesLockedFor(
  request: Request,
  user: { uid: string; email?: string | null } | null | undefined,
): Promise<boolean> {
  void request
  if (!user?.uid) return true
  if (!(await isVerificationGateOn())) return false
  return !(await getMemberVerification(user.uid, { email: user.email })).verified
}

/**
 * Many members at once (push audiences): the uids among `members` that are verified. Profile checks first, then one
 * parent_links query and one license query per 100 / 200 of the rest. Suspended members are never returned.
 */
export async function verifiedUidsAmong(
  members: { uid: string; profile: SupabaseProfileRecord | null }[],
): Promise<Set<string>> {
  const out = new Set<string>()
  const rest: { uid: string; profile: SupabaseProfileRecord | null }[] = []
  for (const member of members) {
    if (!member.profile || isAccountSuspended(member.profile)) continue
    if (isVerifiedMember(member.profile)) out.add(member.uid)
    else rest.push(member)
  }
  for (let i = 0; i < rest.length; i += 100) {
    const batch = rest.slice(i, i + 100)
    const ids = batch.map((m) => m.uid)
    const [links, licensed] = await Promise.all([
      familyRest<{ parent_uid: string }[]>(
        `parent_links?status=eq.active&select=parent_uid&parent_uid=in.(${ids.map((id) => `"${enc(id)}"`).join(',')})`,
      ).catch(() => null),
      licensedOwners(ids).catch(() => new Map<string, unknown>()),
    ])
    const linked = new Set((links ?? []).map((row) => row.parent_uid))
    for (const member of batch) {
      const parentFallback = links === null && isParentAccount(member.profile ?? undefined) && Boolean(member.profile?.invitedByUid)
      if (linked.has(member.uid) || licensed.has(member.uid) || parentFallback) out.add(member.uid)
    }
  }
  return out
}

/** True while unverified members still get new job posting alerts (the first POSTING_ALERT_GRACE_DAYS of the gate). */
export function inPostingAlertGrace(now = Date.now()): boolean {
  const start = verificationGateStart()
  // gate on only through the non-production header: treat it as day one (so the notice can be tested)
  if (!start) return true
  return now < start.getTime() + POSTING_ALERT_GRACE_DAYS * 86_400_000
}
