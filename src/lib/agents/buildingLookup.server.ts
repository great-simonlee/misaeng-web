import { listAllStoredHousingListings } from '@lib/supabase/housing.server'
import type { HousingListing } from '@/types/nyc'

import { buildingStreetKey, streetLineOf, zipOf } from './buildingAddress'
import { LISTING_VOCAB } from './listingLocation.server'
import { cleanBuilding, type ListingBuilding } from './listings.server'

/**
 * Building lookup for in-house agents' composer (owner 11-28): the street line + ZIP the agent typed → the building
 * info (amenities, utilities, appliances, walls, amenity fee, income rules) of Misaeng's own ERP listing at that
 * address, so they don't type it again. Source: every staff listing JSON still in Storage, open or closed (cached 30 s
 * by housing.server.ts). The newest matching listing (updatedAt) wins. The result is exactly the composer's `building`
 * (cleanBuilding: values from listingOptions.json only), so the app can post it back unchanged.
 */

export type BuildingLookup = { building: ListingBuilding | null; matchedAddress: string | null }

export const NO_BUILDING: BuildingLookup = { building: null, matchedAddress: null }

/** Case-insensitive match onto the composer's words ("fitness center" → "Fitness Center"); unknown words dropped. */
function vocab(values: unknown, allowed: Set<string>) {
  const byLower = new Map([...allowed].map((word) => [word.toLowerCase(), word]))
  return Array.isArray(values)
    ? values.map((value) => byLower.get(String(value ?? '').trim().toLowerCase())).filter((word): word is string => Boolean(word))
    : []
}

/** "40", "40x", 40 → "40" (1 decimal at most); anything else undefined. */
function multipleText(value: unknown) {
  const match = String(value ?? '').match(/\d+(\.\d+)?/)
  if (!match) return undefined
  const n = Math.round(Number(match[0]) * 10) / 10
  return Number.isFinite(n) && n <= 200 ? String(n) : undefined
}

/** A staff listing's building info in the composer's shape (null when it has none). Never throws. */
export function buildingFromStaffListing(listing: HousingListing): ListingBuilding | null {
  const property = listing.property
  const fee = property.amenityFee
  const amount = fee?.amount != null && Number.isFinite(fee.amount) && fee.amount >= 0 ? Math.round(fee.amount) : null
  const income = property.incomeRequirements
  const personalIncome = multipleText(income?.personalIncome)
  const raw = {
    amenities: vocab(property.amenities, LISTING_VOCAB.amenities),
    includedUtility: vocab(property.includedUtility, LISTING_VOCAB.utilities),
    appliances: vocab(property.appliances, LISTING_VOCAB.appliances),
    partWall: vocab(property.partWall, LISTING_VOCAB.partWalls),
    amenityFee: fee && amount != null && amount <= 10_000 ? { ...fee, amount } : null,
    incomeRequirements: income
      ? {
          personalIncome: personalIncome && Number(personalIncome) >= 1 ? personalIncome : undefined,
          personalGuarantor: multipleText(income.personalGuarantor),
          ...(income.guarantorCompany === false ? { guarantorCompany: false } : {}),
        }
      : null,
  }
  try {
    return cleanBuilding(raw)
  } catch {
    // An odd income value: keep the rest.
    try {
      return cleanBuilding({ ...raw, incomeRequirements: null })
    } catch {
      return null
    }
  }
}

/** The newest staff listing at this street line + ZIP (unit parts ignored), as the composer's building. */
export async function lookupBuilding(street: string, zip: string): Promise<BuildingLookup> {
  const key = buildingStreetKey(street)
  if (!key || !/^\d{5}$/.test(zip)) return NO_BUILDING
  const matches = (await listAllStoredHousingListings())
    .filter(
      (listing) =>
        zipOf(listing.property.zipcode, listing.property.address, listing.property.displayedAddress) === zip &&
        buildingStreetKey(listing.property.address) === key,
    )
    .sort((a, b) => b.updatedAt - a.updatedAt)
  if (!matches.length) return NO_BUILDING
  // Newest first; a newer listing without any building info falls through to the next one that has it.
  for (const listing of matches) {
    const building = buildingFromStaffListing(listing)
    if (building) return { building, matchedAddress: streetLineOf(listing.property.address) }
  }
  return { building: null, matchedAddress: streetLineOf(matches[0].property.address) }
}
