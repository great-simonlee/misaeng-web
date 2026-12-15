import { randomUUID } from 'node:crypto'

import { getSupabaseServiceClient } from '@lib/supabase/server'
import type { HousingListing, HousingProperty, HousingRoom, HousingRoomType, HousingUnitType } from '@/types/nyc'
import { HOUSING_NEIGHBORHOODS } from '@lib/constants/housingMock'

import { activeLicense, inHouseBrokerageName, isInHouseAgent, licensedOwners, licenseTypeLabel } from './agentLicense.server'
import { getBrokerageSettings } from './brokerage.server'
import { creditsEnabled } from './creditsCore.server'
import { CreditsError, parsePlan, planFacts, promotePremium, purchase, type PlanFacts } from './listingPlans.server'
import { LISTING_VOCAB, locateListing, zipInfo } from './listingLocation.server'
import {
  editChanges,
  editPayload,
  isEditableStatus,
  LOCKED_FIELDS,
  lockedLocationChanges,
  moveInAllowed,
  newYorkToday,
  planEditFiles,
  storedKind,
  streetKey,
  unitKey,
  type EditPayload,
  type EditSource,
} from './listingEdit'

/**
 * Listings posted by Misaeng's verified Licensed Agents (owner 2026-11-26; ported from Ellieo's brokered listings).
 * Tables misaeng_listings / misaeng_files from supabase/agent_accounts.sql. Every row here is an agent listing: there
 * are no personal listings on Misaeng (Misaeng's own listings stay in the ERP → Storage flow,
 * src/lib/supabase/housing.server.ts), and the housing feed shows both (agentHousingListings below). The app shrinks
 * photos before upload (≤1600 px + a 400 px thumb); this side only checks and stores them. Windows (30 days live, 90
 * to repost, 7 after delete, 24 h for unposted uploads) live in misaeng_listings_daily; this file never deletes by date.
 */

export const AGENT_LISTINGS_BUCKET = 'misaeng-agent-listings'

export const LISTING_RULES = {
  photosMin: 4,
  photosMax: 12,
  rentMax: 30_000,
  detailsMax: 4_000,
  /** Per file, after the app shrinks it (a 1600 px JPEG is ~200–400 KB; a 2048 px floor plan a bit more). */
  fileMaxBytes: 3 * 1024 * 1024,
} as const

/** The app's listing types (ListingWriteView.Kind). */
// Owner 11-27: the app posts apartment (0 bedrooms → studio), privateRoom, sublet (whole unit) or subletRoom (one room).
// sharedRoom stays accepted for listings posted before.
const KINDS = ['privateRoom', 'sharedRoom', 'studio', 'apartment', 'sublet', 'subletRoom'] as const
const ROOM_KINDS = new Set(['privateRoom', 'sharedRoom', 'subletRoom'])
const PERIODS = ['daily', 'weekly', 'monthly'] as const
const ROLES = ['photo', 'thumb', 'floor_plan'] as const
export type UploadRole = (typeof ROLES)[number]

export class ListingError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status = 400,
  ) {
    super(message)
  }
}

function db() {
  return getSupabaseServiceClient()
}

export function publicFileUrl(path: string | null | undefined) {
  if (!path) return null
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '')
  return `${base}/storage/v1/object/public/${AGENT_LISTINGS_BUCKET}/${path}`
}

export function isUploadRole(value: unknown): value is UploadRole {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value)
}

/** JPEG magic bytes: the app always sends JPEG, so anything else is refused. */
function isJpeg(bytes: Uint8Array) {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
}

/**
 * Stores one shrunk photo under the owner's folder. The file row starts with purge_after = +24 h; posting the
 * listing claims it (purge_after = null), so photos from a composer that was closed delete themselves.
 */
export async function uploadListingFile(args: { uid: string; file: File; role: UploadRole }) {
  if (args.file.size > LISTING_RULES.fileMaxBytes) {
    throw new ListingError('Photo is too large (max 3 MB).', 'FILE_TOO_LARGE', 413)
  }
  const bytes = new Uint8Array(await args.file.arrayBuffer())
  if (!isJpeg(bytes)) throw new ListingError('Photos must be JPEG.', 'FILE_TYPE')

  const path = `${safeFolder(args.uid)}/${randomUUID()}${args.role === 'thumb' ? '-t' : ''}.jpg`
  const { error: uploadError } = await db()
    .storage.from(AGENT_LISTINGS_BUCKET)
    .upload(path, bytes, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false })
  if (uploadError) throw new ListingError(`Upload failed: ${uploadError.message}`, 'UPLOAD_FAILED', 500)

  const { error: rowError } = await db()
    .from('misaeng_files')
    .insert({ path, owner_id: args.uid, role: args.role, bytes: bytes.length } as never)
  if (rowError) {
    await db().storage.from(AGENT_LISTINGS_BUCKET).remove([path])
    throw new ListingError(`Upload failed: ${rowError.message}`, 'UPLOAD_FAILED', 500)
  }
  return { path, url: publicFileUrl(path)! }
}

/** Storage folder from the uid (uids are text; keep the path to safe characters). */
function safeFolder(uid: string) {
  return uid.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 80) || 'user'
}

export type ListingInput = {
  kind: string
  zip: string
  area: string
  neighborhood?: string | null
  rent: number
  period?: string
  /** yyyy-mm-dd, required (owner 11-27). */
  moveIn?: string | null
  youtubeId?: string | null
  detailsHtml?: string | null
  /** In order; the first is the cover. */
  photos: { path: string; thumb: string }[]
  floorPlan?: string | null
  /** Always true on Misaeng (agents only); kept for the shared app payload. */
  brokered?: boolean
  city?: string | null
  beds?: number | null
  baths?: number | null
  /** Dollars the tenant pays the agent; 0 / null = no fee (NYC FARE Act: never the landlord's agent fee). */
  brokerFee?: number | null
  /** Brokered: { plan: 'regular', days: 7|14|28 } or { plan: 'premium', days?: 7|14|28, reserve? } — never a price. */
  listingPlan?: unknown
  /** Each room with its own monthly price (owner 11-27): [{ type, price }], types from listingOptions.json roomTypes. */
  rooms?: unknown
  /** Building info like staff listings' 건물 정보 (all optional; see cleanBuilding). */
  building?: unknown
  /** Number + street ("45-15 Vernon Blvd"): private, only for the nearby subway. Required for NYC-table ZIPs. */
  streetAddress?: string | null
  /** "12A" (upper case); with the street and ZIP it must not match another live listing */
  unitNumber?: string | null
  /** Lease offer: "N개월 계약 시 X개월 무료", "$X 크레딧" */
  promotion?: { leaseTerm?: unknown; freeMonth?: unknown; rentCredit?: unknown } | null
}

/** Building info as stored (misaeng_listings.building) — the staff listing (HousingProperty) shape. */
export type ListingBuilding = Pick<HousingProperty, 'amenities' | 'appliances'> & {
  includedUtility: string[]
  partWall: string[]
  amenityFee: { type: 'optional' | 'mandatory'; amount: number | null; period: 'monthly' | 'yearly'; per: 'person' | 'unit' } | null
  incomeRequirements: { personalIncome?: string; personalGuarantor?: string; guarantorCompany?: boolean } | null
}

type ListingDetails = {
  rooms: { type: HousingRoomType; price: number }[] | null
  building: ListingBuilding | null
  street_address: string | null
  latitude: number | null
  longitude: number | null
  subway: string[] | null
}

