/**
 * Waiting roommates on a rent listing (owner 2026-12-23).
 *
 * ERP clients in "Waiting for Roommate" whose staff-entered profile is marked "Show on Misaeng" appear on the listing of
 * every unit they wait on. The public listing JSON carries only `unit.waitingRoommateCount`; the profiles live in the
 * PRIVATE Supabase bucket `housing-private` (`waiting-roommates/{listingId}.json`, written by the ERP) and reach members
 * only through GET /api/housing/{id}/waiting-roommates — signed-in members only, intro in the member's language.
 * Never in it: name, photo, contact, notes; `id` is an opaque hash of the ERP client id.
 *
 * Pure (no server imports) so `waitingRoommates.test.mjs` can run it under plain `node --test`.
 */

export type WaitingRoommateType = 'student' | 'professional'
export type WaitingRoommateGender = 'female' | 'male'

/** One roommate as stored by the ERP (private object) */
export interface StoredWaitingRoommate {
  id: string
  type: WaitingRoommateType | null
  school: string | null
  field: string | null
  gender: WaitingRoommateGender | null
  /** ISO 3166-1 alpha-2 (upper case) */
  country: string | null
  intro: string
  introTranslations: Record<string, string>
  roomType: string | null
  since: string | null
  /** "INFP" — optional (owner 2026-12-23); anything but the 16 types → null */
  mbti: string | null
}

export interface StoredWaitingRoommates {
  listingId: string
  updatedAt: string | null
  roommates: StoredWaitingRoommate[]
}

/** What a signed-in member gets (intro already in their language) */
export interface WaitingRoommate {
  id: string
  type: WaitingRoommateType | null
  school: string | null
  /** Professional field as stored ("Tech", "Finance" …); clients localize the known ones */
  field: string | null
  gender: WaitingRoommateGender | null
  country: string | null
  intro: string
  /** The intro shown is a translation (not what the client wrote) */
  translated: boolean
  roomType: string | null
  since: string | null
  /** "INFP" — optional (owner 2026-12-23); anything but the 16 types → null */
  mbti: string | null
}

/** Listing ids are storage object names: letters, digits, `-`, `_` only (no `/`, `..`, `%`). */
export function isSafeListingId(id: string): boolean {
  return /^[A-Za-z0-9_-]{1,120}$/.test(id)
}

/** Agent listings (`agent-…`) never have waiting roommates (they are not ERP units). */
export function listingCanHaveWaitingRoommates(id: string): boolean {
  return isSafeListingId(id) && !id.startsWith('agent-')
}

const text = (value: unknown, max = 400) => (typeof value === 'string' ? value.trim().slice(0, max) : '')
const orNull = (value: string) => value || null

function parseType(value: unknown): WaitingRoommateType | null {
  const raw = text(value).toLowerCase()
  if (raw === 'student') return 'student'
  if (raw === 'professional' || raw === 'worker') return 'professional'
  return null
}

function parseGender(value: unknown): WaitingRoommateGender | null {
  const raw = text(value).toLowerCase()
  if (raw === 'female' || raw === 'f') return 'female'
  if (raw === 'male' || raw === 'm') return 'male'
  return null
}

function parseCountry(value: unknown): string | null {
  const raw = text(value).toUpperCase()
  return /^[A-Z]{2}$/.test(raw) ? raw : null
}

function parseMbti(value: unknown): string | null {
  const raw = text(value, 8).toUpperCase()
  return /^[EI][NS][TF][JP]$/.test(raw) ? raw : null
}

function parseTranslations(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const out: Record<string, string> = {}
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    const body = text(entry, 2000)
    if (body && /^[A-Za-z]{2}(-[A-Za-z]{2,4})?$/.test(key)) out[key] = body
  }
  return out
}

/** The ERP's private object → clean data (anything unexpected dropped). null = not an object at all. */
export function parseStoredWaitingRoommates(raw: unknown, listingId: string): StoredWaitingRoommates | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const doc = raw as Record<string, unknown>
  const list = Array.isArray(doc.roommates) ? doc.roommates : []
  const roommates: StoredWaitingRoommate[] = []
  const seen = new Set<string>()
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const entry = item as Record<string, unknown>
    const id = text(entry.id, 80)
    if (!id || seen.has(id)) continue
    seen.add(id)
    roommates.push({
      id,
      type: parseType(entry.type),
      school: orNull(text(entry.school, 160)),
      field: orNull(text(entry.field, 80)),
      gender: parseGender(entry.gender),
      country: parseCountry(entry.country),
      intro: text(entry.intro, 2000),
      introTranslations: parseTranslations(entry.introTranslations),
      roomType: orNull(text(entry.roomType, 60)),
      since: orNull(text(entry.since, 40)),
      mbti: parseMbti(entry.mbti),
    })
  }
  return { listingId: text(doc.listingId, 120) || listingId, updatedAt: orNull(text(doc.updatedAt, 40)), roommates }
}

/**
 * The intro in the member's language: that translation → English → what the client wrote.
 * `zh-Hans` / `zh-Hant` also match a stored `zh-CN` / `zh-TW` key.
 */
export function pickIntro(roommate: Pick<StoredWaitingRoommate, 'intro' | 'introTranslations'>, locale: string): { intro: string; translated: boolean } {
  const translations = roommate.introTranslations ?? {}
  const aliases: Record<string, string[]> = { 'zh-Hans': ['zh-Hans', 'zh-CN', 'zh'], 'zh-Hant': ['zh-Hant', 'zh-TW'] }
  for (const key of [...(aliases[locale] ?? [locale]), 'en']) {
    const hit = translations[key]?.trim()
    if (hit && hit !== roommate.intro.trim()) return { intro: hit, translated: true }
    if (hit) return { intro: hit, translated: false }
  }
  return { intro: roommate.intro, translated: false }
}

export function localizeWaitingRoommates(doc: StoredWaitingRoommates | null, locale: string): WaitingRoommate[] {
  return (doc?.roommates ?? []).map(({ introTranslations, intro, ...rest }) => ({
    ...rest,
    ...pickIntro({ intro, introTranslations }, locale),
  }))
}

/**
 * GET /api/housing/{id}/waiting-roommates, minus the HTTP plumbing.
 * Logged out → 401 (the listing's public count is all they get); bad id → 400; otherwise 200 with the roommates
 * (an empty list when the listing has none). `load` throws on a storage failure → 500 at the route.
 */
export async function waitingRoommatesResult(input: {
  uid: string | null | undefined
  listingId: string
  locale: string
  load: (listingId: string) => Promise<StoredWaitingRoommates | null>
}): Promise<{ status: 200; body: { listingId: string; count: number; roommates: WaitingRoommate[] } } | { status: 400 | 401; body: { code: string } }> {
  if (!input.uid) return { status: 401, body: { code: 'LOGIN_REQUIRED' } }
  if (!isSafeListingId(input.listingId)) return { status: 400, body: { code: 'INVALID_LISTING' } }
  const doc = listingCanHaveWaitingRoommates(input.listingId) ? await input.load(input.listingId) : null
  const roommates = localizeWaitingRoommates(doc, input.locale)
  return { status: 200, body: { listingId: input.listingId, count: roommates.length, roommates } }
}
