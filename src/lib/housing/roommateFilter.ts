/**
 * 룸메이트 대기 중인 방만 (owner 2026-12-23): rent listings where ERP clients wait for a roommate
 * (`unit.waitingRoommateCount` > 0, the "룸메이트 대기 n명" chip on cards). One rule for the web list, GET /api/housing
 * (`roommates=1`) and the apps (HousingFilters.waitingRoommates on iOS / Android). No path aliases here so
 * `node --test` can load it.
 */
export const ROOMMATES_PARAM = 'roommates'

type WithWaitingRoommates = { unit: { waitingRoommateCount?: number | null } }

export function hasWaitingRoommates(listing: WithWaitingRoommates): boolean {
  const n = Number(listing.unit?.waitingRoommateCount ?? 0)
  return Number.isFinite(n) && n > 0
}

/** `roommates=1` → on; anything else (missing, 0, junk) → off. */
export function readRoommatesParam(params: URLSearchParams): boolean {
  return params.get(ROOMMATES_PARAM) === '1'
}

export function roommatesParam(on: boolean): Record<string, string> {
  return on ? { [ROOMMATES_PARAM]: '1' } : {}
}

/**
 * Chip numbers for the quick row: `total` = listings in the city with waiting roommates (0 → the chip is hidden),
 * `matching` = how many the chip would leave with the other filters as they are.
 */
export function waitingRoommateCounts<T extends WithWaitingRoommates>(
  open: T[],
  matchesOtherFilters: (listing: T) => boolean,
): { total: number; matching: number } {
  let total = 0
  let matching = 0
  for (const listing of open) {
    if (!hasWaitingRoommates(listing)) continue
    total += 1
    if (matchesOtherFilters(listing)) matching += 1
  }
  return { total, matching }
}