type ListingRow = {
  /** agent_listing_unit.sql */
  unit_number?: string | null
  /** agent_listing_unit.sql */
  promotion?: { leaseTerm: number; freeMonth: number; rentCredit: number } | null
  id: string
  owner_id: string
  kind: string
  zip: string
  city: string
  area: string
  neighborhood: string | null
  beds: number | null
  baths: number | null
  rent: number
  period: string
  move_in: string | null
  youtube_id: string | null
  details_html: string | null
  cover_thumb: string | null
  status: 'live' | 'expired' | 'archived' | 'deleted' | 'removed'
  posted_at: string
  expires_at: string
} & Partial<ListingDetails>

const LISTING_COLUMNS =
  'id, owner_id, kind, zip, city, area, neighborhood, beds, baths, rent, period, move_in, youtube_id, details_html, cover_thumb, status, posted_at, expires_at'
/** supabase/agent_listing_details.sql — read and written only once the columns exist (hasDetailColumns). */
const DETAIL_COLUMNS = 'rooms, building, street_address, latitude, longitude, subway'

let detailColumns: { ok: boolean; at: number } | null = null

/** agent_listing_details.sql has run (checked again every minute until it has). */
async function hasDetailColumns() {
  if (detailColumns && (detailColumns.ok || Date.now() - detailColumns.at < 60_000)) return detailColumns.ok
  const { error } = await db().from('misaeng_listings').select(DETAIL_COLUMNS).limit(1)
  const missing = Boolean(error && (error.code === '42703' || error.code === 'PGRST204' || /column|schema cache/i.test(error.message ?? '')))
  if (error && !missing) return false
  detailColumns = { ok: !error, at: Date.now() }
  return detailColumns.ok
}

async function listingColumns() {
  const base = (await hasDetailColumns()) ? `${LISTING_COLUMNS}, ${DETAIL_COLUMNS}` : LISTING_COLUMNS
  return (await hasUnitColumn()) ? `${base}, unit_number, promotion` : base
}

/** The board / my listings: the base columns plus the private street + unit (toPublic shows them to the owner only). */
async function boardColumns() {
  const street = (await hasDetailColumns()) ? `${LISTING_COLUMNS}, street_address` : LISTING_COLUMNS
  return (await hasUnitColumn()) ? `${street}, unit_number` : street
}

const isWhole = (n: unknown, min: number, max: number): n is number => Number.isInteger(n) && (n as number) >= min && (n as number) <= max

/** Rooms from the app: known types, whole dollars, at most 4. Throws on anything else. */
function cleanRooms(value: unknown): { type: HousingRoomType; price: number }[] | null {
  if (value == null) return null
  // Owner 11-27: up to 4 rooms per listing
  if (!Array.isArray(value) || value.length > 4) throw new ListingError('Add up to 4 rooms.', 'INVALID')
  const rooms = value.map((item) => {
    const room = (item ?? {}) as { type?: unknown; price?: unknown }
    if (typeof room.type !== 'string' || !LISTING_VOCAB.roomTypes.has(room.type)) throw new ListingError('Pick a room type.', 'INVALID')
    if (!isWhole(room.price, 1, LISTING_RULES.rentMax)) {
      throw new ListingError(`Room rent must be between $1 and $${LISTING_RULES.rentMax.toLocaleString('en-US')}.`, 'INVALID')
    }
    return { type: room.type as HousingRoomType, price: room.price }
  })
  return rooms.length ? rooms : null
}

/** Only the words the apps can translate (listingOptions.json), each once. */
function pick(values: unknown, allowed: Set<string>) {
  if (!Array.isArray(values)) return []
  return [...new Set(values.filter((v): v is string => typeof v === 'string' && allowed.has(v)))]
}

/** "40" / 40 → "40" (income multiples, 1–200; guarantor 0 = no guarantor needed). */
function multiple(value: unknown, min: number) {
  if (value == null || value === '') return undefined
  const n = Number(value)
  if (!Number.isFinite(n) || n < min || n > 200 || (n * 10) % 1 !== 0) throw new ListingError('Income requirement must be 1–200x.', 'INVALID')
  return String(n)
}

/**
 * Building info from the app in the staff listing shape; null when nothing was set. An amenity fee of amount 0
 * ({ type: 'optional', amount: 0, period: 'monthly', per: 'unit' }) is the composer's "어메니티 비용 없음" and is kept.
 */
export function cleanBuilding(value: unknown): ListingBuilding | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  const fee = raw.amenityFee && typeof raw.amenityFee === 'object' ? (raw.amenityFee as Record<string, unknown>) : null
  if (fee && fee.amount != null && !isWhole(fee.amount, 0, 10_000)) throw new ListingError('Amenity fee must be $0–$10,000.', 'INVALID')
  const income = raw.incomeRequirements && typeof raw.incomeRequirements === 'object' ? (raw.incomeRequirements as Record<string, unknown>) : null
  const building: ListingBuilding = {
    amenities: pick(raw.amenities, LISTING_VOCAB.amenities),
    includedUtility: pick(raw.includedUtility, LISTING_VOCAB.utilities),
    appliances: pick(raw.appliances, LISTING_VOCAB.appliances),
    partWall: pick(raw.partWall, LISTING_VOCAB.partWalls),
    amenityFee:
      fee && fee.amount != null
        ? {
            type: fee.type === 'mandatory' ? 'mandatory' : 'optional',
            amount: fee.amount as number,
            period: fee.period === 'yearly' ? 'yearly' : 'monthly',
            per: fee.per === 'person' ? 'person' : 'unit',
          }
        : null,
    incomeRequirements: income
      ? {
          personalIncome: multiple(income.personalIncome, 1),
          personalGuarantor: multiple(income.personalGuarantor, 0),
          ...(income.guarantorCompany === false ? { guarantorCompany: false } : {}),
        }
      : null,
  }
  const inc = building.incomeRequirements
  if (inc && !inc.personalIncome && !inc.personalGuarantor && inc.guarantorCompany !== false) building.incomeRequirements = null
  const empty =
    !building.amenities.length && !building.includedUtility.length && !building.appliances.length &&
    !building.partWall.length && !building.amenityFee && !building.incomeRequirements
  return empty ? null : building
}

/** "45-15 Vernon Blvd": starts with the building number. */
function cleanStreet(value: unknown) {
  const street = String(value ?? '').trim().replace(/\s+/g, ' ')
  if (!street) return null
  if (street.length < 3 || street.length > 120 || !/^\d/.test(street)) {
    throw new ListingError('Enter the building number and street (e.g. 45-15 Vernon Blvd).', 'INVALID')
  }
  return street
}

/** "apt 12a" → "12A". Letters, digits and "-" only, at most 12. */
function cleanUnit(value: unknown) {
  const unit = unitKey(value)
  if (!unit) return null
  if (unit.length > 12) throw new ListingError('The unit number is too long.', 'INVALID')
  return unit
}

