/**
 * Listing price rules (pure, no imports, so node --test can load it: listingPrices.test.mjs). The config itself is read
 * and saved in listingPlans.server.ts.
 *
 * "Exposure days + Boost" (owner 11-28): a listing is shown for 7 / 14 / 28 days (regular price) and may add Boost
 * (boostPrice, `premium.days` days at the top of Housing). A new Premium listing = regular[days] + boostPrice
 * (7+Boost 270, 14+Boost 300, 28+Boost 350); Boost on a listing that is already up = boostPrice. Apps ≤ 1.0.10 (11) send
 * Premium without days → days = premium.totalDays (28), the same 350 as before. Bundle mode (not used now) keeps its
 * one bundlePrice for totalDays.
 */

export type ListingPrices = {
  /** Regular listing: days → credits. */
  regular: Record<string, number>
  premium: {
    mode: 'bundle' | 'boost'
    /** bundle: one price for `days` of Premium + shown `totalDays` in all. */
    bundlePrice: number
    /** boost: credits per `days` of Premium on top of the regular price for the listing's days. */
    boostPrice: number
    days: number
    /** Days shown when Premium is bought without days (old apps) and in bundle mode. */
    totalDays: number
    /** bundle: price of one extension (+`days`); boost: the extension costs boostPrice. */
    extendPrice: number
    maxExtensions: number
  }
  slots: number
}

// v3 (owner 11-27, ~1.6× v2, rounded to tens): 7일 30 · 14일 60 · 28일 110 · Boost 240 · 연장 240.
// The live value is misaeng_settings.listing_prices (supabase/agent_listing_prices_v3.sql); this is only the fallback.
export const DEFAULT_LISTING_PRICES: ListingPrices = {
  regular: { '7': 30, '14': 60, '28': 110 },
  premium: { mode: 'boost', bundlePrice: 350, boostPrice: 240, days: 7, totalDays: 28, extendPrice: 240, maxExtensions: 1 },
  slots: 3,
}

/** A discount applied to one price (identity when there is none). */
export type Off = (credits: number) => number
const none: Off = (n) => n

/**
 * The days a new Premium listing is shown: the chosen regular days (must be one of the regular keys), or totalDays when
 * none were sent (old apps). Bundle mode always shows totalDays. Null → not a valid choice.
 */
export function premiumDaysFor(p: ListingPrices, days?: number | null): number | null {
  if (days === undefined || days === null) return p.premium.totalDays
  if (!Number.isInteger(days) || p.regular[String(days)] === undefined) return null
  return p.premium.mode === 'boost' ? days : p.premium.totalDays
}

/**
 * A new Premium listing (or a repost of one that is not up): what it costs after the discount.
 *   regularPart  the listing's days (charged now even when the Boost has to wait for a spot)
 *   boostPart    the Boost (held while a reservation waits)
 *   shownDays    days the listing is shown from now (never shorter than the Boost)
 * Each part is discounted on its own so the app's regular[days] + boostPrice is exactly what is charged.
 */
export function newPremiumCharge(p: ListingPrices, days?: number | null, off: Off = none) {
  const chosen = premiumDaysFor(p, days)
  if (chosen === null) return null
  if (p.premium.mode !== 'boost') {
    return { days: chosen, regularPart: 0, boostPart: off(p.premium.bundlePrice), total: off(p.premium.bundlePrice), shownDays: chosen }
  }
  const regularPart = off(p.regular[String(chosen)] ?? 0)
  const boostPart = off(p.premium.boostPrice)
  return { days: chosen, regularPart, boostPart, total: regularPart + boostPart, shownDays: Math.max(chosen, p.premium.days) }
}

/** New Premium without days (old apps' "Premium" price): regular[totalDays] + Boost (bundle: bundlePrice). */
export function premiumPrice(p: ListingPrices, off: Off = none) {
  return newPremiumCharge(p, null, off)?.total ?? 0
}

/** Boost on a listing that is already up: the Boost part only (boost mode); bundle mode → the full Premium price. */
export function upgradePrice(p: ListingPrices, off: Off = none) {
  return off(p.premium.mode === 'boost' ? p.premium.boostPrice : p.premium.bundlePrice)
}

export function extendPrice(p: ListingPrices, off: Off = none) {
  return off(p.premium.mode === 'boost' ? p.premium.boostPrice : p.premium.extendPrice)
}

export type PlanChoice = { plan: 'regular'; days: number } | { plan: 'premium'; days?: number; reserve?: boolean }

/**
 * The app's listingPlan: { plan: 'regular', days } or { plan: 'premium', days?, reserve? }. Premium without days is an
 * old app (→ totalDays); days that aren't a whole number come back NaN so the purchase rejects them (INVALID_PLAN).
 */
export function parsePlan(input: unknown): PlanChoice | null {
  const value = (input ?? {}) as { plan?: unknown; days?: unknown; reserve?: unknown }
  if (value.plan === 'regular' && Number.isInteger(Number(value.days))) return { plan: 'regular', days: Number(value.days) }
  if (value.plan === 'premium') {
    const choice: PlanChoice = { plan: 'premium', reserve: value.reserve === true }
    if (value.days !== undefined && value.days !== null) choice.days = Number.isInteger(Number(value.days)) ? Number(value.days) : NaN
    return choice
  }
  return null
}
