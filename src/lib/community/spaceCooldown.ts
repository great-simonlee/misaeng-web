/*
 * Community change cooldown (owner 2026-12-15): a member changes their community space at most once every 30 days.
 * The first 7 days after signup allow one free change (to fix a wrong pick) whatever the clock says.
 *
 * Profile fields (Storage JSON, written by PATCH /api/agent-auth/profile only):
 *   communitySpaceChangedAt     ms of the first pick or the last change (missing on members who picked before this
 *                               rule: their next change is allowed, then the clock starts)
 *   communitySpaceFreeChangeAt  ms the 7-day free change was used
 * Picking for the first time (no community yet) and re-sending the same community are always allowed.
 *
 * Pure module so node:test runs it: spaceCooldown.test.mjs.
 */

export const SPACE_CHANGE_COOLDOWN_DAYS = 30
export const SPACE_FREE_CHANGE_DAYS = 7
const DAY = 86_400_000

/** 409 code of PATCH /api/agent-auth/profile when the community was changed less than 30 days ago */
export const COMMUNITY_SPACE_COOLDOWN_CODE = 'COMMUNITY_SPACE_COOLDOWN'

/** The Super Admin (simon@misaeng.com) has no community change cooldown (owner 12-15). */
export function isSpaceCooldownExempt(email: string | null | undefined): boolean {
  return String(email ?? '').trim().toLowerCase() === 'simon@misaeng.com'
}

export type SpaceCooldownProfile = {
  communitySpace?: string | null
  communitySpaceChangedAt?: number | null
  communitySpaceFreeChangeAt?: number | null
  createdAt?: number | null
  /** the Super Admin changes community freely (owner 12-15) */
  exempt?: boolean
}

export type SpaceChangeState = {
  /** a change to another community is allowed now */
  canChange: boolean
  /** the allowed change now is the one free change of the first 7 days */
  freeChange: boolean
  /** when the next change is allowed (ms), null when allowed now */
  nextChangeAt: number | null
}

const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null)

export function spaceChangeState(profile: SpaceCooldownProfile | null | undefined, now = Date.now()): SpaceChangeState {
  // No community yet: the first pick is not a change
  if (!profile?.communitySpace) return { canChange: true, freeChange: false, nextChangeAt: null }
  if (profile.exempt) return { canChange: true, freeChange: false, nextChangeAt: null }
  const createdAt = num(profile.createdAt)
  const freeUsed = num(profile.communitySpaceFreeChangeAt) != null
  if (createdAt != null && !freeUsed && now < createdAt + SPACE_FREE_CHANGE_DAYS * DAY) {
    return { canChange: true, freeChange: true, nextChangeAt: null }
  }
  const last = num(profile.communitySpaceChangedAt)
  if (last == null) return { canChange: true, freeChange: false, nextChangeAt: null }
  const next = last + SPACE_CHANGE_COOLDOWN_DAYS * DAY
  return now >= next ? { canChange: true, freeChange: false, nextChangeAt: null } : { canChange: false, freeChange: false, nextChangeAt: next }
}

/**
 * The profile patch for a requested community, or a refusal. `current` = the stored profile.
 * - first pick / same community → stamps changedAt only on a first pick
 * - change allowed → new community + changedAt (+ freeChangeAt when it was the free one)
 */
export function planSpaceChange(
  current: SpaceCooldownProfile | null | undefined,
  picked: string,
  now = Date.now(),
):
  | { ok: true; patch: { communitySpace: string; communitySpaceChangedAt?: number; communitySpaceFreeChangeAt?: number } }
  | { ok: false; nextChangeAt: number } {
  const from = current?.communitySpace || null
  if (from === picked) return { ok: true, patch: { communitySpace: picked } }
  if (!from) return { ok: true, patch: { communitySpace: picked, communitySpaceChangedAt: now } }
  const state = spaceChangeState(current, now)
  if (!state.canChange) return { ok: false, nextChangeAt: state.nextChangeAt ?? now }
  return {
    ok: true,
    patch: {
      communitySpace: picked,
      communitySpaceChangedAt: now,
      ...(state.freeChange ? { communitySpaceFreeChangeAt: now } : {}),
    },
  }
}

/** The fields the apps read (GET /api/app/me, profile responses): next allowed change as ISO, or null = allowed now. */
export function spaceChangeFields(profile: SpaceCooldownProfile | null | undefined, now = Date.now()) {
  const state = spaceChangeState(profile, now)
  return {
    communitySpaceNextChangeAt: state.nextChangeAt ? new Date(state.nextChangeAt).toISOString() : null,
    communitySpaceFreeChange: state.freeChange,
    communitySpaceCooldownDays: SPACE_CHANGE_COOLDOWN_DAYS,
  }
}