/** Lease term 1–36 months, free months 0–6 in halves (fewer than the term), credit $0–20,000. Null when nothing. */
function cleanPromotion(value: ListingInput['promotion']) {
  if (!value || typeof value !== 'object') return null
  const lease = Number(value.leaseTerm ?? 12)
  const free = Number(value.freeMonth ?? 0)
  const credit = Number(value.rentCredit ?? 0)
  if (!Number.isInteger(lease) || lease < 1 || lease > 36) throw new ListingError('Lease term must be 1–36 months.', 'INVALID')
  if (!Number.isFinite(free) || free < 0 || free > 6 || Math.round(free * 2) !== free * 2 || (free > 0 && free >= lease)) {
    throw new ListingError('Free months must be 0–6 (halves allowed) and shorter than the lease.', 'INVALID')
  }
  if (!Number.isInteger(credit) || credit < 0 || credit > 20000) throw new ListingError('Credit must be $0–20,000.', 'INVALID')
  if (free === 0 && credit === 0) return null
  return { leaseTerm: lease, freeMonth: free, rentCredit: credit }
}

let unitColumn: { ok: boolean; at: number } | null = null
/** agent_listing_unit.sql has run (checked again every minute until it has). */
async function hasUnitColumn() {
  if (unitColumn && (unitColumn.ok || Date.now() - unitColumn.at < 60_000)) return unitColumn.ok
  const { error } = await db().from('misaeng_listings').select('unit_number').limit(1)
  unitColumn = { ok: !error, at: Date.now() }
  return unitColumn.ok
}

/** A live listing already advertises this address + unit (owner 11-27: one ad per unit). */
async function duplicateLive(zip: string, street: string, unit: string | null) {
  const { data } = await db()
    .from('misaeng_listings')
    .select('id, street_address, unit_number')
    .eq('status', 'live')
    .eq('zip', zip)
    .gt('expires_at', new Date().toISOString())
    .limit(500)
  const key = streetKey(street)
  return ((data ?? []) as { street_address: string | null; unit_number: string | null }[]).some(
    (row) => row.street_address && streetKey(row.street_address) === key && (row.unit_number ?? null) === unit,
  )
}

/**
 * Create and edit. Edit (`edit` set): the location is the saved one and is not checked again (it can't change, and a
 * ZIP list or address rule added later must not lock an agent out of editing); a move-in date left as saved is kept
 * even when it is now in the past.
 */
function validate(input: ListingInput, edit?: { savedMoveIn: string | null }) {
  const fail = (message: string, code = 'INVALID') => {
    throw new ListingError(message, code)
  }
  if (!(KINDS as readonly string[]).includes(input.kind)) fail('Pick a listing type.')
  if (!edit) validateLocation(input, fail)
  if (!Number.isInteger(input.rent) || input.rent < 1 || input.rent > LISTING_RULES.rentMax) {
    fail(`Rent must be between $1 and $${LISTING_RULES.rentMax.toLocaleString('en-US')}.`)
  }
  if (input.period && !(PERIODS as readonly string[]).includes(input.period)) fail('Pick daily, weekly or monthly.')
  if (!input.moveIn) fail('Pick a move-in date.', 'MOVE_IN_REQUIRED')
  if (input.moveIn && !moveInAllowed(input.moveIn, edit?.savedMoveIn ?? null, newYorkToday())) fail('Move-in date is not valid.')
  if (input.youtubeId && !/^[A-Za-z0-9_-]{11}$/.test(input.youtubeId)) fail('YouTube link is not valid.')
  if (input.detailsHtml != null && typeof input.detailsHtml !== 'string') fail('Details are not valid.')
  if ((input.detailsHtml?.length ?? 0) > LISTING_RULES.detailsMax) fail('Details are too long.')
  const count = Array.isArray(input.photos) ? input.photos.length : 0
  if (count < LISTING_RULES.photosMin || count > LISTING_RULES.photosMax) {
    fail(`Add ${LISTING_RULES.photosMin}–${LISTING_RULES.photosMax} photos.`, 'PHOTO_COUNT')
  }
  if (input.beds != null && (!Number.isInteger(input.beds) || input.beds < 0 || input.beds > 3)) fail('Bedrooms must be 0–3.')
  // Whole numbers, at most 3 bedrooms / 3 bathrooms (owner 11-27)
  if (input.baths != null && (!Number.isInteger(input.baths) || input.baths < 0 || input.baths > 3)) {
    fail('Bathrooms must be a whole number, 0–3.')
  }
  if (input.brokerFee != null && (!Number.isInteger(input.brokerFee) || input.brokerFee < 0 || input.brokerFee > 100_000)) {
    fail('Broker fee must be between $0 and $100,000.')
  }
}

function validateLocation(input: ListingInput, fail: (message: string, code?: string) => void) {
  if (!/^\d{5}$/.test(input.zip ?? '')) fail('Enter a 5-digit ZIP code.')
  // New York (and the NJ towns next to it): the ZIP must be one the composer offers; area and neighborhood follow it.
  const zip = (input.city ?? 'nyc') === 'nyc' ? zipInfo(input.zip) : null
  if ((input.city ?? 'nyc') === 'nyc' && !zip) fail('Pick a ZIP code from the list.')
  if (zip && input.neighborhood && !zip.neighborhoods.includes(input.neighborhood.trim())) fail('Pick a neighborhood from the list.')
  if (!zip && (!input.area?.trim() || input.area.length > 60)) fail('Pick an area.')
  if ((input.neighborhood?.length ?? 0) > 60) fail('Neighborhood is too long.')
  if (zip && !String(input.streetAddress ?? '').trim()) fail('Enter the building address (number and street).', 'ADDRESS_REQUIRED')
  if (input.city != null && !['nyc', 'boston', 'dc'].includes(input.city)) fail('Pick a city.')
}

