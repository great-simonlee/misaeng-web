/**
 * Address matching for the in-house agents' building lookup (owner 11-28; buildingLookup.server.ts). Pure, no imports,
 * so node --test can load it (buildingAddress.test.mjs).
 *
 *   "45-15 Vernon Boulevard, Apt 5"  and  "45-15 vernon blvd #5"  → "45-15 VERNON BLVD"
 *   "43-10 Crescent Street | Linc"   (the ERP's "street | property name")  → "43-10 CRESCENT ST"
 *   "225 East 34th St., New York, NY 10016"  → "225 E 34 ST"
 */

const WORDS: Record<string, string> = {
  STREET: 'ST', STR: 'ST', AVENUE: 'AVE', AV: 'AVE', AVE: 'AVE', BOULEVARD: 'BLVD', BLVD: 'BLVD', ROAD: 'RD',
  PLACE: 'PL', DRIVE: 'DR', LANE: 'LN', COURT: 'CT', TERRACE: 'TER', PARKWAY: 'PKWY', HIGHWAY: 'HWY',
  SQUARE: 'SQ', PLAZA: 'PLZ', EXPRESSWAY: 'EXPY', TURNPIKE: 'TPKE',
  EAST: 'E', WEST: 'W', NORTH: 'N', SOUTH: 'S',
}

/** Words that start the unit part ("Apt 5", "Unit 12A", "Fl 3", "PH2" …): everything from there on is dropped. */
const UNIT_START = /\s(APT|APARTMENT|UNIT|SUITE|STE|FL|FLOOR|RM|ROOM|PH|PENTHOUSE)\b.*$/

/** The street line: before "|" (ERP property name) and before the first comma (city, state ZIP). */
export function streetLineOf(address: string | null | undefined) {
  return String(address ?? '').split('|')[0].split(',')[0].trim().replace(/\s+/g, ' ')
}

/** Normalized key for comparing street lines; '' when there is nothing that looks like "number + street". */
export function buildingStreetKey(address: string | null | undefined) {
  const line = ` ${streetLineOf(address).toUpperCase()}`
    // "#12A" and anything after it is the unit.
    .replace(/#.*$/, '')
    .replace(/[.,;:'"()]/g, ' ')
    .replace(/\s+/g, ' ')
  const withoutUnit = line.replace(UNIT_START, '').trim()
  const words = withoutUnit
    .split(' ')
    .filter(Boolean)
    .map((word) => WORDS[word] ?? word.replace(/^(\d+)(ST|ND|RD|TH)$/, '$1'))
  // Must start with a building number ("45-15", "225", "10A").
  if (words.length < 2 || !/^\d/.test(words[0])) return ''
  return words.join(' ')
}

/** 5-digit ZIP of a listing: its zipcode field, else "NY 10016" at the end of an address line. */
export function zipOf(zipcode: string | null | undefined, ...addresses: (string | null | undefined)[]) {
  const direct = String(zipcode ?? '').trim().match(/^(\d{5})(-\d{4})?$/)
  if (direct) return direct[1]
  for (const address of addresses) {
    const match = String(address ?? '').match(/\b[A-Za-z]{2}\s+(\d{5})(?:-\d{4})?\b/)
    if (match) return match[1]
  }
  return null
}
