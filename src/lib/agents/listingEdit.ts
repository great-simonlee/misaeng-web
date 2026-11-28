/**
 * Listing edit rules (pure, no imports, so node --test can load it: listingEdit.test.mjs). The database side is
 * editListing in listings.server.ts.
 *
 * Owner 11-28: a Licensed Agent edits everything on a listing except where it is (street address, unit number, ZIP,
 * area, neighborhood, city), so a paid listing can never be reused for another home. No credits; plan / days / Boost
 * stay with the renew and plan endpoints. The edit body is the create body (same keys and units) minus listingPlan.
 */

/** Read-only on edit: sent with the same value → ignored; with another value → 400 LOCATION_LOCKED. */
export const LOCKED_FIELDS = ['city', 'zip', 'area', 'neighborhood', 'streetAddress', 'unitNumber'] as const
export type LockedField = (typeof LOCKED_FIELDS)[number]

/** Statuses an owner can edit (live includes paid-but-waiting and expired-but-not-yet-swept rows). */
export function isEditableStatus(status: string | null | undefined) {
  return status === 'live' || status === 'expired'
}

/** Today in New York, yyyy-mm-dd. */
export function newYorkToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(now)
}

/** A real yyyy-mm-dd date. */
export function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T12:00:00Z`))
}

/**
 * Move-in on edit: unchanged (same yyyy-mm-dd as saved) → kept even when it is now in the past; changed → a real date
 * that is today or later (New York day), like create.
 */
export function moveInAllowed(value: string, saved: string | null | undefined, today: string) {
  if (!isIsoDate(value)) return false
  if (saved && value === String(saved).slice(0, 10)) return true
  return value >= today
}

/** A whole unit with 0 bedrooms is stored (and posted by the apps) as a studio. */
export function storedKind(kind: string, beds: number | null | undefined) {
  return kind === 'apartment' && beds === 0 ? 'studio' : kind
}

const STREET_WORDS: Record<string, string> = {
  STREET: 'ST', AVENUE: 'AVE', AV: 'AVE', ROAD: 'RD', BOULEVARD: 'BLVD', PLACE: 'PL', DRIVE: 'DR', LANE: 'LN',
  COURT: 'CT', TERRACE: 'TER', PARKWAY: 'PKWY', EAST: 'E', WEST: 'W', NORTH: 'N', SOUTH: 'S',
}

/** "43-10 Crescent Street" and "43-10 crescent st." → "43-10 CRESCENT ST" (duplicate check, locked-location check). */
export function streetKey(street: string) {
  return street
    .toUpperCase()
    .replace(/[.,]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => STREET_WORDS[word] ?? word.replace(/^(\d+)(ST|ND|RD|TH)$/, '$1'))
    .join(' ')
}

/** "apt 12a" → "12A" (letters, digits and "-"); "" when nothing is left. */
export function unitKey(value: unknown) {
  return String(value ?? '')
    .toUpperCase()
    .replace(/^\s*(APT\.?|APARTMENT|UNIT|SUITE|STE\.?|#)\s*/, '')
    .replace(/[^A-Z0-9-]/g, '')
}

const textKey = (value: unknown) => String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase()

/**
 * Location fields the edit body tries to change. A field that is missing, null or "" is not a change (apps may send
 * the whole create body back); anything else is compared after the same normalising create applies.
 */
export function lockedLocationChanges(
  sent: Partial<Record<LockedField, unknown>>,
  saved: Partial<Record<LockedField, string | null>>,
): LockedField[] {
  const out: LockedField[] = []
  for (const field of LOCKED_FIELDS) {
    const value = sent[field]
    if (value == null || (typeof value === 'string' && !value.trim())) continue
    const before = saved[field] ?? null
    const same =
      field === 'streetAddress'
        ? before != null && streetKey(String(value).trim()) === streetKey(before)
        : field === 'unitNumber'
          ? unitKey(value) === unitKey(before)
          : textKey(value) === textKey(before)
    if (!same) out.push(field)
  }
  return out
}

export type EditFile = { path: string; role: string }
export type FilePlan =
  | { ok: false; code: 'INVALID' | 'PHOTO_COUNT'; message: string }
  | {
      ok: true
      /** Every file the listing keeps, with its position (photo + its thumb share one; floor plan null). */
      claim: { path: string; position: number | null }[]
      /** Paths not on the listing yet: must be the owner's own unposted uploads. */
      fresh: string[]
      /** Files on the listing now that the edit drops (deleted after the update). */
      removed: string[]
    }

/**
 * Photos + floor plan of an edit against the files on the listing now. Kept files must keep their role (a photo stays
 * a photo, a thumb a thumb, the floor plan a floor plan); new ones are fresh uploads checked by the caller.
 */
export function planEditFiles(
  input: { photos?: unknown; floorPlan?: unknown },
  attached: EditFile[],
  rules: { photosMin: number; photosMax: number },
): FilePlan {
  const photos = Array.isArray(input.photos) ? input.photos : []
  if (photos.length < rules.photosMin || photos.length > rules.photosMax) {
    return { ok: false, code: 'PHOTO_COUNT', message: `Add ${rules.photosMin}–${rules.photosMax} photos.` }
  }
  const pairs: { path: string; thumb: string }[] = []
  for (const item of photos) {
    const photo = (item ?? {}) as { path?: unknown; thumb?: unknown }
    if (typeof photo.path !== 'string' || !photo.path || typeof photo.thumb !== 'string' || !photo.thumb) {
      return { ok: false, code: 'INVALID', message: 'Each photo needs its path and thumb.' }
    }
    pairs.push({ path: photo.path, thumb: photo.thumb })
  }
  if (input.floorPlan != null && (typeof input.floorPlan !== 'string' || !input.floorPlan)) {
    return { ok: false, code: 'INVALID', message: 'Floor plan is not valid.' }
  }
  const floorPlan = (input.floorPlan as string | null | undefined) || null
  const wanted: { path: string; role: string; position: number | null }[] = [
    ...pairs.flatMap((pair, position) => [
      { path: pair.path, role: 'photo', position },
      { path: pair.thumb, role: 'thumb', position },
    ]),
    ...(floorPlan ? [{ path: floorPlan, role: 'floor_plan', position: null }] : []),
  ]
  if (new Set(wanted.map((file) => file.path)).size !== wanted.length) {
    return { ok: false, code: 'INVALID', message: 'The same photo was sent twice.' }
  }
  const roles = new Map(attached.map((file) => [file.path, file.role]))
  for (const file of wanted) {
    const role = roles.get(file.path)
    if (role != null && role !== file.role) return { ok: false, code: 'INVALID', message: 'A photo was sent in the wrong place.' }
  }
  const kept = new Set(wanted.map((file) => file.path))
  return {
    ok: true,
    claim: wanted.map(({ path, position }) => ({ path, position })),
    fresh: wanted.filter((file) => !roles.has(file.path)).map((file) => file.path),
    removed: attached.filter((file) => !kept.has(file.path)).map((file) => file.path),
  }
}

export type EditSource = {
  kind: string
  city: string
  zip: string
  area: string
  neighborhood: string | null
  beds: number | null
  baths: number | string | null
  rent: number
  period: string
  move_in: string | null
  youtube_id: string | null
  details_html: string | null
  broker_fee: number | null
  rooms?: { type: string; price: number }[] | null
  building?: unknown
  promotion?: { leaseTerm: number; freeMonth: number; rentCredit: number } | null
  street_address?: string | null
  unit_number?: string | null
}

/**
 * The listing as the create body the apps POST (GET /api/agents/listings/{id}, owner only: `edit`), so the composer
 * opens prefilled and PATCHes the same shape back. photos / floorPlan are storage paths (what create takes);
 * photoUrls / floorPlanUrl are for display. City … unitNumber are read-only (shown, never editable).
 */
export function editPayload(
  row: EditSource,
  files: { path: string; role: string; position: number | null }[],
  urlOf: (path: string) => string | null,
  editable: boolean,
) {
  const sorted = [...files].sort((a, b) => (a.position ?? 1e9) - (b.position ?? 1e9))
  const photos: { path: string; thumb: string }[] = []
  const photoUrls: { url: string | null; thumbUrl: string | null }[] = []
  for (const file of sorted) {
    if (file.role !== 'photo') continue
    const thumb = sorted.find((other) => other.role === 'thumb' && other.position === file.position)
    photos.push({ path: file.path, thumb: thumb?.path ?? file.path })
    photoUrls.push({ url: urlOf(file.path), thumbUrl: thumb ? urlOf(thumb.path) : urlOf(file.path) })
  }
  const floorPlan = sorted.find((file) => file.role === 'floor_plan')?.path ?? null
  return {
    /** live / expired: PATCH allowed; removed / rented → false (PATCH answers 409 NOT_EDITABLE). */
    editable,
    kind: row.kind,
    beds: row.beds,
    baths: row.baths == null ? null : Number(row.baths),
    rent: row.rent,
    period: row.period,
    moveIn: row.move_in ? String(row.move_in).slice(0, 10) : null,
    youtubeId: row.youtube_id,
    detailsHtml: row.details_html,
    brokerFee: row.broker_fee ?? 0,
    rooms: row.rooms?.length ? row.rooms.map((room) => ({ type: room.type, price: room.price })) : null,
    building: row.building ?? null,
    promotion: row.promotion ?? null,
    photos,
    photoUrls,
    floorPlan,
    floorPlanUrl: floorPlan ? urlOf(floorPlan) : null,
    city: row.city,
    zip: row.zip,
    area: row.area,
    neighborhood: row.neighborhood,
    streetAddress: row.street_address ?? null,
    unitNumber: row.unit_number ?? null,
  }
}

export type EditPayload = ReturnType<typeof editPayload>

/** Audit: the fields whose value changed, as { from, to } (photos are summarised by the caller). */
export function editChanges(before: Record<string, unknown>, after: Record<string, unknown>) {
  const changes: Record<string, { from: unknown; to: unknown }> = {}
  for (const key of Object.keys(after)) {
    if (JSON.stringify(before[key] ?? null) !== JSON.stringify(after[key] ?? null)) {
      changes[key] = { from: before[key] ?? null, to: after[key] ?? null }
    }
  }
  return changes
}