/** Only <b>, <u> and <br> survive (what the app's editor makes); everything else becomes plain text. */
export function cleanDetailsHtml(html: string | null | undefined) {
  if (!html) return null
  const escaped = html.replace(/&(?!(amp|lt|gt|quot|#39);)/g, '&amp;')
  const kept = escaped.replace(/<(\/?)(b|u|br)\s*\/?>/gi, '\u0000$1$2\u0001')
  const text = kept.replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return text.replace(/\u0000(\/?)(b|u|br)\u0001/gi, (_, slash, tag) => `<${slash}${tag.toLowerCase()}>`).trim() || null
}

export async function createListing(uid: string, input: ListingInput) {
  validate(input)
  // A whole unit with 0 bedrooms is a studio; a room listing is exactly one room, priced by the rent.
  const kind = storedKind(input.kind, input.beds)
  const rooms = roomsFor(kind, input)
  const building = cleanBuilding(input.building)
  const street = cleanStreet(input.streetAddress)
  const unit = cleanUnit(input.unitNumber)
  const promotion = cleanPromotion(input.promotion)
  const zip = (input.city ?? 'nyc') === 'nyc' ? zipInfo(input.zip) : null
  const withUnit = await hasUnitColumn()
  if (zip && withUnit && !unit) throw new ListingError('Enter the unit number.', 'UNIT_REQUIRED')
  if (street && withUnit && (await duplicateLive(input.zip, street, unit))) {
    throw new ListingError('This address and unit are already advertised on Misaeng.', 'DUPLICATE_UNIT', 409)
  }
  const area = zip?.area ?? input.area.trim()
  const neighborhood = zip ? input.neighborhood?.trim() || zip.neighborhoods[0] : input.neighborhood?.trim() || null
  // Owner 11-25: a verified Licensed Agent posts brokered listings only (no personal room / sublet listings);
  // pending applicants still post personal ones until they're approved.
  const license = await activeLicense(uid)
  if (!license) throw new ListingError('Listings are for verified Licensed Agents.', 'AGENT_REQUIRED', 403)
  // Credits off: agent listings post free for 30 days; no plan.
  const paid = await creditsEnabled().catch(() => false)
  const choice = paid ? parsePlan(input.listingPlan) : null
  if (paid && !choice) {
    throw new ListingError('Choose how long to show this listing (7, 14 or 28 days, or Premium).', 'PLAN_REQUIRED')
  }
  const paths = [...input.photos.flatMap((photo) => [photo.path, photo.thumb]), ...(input.floorPlan ? [input.floorPlan] : [])]
  if (new Set(paths).size !== paths.length) throw new ListingError('The same photo was sent twice.', 'INVALID')

  // Every file must be this user's own, unposted upload.
  const { data: files, error: filesError } = await db()
    .from('misaeng_files')
    .select('path, role')
    .in('path', paths)
    .eq('owner_id', uid)
    .is('listing_id', null)
  if (filesError) throw new ListingError(filesError.message, 'SAVE_FAILED', 500)
  if ((files?.length ?? 0) !== paths.length) {
    throw new ListingError('Some photos expired or were not uploaded. Add them again.', 'PHOTO_MISSING')
  }

  // Nearby subway from the street address (never blocks posting: not found → no subway card).
  const details = await hasDetailColumns()
  const located = details && street ? await locateListing(street, input.zip, area) : null
  const columns = await listingColumns()
  const { data: listing, error } = await db()
    .from('misaeng_listings')
    .insert({
      owner_id: uid,
      kind,
      zip: input.zip,
      city: input.city ?? 'nyc',
      beds: input.beds ?? null,
      baths: input.baths ?? null,
      area,
      neighborhood,
      rent: input.rent,
      period: input.period ?? 'monthly',
      move_in: input.moveIn || null,
      youtube_id: input.youtubeId || null,
      details_html: cleanDetailsHtml(input.detailsHtml),
      cover_thumb: input.photos[0].thumb,
      brokered: true,
      brokerage: (await isInHouseAgent(uid)) ? (await inHouseBrokerageName()).slice(0, 80) : license.brokerage,
      broker_fee: input.brokerFee || 0,
      license_id: license.id,
      // Hidden until the plan is paid (the board shows only expires_at > now); free → the default 30 days.
      ...(paid ? { expires_at: new Date().toISOString() } : {}),
      ...(details
        ? {
            rooms,
            building,
            street_address: street,
            ...(withUnit ? { unit_number: unit, promotion } : {}),
            latitude: located?.latitude ?? null,
            longitude: located?.longitude ?? null,
            subway: located?.subway.length ? located.subway : null,
          }
        : {}),
    } as never)
    .select(columns)
    .single<ListingRow>()
  if (error || !listing) throw new ListingError(error?.message ?? 'Save failed', 'SAVE_FAILED', 500)

  // Claim the files in order (photo + its thumb share a position).
  const updates = [
    ...input.photos.flatMap((photo, position) => [
      { path: photo.path, position },
      { path: photo.thumb, position },
    ]),
    ...(input.floorPlan ? [{ path: input.floorPlan, position: null }] : []),
  ]
  for (const update of updates) {
    const { error: claimError } = await db()
      .from('misaeng_files')
      .update({ listing_id: listing.id, purge_after: null, position: update.position } as never)
      .eq('path', update.path)
      .eq('owner_id', uid)
    if (claimError) throw new ListingError(claimError.message, 'SAVE_FAILED', 500)
  }
  if (paid) await payForNewListing(uid, listing.id, choice)
  const { data: fresh } = await db().from('misaeng_listings').select(columns).eq('id', listing.id).single<ListingRow>()
  const [out] = await withBroker([toPublic(fresh ?? listing, uid)], [fresh ?? listing], uid)
  return out
}

/**
 * Brokered: the chosen plan is paid now (Premium with every spot taken → a paid reservation; the listing shows as a
 * regular listing for its days meanwhile). A failed payment soft-deletes the listing.
 */
async function payForNewListing(uid: string, id: string, choice: ReturnType<typeof parsePlan>) {
  try {
    if (choice?.plan === 'regular') await purchase(uid, id, 'regular', choice.days)
    // Boost spots full: shown as a regular listing for its days now, Boost starts when a spot frees.
    // days: the exposure days with Boost (owner 11-28); none (apps ≤ 1.0.10 (11)) → premium.totalDays.
    else if (choice?.plan === 'premium' && choice.reserve) await purchase(uid, id, 'reserve', choice.days ?? null, true)
    else if (choice?.plan === 'premium') await purchase(uid, id, 'premium', choice.days ?? null)
    else throw new CreditsError('Choose how long to show this listing (7, 14 or 28 days, or Premium).', 'PLAN_REQUIRED')
  } catch (error) {
    await db().from('misaeng_listings').update({ status: 'deleted', deleted_at: new Date().toISOString() } as never).eq('id', id)
    if (error instanceof CreditsError) throw new ListingError(error.message, error.code, error.status)
    throw error
  }
}

/** A room listing is exactly one room, priced by the rent; a studio has none; a whole unit lists its rooms. */
function roomsFor(kind: string, input: ListingInput) {
  const cleaned = cleanRooms(input.rooms)
  if (ROOM_KINDS.has(kind)) return cleaned?.length ? [{ type: cleaned[0].type, price: input.rent }] : null
  return kind === 'studio' ? null : cleaned
}

const DAY = 86_400_000
const REPOST_DAYS = 90

function toPublic(row: ListingRow, viewer?: string | null) {
  const expires = new Date(row.expires_at).getTime()
  const now = Date.now()
  const mine = Boolean(viewer && row.owner_id === viewer)
  return {
    id: row.id,
    kind: row.kind,
    zip: row.zip,
    city: row.city,
    area: row.area,
    beds: row.beds,
    baths: row.baths == null ? null : Number(row.baths),
    neighborhood: row.neighborhood,
    rent: row.rent,
    period: row.period,
    moveIn: row.move_in,
    youtubeId: row.youtube_id,
    detailsHtml: row.details_html,
    rooms: row.rooms ?? null,
    coverUrl: publicFileUrl(row.cover_thumb),
    status: row.status,
    /** The id for /api/housing/[id] (detail; its owner gets it in every state but deleted): `agent-<id>`. */
    housingId: agentHousingId(row.id),
    postedAt: row.posted_at,
    mine,
    /** Live: whole days left (at least 1). */
    expiresInDays: row.status === 'live' ? Math.max(1, Math.ceil((expires - now) / DAY)) : null,
    /** Expired (mine): days left to repost with the photos. */
    repostDaysLeft:
      mine && row.status === 'expired' ? Math.max(0, REPOST_DAYS - Math.floor((now - expires) / DAY)) : null,
    /** Owner only (내 리스팅): the private building street line and unit; null for everyone else or when not set. */
    streetAddress: mine ? row.street_address ?? null : null,
    unitNumber: mine ? row.unit_number ?? null : null,
  }
}

export type PublicListing = ReturnType<typeof toPublic> & {
  /** Premium slot right now (top of Housing, highlighted). */
  premium?: boolean
  /** Owner only: plan, days left in Premium, extension used, place in the Premium line. */
  planInfo?: PlanFacts | null
  brokered?: boolean
  brokerage?: string | null
  brokerFee?: number | null
  /** The poster is a verified Licensed Agent right now (badge). */
  licensedAgent?: boolean
  /** NY advertising disclosure: who lists it (agent name, license type words, brokerage, contact). */
  listedBy?: ListingDisclosure | null
}

export type ListingDisclosure = {
  brokerage: string
  agentName: string | null
  licenseType: string | null
  /** "Licensed Real Estate Salesperson" … */
  licenseLabel: string | null
  phone: string | null
  email: string | null
  /** The agent's public profile photo (agent listings, when set); null for Misaeng's own (ERP) listings. */
  photoUrl: string | null
  /** Misaeng's own (ERP) listings: the responsible broker and office of the brokerage. */
  responsibleBroker?: string | null
  officeAddress?: string | null
  source: 'agent' | 'misaeng'
}

/**
 * Brokered fields + the Licensed Agent badge, read apart from LISTING_COLUMNS so the board keeps working before
 * agent_license.sql is run (then everything reads as not brokered).
 */
async function withBroker<T extends ReturnType<typeof toPublic>>(
  listings: T[],
  rows: Pick<ListingRow, 'id' | 'owner_id'>[],
  viewer: string | null = null,
) {
  if (listings.length === 0) return listings as (T & PublicListing)[]
  const [extras, agents] = await Promise.all([
    db()
      .from('misaeng_listings')
      .select('id, brokered, brokerage, broker_fee')
      .in('id', rows.map((row) => row.id))
      .returns<{ id: string; brokered: boolean; brokerage: string | null; broker_fee: number | null }[]>()
      .then(({ data, error }) => (error ? [] : data ?? [])),
    licensedOwners(rows.map((row) => row.owner_id)).catch(() => new Map()),
  ])
  // In-house agents always list under the configured brokerage (Fact Real Estate), whatever their row says.
  const lockedBrokerage = [...agents.values()].some((agent) => agent.inHouse)
    ? (await getBrokerageSettings()).name
    : null
  const plans = (await creditsEnabled().catch(() => false))
    ? await planFacts(rows, viewer).catch(() => new Map<string, PlanFacts>())
    : new Map<string, PlanFacts>()
  const byId = new Map(extras.map((extra) => [extra.id, extra]))
  const owners = new Map(rows.map((row) => [row.id, row.owner_id]))
  return listings.map((listing) => {
    const extra = byId.get(listing.id)
    const agent = agents.get(owners.get(listing.id) ?? '')
    // The license row (staff can edit it in the ERP) wins over the copy saved on the listing when it was posted.
    const brokerage = (agent?.inHouse && lockedBrokerage) || agent?.brokerage || extra?.brokerage || null
    return {
      ...listing,
      brokered: Boolean(extra?.brokered),
      brokerage: extra?.brokered ? brokerage : null,
      brokerFee: extra?.brokered ? extra.broker_fee ?? 0 : null,
      licensedAgent: Boolean(agent),
      listedBy: agent
        ? {
            brokerage: brokerage || agent.brokerage,
            // "Seunghoon (Simon) Lee": license name + the name they go by (owner 12-15)
            agentName: agent.displayName || agent.holderName,
            licenseType: agent.licenseType,
            licenseLabel: licenseTypeLabel(agent.licenseType),
            // Both (owner 11-26: business phone + email required; older rows may have one).
            phone: agent.phone,
            email: agent.email,
            photoUrl: agent.photoUrl ?? null,
            source: 'agent' as const,
          }
        : null,
      premium: Boolean(plans.get(listing.id)?.premiumActive && listing.status === 'live'),
      planInfo: listing.mine ? plans.get(listing.id) ?? null : null,
    }
  })
}

/** The board: live listings, newest first, plus the viewer's own expired one (for the repost bar). */
export async function listListings(viewer: string | null, limit = 50) {
  await promotePremium()
  const columns = await boardColumns()
  const { data, error } = await db()
    .from('misaeng_listings')
    .select(columns)
    .eq('status', 'live')
    .gt('expires_at', new Date().toISOString())
    .order('posted_at', { ascending: false })
    .limit(Math.min(Math.max(limit, 1), 100))
    .returns<ListingRow[]>()
  if (error) throw new ListingError(error.message, 'LOAD_FAILED', 500)
  const listed = await withBroker((data ?? []).map((row) => toPublic(row, viewer)), data ?? [], viewer)
  // Premium spots first, then newest.
  const listings = [...listed.filter((l) => l.premium), ...listed.filter((l) => !l.premium)]

  let mineExpired: PublicListing[] = []
  let mineBrokered: PublicListing[] = []
  if (viewer) {
    const { data: expired } = await db()
      .from('misaeng_listings')
      .select(columns)
      .eq('owner_id', viewer)
      .eq('status', 'expired')
      .order('expires_at', { ascending: false })
      .limit(5)
      .returns<ListingRow[]>()
    mineExpired = (expired ?? []).map((row) => toPublic(row, viewer))
    // My brokered listings in every state I can still act on (renew, Premium, reservation, rented).
    const { data: mine } = await db()
      .from('misaeng_listings')
      .select(columns)
      .eq('owner_id', viewer)
      .eq('brokered', true)
      .in('status', ['live', 'expired'])
      .order('posted_at', { ascending: false })
      .limit(20)
      .returns<ListingRow[]>()
    const waitingOrOpen = mine ?? []
    mineBrokered = await withBroker(waitingOrOpen.map((row) => toPublic(row, viewer)), waitingOrOpen, viewer)
  }
  return { listings, mineExpired, mineBrokered }
}

/** One listing with all its photos (large + thumb, in order). Expired ones only for their owner. */
export async function getListing(id: string, viewer: string | null) {
  const { data: row } = await db().from('misaeng_listings').select(await listingColumns()).eq('id', id).maybeSingle<ListingRow>()
  if (!row) return null
  if (row.status !== 'live' && row.owner_id !== viewer) return null
  if (row.status === 'deleted' || row.status === 'archived') return null
  const { data: files } = await db()
    .from('misaeng_files')
    .select('path, role, position')
    .eq('listing_id', id)
    .order('position', { ascending: true })
    .returns<{ path: string; role: string; position: number | null }[]>()
  const photos: { url: string; thumbUrl: string | null }[] = []
  for (const file of files ?? []) {
    if (file.role !== 'photo') continue
    const thumb = files?.find((other) => other.role === 'thumb' && other.position === file.position)
    photos.push({ url: publicFileUrl(file.path)!, thumbUrl: publicFileUrl(thumb?.path) })
  }
  const floorPlan = files?.find((file) => file.role === 'floor_plan')
  const [listing] = await withBroker([toPublic(row, viewer)], [row], viewer)
  return { ...listing, photos, floorPlanUrl: publicFileUrl(floorPlan?.path) }
}

export async function renewListing(id: string, uid: string) {
  const { data: row } = await db().from('misaeng_listings').select('brokered').eq('id', id).maybeSingle<{ brokered: boolean }>()
  const license = await activeLicense(uid)
  if (!license) throw new ListingError('Listings are for verified Licensed Agents.', 'AGENT_REQUIRED', 403)
  // Agent listings are renewed by buying a plan again (credits on); free renewals while credits are off.
  if (row?.brokered && (await creditsEnabled().catch(() => false))) {
    throw new ListingError('Renew a brokered listing by choosing a plan (7, 14 or 28 days, or Premium).', 'PLAN_REQUIRED', 402)
  }
  const { data, error } = await db().rpc('misaeng_renew_listing', { p_listing: id, p_owner: uid } as never)
  if (error) throw new ListingError(error.message, 'SAVE_FAILED', 500)
  if (!data) throw new ListingError('This listing can no longer be reposted.', 'NOT_RENEWABLE', 404)
}

/** Hidden at once; the daily job deletes it and its photos after 7 days. */
export async function deleteListing(id: string, uid: string) {
  const { data, error } = await db()
    .from('misaeng_listings')
    .update({ status: 'deleted', deleted_at: new Date().toISOString() } as never)
    .eq('id', id)
    .eq('owner_id', uid)
    .neq('status', 'deleted')
    .select('id')
  if (error) throw new ListingError(error.message, 'SAVE_FAILED', 500)
  if (!data?.length) throw new ListingError('Listing not found.', 'NOT_FOUND', 404)
}

// MARK: - Edit (owner 11-28; rules in listingEdit.ts)

let editColumn: { ok: boolean; at: number } | null = null
/** agent_listing_edit.sql (misaeng_listings.updated_at) has run (checked again every minute until it has). */
async function hasEditColumn() {
  if (editColumn && (editColumn.ok || Date.now() - editColumn.at < 60_000)) return editColumn.ok
  const { error } = await db().from('misaeng_listings').select('updated_at').limit(1)
  editColumn = { ok: !error, at: Date.now() }
  return editColumn.ok
}

const EDITS_KEY = 'agent_listing_edits:'

type EditRow = ListingRow & { broker_fee: number | null; removed_reason: string | null }
type ListingFile = { path: string; role: string; position: number | null }

/** The owner's own listing with what edit needs; null when it isn't theirs or is gone (deleted / archived). */
async function ownListingForEdit(id: string, uid: string) {
  const columns = `${await listingColumns()}, broker_fee, removed_reason`
  const { data: row } = await db().from('misaeng_listings').select(columns).eq('id', id).maybeSingle<EditRow>()
  if (!row || row.owner_id !== uid || row.status === 'deleted' || row.status === 'archived') return null
  const { data: files } = await db()
    .from('misaeng_files')
    .select('path, role, position')
    .eq('listing_id', id)
    .order('position', { ascending: true })
    .returns<ListingFile[]>()
  return { row, files: files ?? [] }
}

function editableRow(row: EditRow) {
  return isEditableStatus(row.status)
}

function toEditSource(row: EditRow): EditSource {
  return { ...row, rooms: row.rooms ?? null, building: row.building ?? null, promotion: row.promotion ?? null }
}

/** GET /api/agents/listings/{id} for its owner: the listing as the create body (see editPayload). Others: null. */
export async function listingEditFor(id: string, viewer: string | null): Promise<EditPayload | null> {
  if (!viewer) return null
  const own = await ownListingForEdit(id, viewer)
  if (!own) return null
  return editPayload(toEditSource(own.row), own.files, publicFileUrl, editableRow(own.row))
}

/**
 * PATCH /api/agents/listings/{id}: the owner edits a live or expired listing. Body = the create body minus listingPlan
 * (ignored); location fields may be sent back unchanged but never changed (LOCATION_LOCKED). No credits, no date,
 * plan or Boost change. Removed photos are deleted after the update (best effort; on failure they're left for the
 * purge job). The location can't change, so there is no duplicate-unit check (the listing would only match itself).
 */
export async function editListing(id: string, uid: string, body: ListingInput) {
  const own = await ownListingForEdit(id, uid)
  if (!own) throw new ListingError('Listing not found.', 'NOT_FOUND', 404)
  const { row, files } = own
  if (!editableRow(row)) {
    throw new ListingError('This listing can no longer be edited (removed or rented).', 'NOT_EDITABLE', 409)
  }
  const license = await activeLicense(uid)
  if (!license) throw new ListingError('Listings are for verified Licensed Agents.', 'AGENT_REQUIRED', 403)

  const saved = {
    city: row.city,
    zip: row.zip,
    area: row.area,
    neighborhood: row.neighborhood,
    streetAddress: row.street_address ?? null,
    unitNumber: row.unit_number ?? null,
  }
  const locked = lockedLocationChanges(body as Partial<Record<(typeof LOCKED_FIELDS)[number], unknown>>, saved)
  if (locked.length) {
    throw new ListingError(
      `The address can't be changed on a posted listing (${locked.join(', ')}). Post a new listing for another home.`,
      'LOCATION_LOCKED',
    )
  }
  // The saved location stands in for whatever was sent (validated at create; never re-checked).
  const input: ListingInput = { ...body, ...saved, neighborhood: saved.neighborhood, streetAddress: saved.streetAddress }
  const savedMoveIn = row.move_in ? String(row.move_in).slice(0, 10) : null
  validate(input, { savedMoveIn })

  const plan = planEditFiles(input, files, LISTING_RULES)
  if (!plan.ok) throw new ListingError(plan.message, plan.code)
  if (plan.fresh.length) {
    // New photos must be this user's own, unposted uploads (as on create).
    const { data: fresh, error: freshError } = await db()
      .from('misaeng_files')
      .select('path')
      .in('path', plan.fresh)
      .eq('owner_id', uid)
      .is('listing_id', null)
    if (freshError) throw new ListingError(freshError.message, 'SAVE_FAILED', 500)
    if ((fresh?.length ?? 0) !== plan.fresh.length) {
      throw new ListingError('Some photos expired or were not uploaded. Add them again.', 'PHOTO_MISSING')
    }
  }

  const kind = storedKind(input.kind, input.beds)
  const next = {
    kind,
    beds: input.beds ?? null,
    baths: input.baths ?? null,
    rent: input.rent,
    period: input.period ?? 'monthly',
    move_in: input.moveIn || null,
    youtube_id: input.youtubeId || null,
    details_html: cleanDetailsHtml(input.detailsHtml),
    cover_thumb: input.photos[0].thumb,
    broker_fee: input.brokerFee || 0,
  }
  const details = await hasDetailColumns()
  const withUnit = await hasUnitColumn()
  const extra = {
    ...(details ? { rooms: roomsFor(kind, input), building: cleanBuilding(input.building) } : {}),
    ...(withUnit ? { promotion: cleanPromotion(input.promotion) } : {}),
  }
  const now = new Date().toISOString()
  const { data: updated, error } = await db()
    .from('misaeng_listings')
    .update({ ...next, ...extra, ...((await hasEditColumn()) ? { updated_at: now } : {}) } as never)
    .eq('id', id)
    .eq('owner_id', uid)
    .in('status', ['live', 'expired'])
    .select('id')
  if (error) throw new ListingError(error.message, 'SAVE_FAILED', 500)
  if (!updated?.length) throw new ListingError('This listing can no longer be edited (removed or rented).', 'NOT_EDITABLE', 409)

  // Claim the new files and put every kept one in its new place (photo + its thumb share a position).
  for (const file of plan.claim) {
    const { error: claimError } = await db()
      .from('misaeng_files')
      .update({ listing_id: id, purge_after: null, position: file.position } as never)
      .eq('path', file.path)
      .eq('owner_id', uid)
    if (claimError) throw new ListingError(claimError.message, 'SAVE_FAILED', 500)
  }
  if (plan.removed.length) await dropFiles(plan.removed)

  // Audit (best effort, like agent_license_edits): newest first, last 50 edits per listing.
  const before = {
    kind: row.kind, beds: row.beds, baths: row.baths == null ? null : Number(row.baths), rent: row.rent, period: row.period,
    move_in: savedMoveIn, youtube_id: row.youtube_id, details_html: row.details_html, cover_thumb: row.cover_thumb,
    broker_fee: row.broker_fee ?? 0, ...(details ? { rooms: row.rooms ?? null, building: row.building ?? null } : {}),
    ...(withUnit ? { promotion: row.promotion ?? null } : {}),
  }
  const changes = editChanges(before, { ...next, ...extra })
  const order = (list: ListingFile[]) => list.filter((file) => file.role !== 'thumb').map((file) => file.path)
  const orderBefore = order(files)
  const orderAfter = [...input.photos.map((photo) => photo.path), ...(input.floorPlan ? [input.floorPlan] : [])]
  if (plan.fresh.length || plan.removed.length || orderBefore.join('|') !== orderAfter.join('|')) {
    changes.photos = {
      from: { photos: files.filter((file) => file.role === 'photo').length },
      to: { photos: input.photos.length, added: plan.fresh.length, removed: plan.removed.length },
    }
  }
  if (Object.keys(changes).length) await logListingEdit(id, uid, now, changes)
}

/** Files an edit dropped: storage + rows now; if that fails, detached and due for the purge job instead. */
async function dropFiles(paths: string[]) {
  try {
    const { error: removeError } = await db().storage.from(AGENT_LISTINGS_BUCKET).remove(paths)
    if (removeError) throw removeError
    const { error: rowError } = await db().from('misaeng_files').delete().in('path', paths)
    if (rowError) throw rowError
  } catch (error) {
    console.error('Misaeng listing edit file cleanup error:', error)
    await db()
      .from('misaeng_files')
      .update({ listing_id: null, position: null, purge_after: new Date().toISOString() } as never)
      .in('path', paths)
  }
}

async function logListingEdit(id: string, uid: string, at: string, changes: Record<string, unknown>) {
  try {
    const { data } = await db().from('misaeng_settings').select('value').eq('key', EDITS_KEY + id).maybeSingle<{ value: { history?: unknown[] } | null }>()
    const history = Array.isArray(data?.value?.history) ? data.value.history : []
    const { error } = await db()
      .from('misaeng_settings')
      .upsert(
        { key: EDITS_KEY + id, value: { history: [{ at, by: uid, changes }, ...history].slice(0, 50) }, updated_at: at, updated_by: uid.slice(0, 200) } as never,
        { onConflict: 'key' },
      )
    if (error) console.error('Misaeng listing edit log error:', error.message)
  } catch (error) {
    console.error('Misaeng listing edit log error:', error)
  }
}

/**
 * Deletes files whose purge_after has passed (the daily SQL job only marks them): from storage first, then the
 * rows. Called by the internal purge route; at most `batch` files per call.
 */
export async function purgeDueFiles(batch = 500) {
  const { data, error } = await db()
    .from('misaeng_files')
    .select('path')
    .lte('purge_after', new Date().toISOString())
    .limit(batch)
    .returns<{ path: string }[]>()
  if (error) throw new ListingError(error.message, 'PURGE_FAILED', 500)
  const paths = (data ?? []).map((row) => row.path)
  if (!paths.length) return { deleted: 0 }
  const { error: removeError } = await db().storage.from(AGENT_LISTINGS_BUCKET).remove(paths)
  if (removeError) throw new ListingError(removeError.message, 'PURGE_FAILED', 500)
  const { error: rowError } = await db().from('misaeng_files').delete().in('path', paths)
  if (rowError) throw new ListingError(rowError.message, 'PURGE_FAILED', 500)
  return { deleted: paths.length }
}

// MARK: - Misaeng housing feed (agent listings next to Misaeng's own ERP listings)

/** A room listing prices one bedroom; a whole unit is priced by the unit rent row alone (no duplicate room row). */
const KIND_ROOM: Record<string, HousingRoomType | null> = {
  privateRoom: 'regular-bedroom',
  sharedRoom: 'regular-bedroom',
  subletRoom: 'regular-bedroom',
  studio: null,
  apartment: null,
  sublet: null,
}

/** HousingUnitType from beds / baths (the apps and web label these: studio, 1b1b … 4-plus). */
function unitTypeOf(kind: string, beds: number, baths: number): HousingUnitType {
  if (kind === 'studio' || beds < 1) return 'studio'
  if (beds === 1) return '1b1b'
  if (beds === 2) return baths >= 2 ? '2b2b' : '2b1b'
  if (beds === 3) return baths >= 2 ? '3b2b' : '3b1b'
  return '4-plus'
}

function plainDetails(html: string | null) {
  return (html ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .trim()
}

const FILTER_AREAS = new Set<string>(HOUSING_NEIGHBORHOODS)

/**
 * One agent listing in Misaeng's HousingListing shape (id prefixed `agent-`, so it never collides with ERP ids).
 * Area: the neighborhood when it is one of the Housing area chips ("Long Island City", "Upper West Side" …), else the
 * borough, so agent and staff listings land on the same filter chips. The street address and coordinates are never
 * included (the public card shows "neighborhood, borough" only).
 */
function toHousingListing(
  row: ListingRow,
  media: { photos: string[]; floorPlan: string | null },
  extra: { brokerFee: number | null; listedBy: ListingDisclosure | null; premium: boolean },
): HousingListing {
  const room = KIND_ROOM[row.kind] ?? null
  const beds = row.beds ?? (row.kind === 'studio' ? 0 : 1)
  const baths = row.baths == null ? 1 : Number(row.baths)
  const posted = new Date(row.posted_at).getTime()
  // Rooms the agent priced one by one win; otherwise a room listing prices its one bedroom (as before).
  const rooms: HousingRoom[] = row.rooms?.length
    ? row.rooms.filter((r) => r && r.price > 0).map((r) => ({ type: r.type, price: r.price }))
    : room
      ? [{ type: room, price: row.rent }]
      : []
  const building = row.building ?? null
  return {
    id: agentHousingId(row.id),
    city: (row.city as HousingListing['city']) ?? 'nyc',
    property: {
      address: '',
      displayedAddress: [row.neighborhood, row.area].filter(Boolean).join(', ') || row.area,
      buildingName: null,
      area: row.neighborhood && FILTER_AREAS.has(row.neighborhood) ? row.neighborhood : row.area,
      zipcode: row.zip,
      latitude: null,
      longitude: null,
      subway: Array.isArray(row.subway) ? row.subway.filter((line) => typeof line === 'string') : [],
      amenities: building?.amenities ?? [],
      appliances: building?.appliances ?? [],
      includedUtility: building?.includedUtility ?? [],
      partWall: (building?.partWall?.length ? building.partWall : null) as HousingProperty['partWall'],
      amenityFee: building?.amenityFee ?? null,
      incomeRequirements: building?.incomeRequirements ?? null,
    },
    unit: {
      unitNumber: null,
      bedrooms: beds,
      bathrooms: baths,
      price: row.rent,
      availableDate: row.move_in,
      available: true,
      rooms,
      // The agent's lease offer, staff shape: Housing shows N개월 무료 / $X 크레딧 and the Net price
      promotions: row.promotion ? [row.promotion] : [],
      images: media.photos,
      layoutImage: media.floorPlan,
      layoutImages: media.floorPlan ? [media.floorPlan] : [],
      youtubeUrl: row.youtube_id ? `https://www.youtube.com/watch?v=${row.youtube_id}` : null,
      unitType: unitTypeOf(row.kind, beds, baths),
    },
    description: plainDetails(row.details_html),
    roommateWaiting: null,
    contactEmail: extra.listedBy?.email ?? '',
    authorUid: row.owner_id,
    authorEmail: '',
    authorSchoolId: null,
    authorSchoolName: null,
    createdAt: posted,
    updatedAt: posted,
    status: 'open',
    listedBy: extra.listedBy,
    tenantFees: { brokerFee: extra.brokerFee ?? 0 },
    agentListing: { id: row.id, premium: extra.premium, expiresAt: row.expires_at, period: row.period },
  } as HousingListing
}

/** Live agent listings as HousingListings for /api/housing (Premium first). Never throws: no table → []. */
export async function agentHousingListings(city?: string | null): Promise<HousingListing[]> {
  try {
    await promotePremium().catch(() => null)
    let query = db()
      .from('misaeng_listings')
      .select(await listingColumns())
      .eq('status', 'live')
      .gt('expires_at', new Date().toISOString())
      .order('posted_at', { ascending: false })
      .limit(200)
    if (city) query = query.eq('city', city)
    const { data, error } = await query.returns<ListingRow[]>()
    if (error || !data?.length) return []
    const enriched = await withBroker(data.map((row) => toPublic(row, null)), data, null)
    const { data: files } = await db()
      .from('misaeng_files')
      .select('path, role, position, listing_id')
      .in('listing_id', data.map((row) => row.id))
      .in('role', ['photo', 'floor_plan'])
      .order('position', { ascending: true })
      .returns<{ path: string; role: string; position: number | null; listing_id: string }[]>()
    const photos = new Map<string, string[]>()
    const floorPlans = new Map<string, string>()
    for (const file of files ?? []) {
      if (file.role === 'floor_plan') {
        floorPlans.set(file.listing_id, publicFileUrl(file.path)!)
        continue
      }
      const list = photos.get(file.listing_id) ?? []
      list.push(publicFileUrl(file.path)!)
      photos.set(file.listing_id, list)
    }
    const out = data.map((row, index) =>
      toHousingListing(row, {
        photos: photos.get(row.id) ?? [publicFileUrl(row.cover_thumb)].filter((u): u is string => Boolean(u)),
        floorPlan: floorPlans.get(row.id) ?? null,
      }, {
        brokerFee: enriched[index].brokerFee ?? 0,
        listedBy: enriched[index].listedBy ?? null,
        premium: Boolean(enriched[index].premium),
      }),
    )
    return [...out.filter((l) => l.agentListing?.premium), ...out.filter((l) => !l.agentListing?.premium)]
  } catch (error) {
    console.error('Agent housing listings error:', error)
    return []
  }
}

/** The Housing id of an agent listing (feed, /api/housing/[id], reports): `agent-<misaeng_listings uuid>`. */
export const agentHousingId = (listingId: string) => `agent-${listingId}`

/** Where an agent listing stands, for its owner's detail view (agentListing.status). */
export type AgentListingState = 'live' | 'expired' | 'rented' | 'removed'

/**
 * One agent listing for /api/housing/[id] (`agent-<uuid>`). Everyone: live and still shown (expires_at in the future)
 * only. Its owner (owner 11-28: tapping a card in 내 리스팅 / 만료된 리스팅): also expired / rented / removed ones —
 * the same JSON plus agentListing.status + mine, and status 'closed' while it isn't shown. Deleted / archived: nobody.
 */
export async function agentHousingListing(id: string, viewer: string | null = null): Promise<HousingListing | null> {
  const uuid = id.replace(/^agent-/, '')
  if (!/^[0-9a-f-]{36}$/i.test(uuid)) return null
  const listing = await getListing(uuid, viewer).catch(() => null)
  if (!listing) return null
  const { data: row } = await db().from('misaeng_listings').select(await listingColumns()).eq('id', uuid).maybeSingle<ListingRow>()
  if (!row) return null
  const mine = Boolean(viewer && row.owner_id === viewer)
  const shown = row.status === 'live' && new Date(row.expires_at).getTime() > Date.now()
  if (!shown && !mine) return null
  let state: AgentListingState = shown ? 'live' : row.status === 'removed' ? 'removed' : 'expired'
  if (row.status === 'removed') {
    const { data: why } = await db().from('misaeng_listings').select('removed_reason').eq('id', uuid).maybeSingle<{ removed_reason: string | null }>()
    if (why?.removed_reason === 'rented') state = 'rented'
  }
  const out = toHousingListing(row, { photos: listing.photos.map((photo) => photo.url), floorPlan: listing.floorPlanUrl }, {
    brokerFee: listing.brokerFee ?? 0,
    listedBy: listing.listedBy ?? null,
    premium: Boolean(listing.premium),
  })
  if (!mine) return out
  return {
    ...out,
    status: shown ? 'open' : 'closed',
    agentListing: { ...out.agentListing!, status: state, mine: true },
  }
}

const REPORT_REASONS = ['scam', 'wrong_info', 'unavailable', 'discrimination', 'fee', 'other'] as const

/** A member reports an agent listing (one report per member per listing); staff see them in the ERP. */
export async function reportListing(input: { id: string; uid: string; reason: string; note?: string | null }) {
  const uuid = input.id.replace(/^agent-/, '')
  if (!(REPORT_REASONS as readonly string[]).includes(input.reason)) throw new ListingError('Pick a reason.', 'INVALID')
  const { error } = await db()
    .from('misaeng_listing_reports')
    .insert({ listing_id: uuid, reporter: input.uid, reason: input.reason, note: input.note?.slice(0, 500) || null } as never)
  if (error?.code === '23505') return { already: true }
  // Unknown listing id (foreign key): 404, not a server error.
  if (error?.code === '23503') throw new ListingError('Listing not found.', 'NOT_FOUND', 404)
  if (error) throw new ListingError(error.message, 'SAVE_FAILED', 500)
  const { data: row } = await db().from('misaeng_listings').select('reports').eq('id', uuid).maybeSingle<{ reports: number }>()
  await db().from('misaeng_listings').update({ reports: (row?.reports ?? 0) + 1 } as never).eq('id', uuid)
  return { already: false }
}

/** ERP: open reports, newest first. */
export async function listListingReports(limit = 200) {
  const { data, error } = await db()
    .from('misaeng_listing_reports')
    .select('id, listing_id, reporter, reason, note, created_at, closed_at')
    .is('closed_at', null)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) return []
  return data ?? []
}

/** ERP: close a report; `remove` also takes the listing down (status 'removed', reason 'report'). */
export async function closeListingReport(input: { id: string; by: string; remove: boolean }) {
  const { data, error } = await db()
    .from('misaeng_listing_reports')
    .update({ closed_at: new Date().toISOString(), closed_by: input.by.slice(0, 200) } as never)
    .eq('id', input.id)
    .select('listing_id')
    .maybeSingle<{ listing_id: string }>()
  if (error) throw new ListingError(error.message, 'SAVE_FAILED', 500)
  if (data && input.remove) {
    await db()
      .from('misaeng_listings')
      .update({ status: 'removed', removed_at: new Date().toISOString(), removed_reason: 'report' } as never)
      .eq('id', data.listing_id)
  }
  return { ok: true }
}
