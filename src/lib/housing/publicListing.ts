import type { HousingListing } from '@/types/nyc'

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

export function getHousingMapCoordinates(listing: HousingListing): {
  latitude: number
  longitude: number
} | null {
  const { latitude, longitude } = listing.property
  if (!isFiniteNumber(latitude) || !isFiniteNumber(longitude)) return null
  if (latitude === 0 && longitude === 0) return null
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null
  return { latitude, longitude }
}

/**
 * Public JSON: keep displayed address only — no exact address or coordinates. The ERP-only source of same-layout photos
 * (sharedMediaFrom: which unit they came from, owner 12-09) is dropped too.
 */
export function toPublicHousingListing(listing: HousingListing): HousingListing {
  const rest = { ...listing } as HousingListing & { sharedMediaFrom?: unknown }
  delete rest.sharedMediaFrom
  return {
    ...rest,
    property: {
      ...rest.property,
      address: '',
      latitude: null,
      longitude: null,
    },
    unit: {
      ...rest.unit,
      unitNumber: null,
    },
  }
}
