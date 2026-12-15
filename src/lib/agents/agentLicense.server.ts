import { randomUUID } from 'node:crypto'

import { getSupabaseServiceClient } from '@lib/supabase/server'
import { getSupabaseProfile } from '@lib/supabase/profile.server'
import { notifyUsers } from '@lib/push/notify.server'
import { sendStaffPush, SUPER_ADMIN_EMAIL } from '@lib/support/staffPush.server'
import { BRAND_CONFIG } from '@lib/brand'

import { agentDisplayName, normalizePreferredName } from './agentDisplayName'

/**
 * Misaeng "Licensed Agent" accounts for New York real-estate agents (owner 2026-11-26, ported from Ellieo). Table
 * misaeng_agent_licenses and the private bucket misaeng-agent-licenses come from supabase/agent_accounts.sql.
 * Approval is per app: Ellieo's approvals (ellieo_agent_licenses) never count here, and the other way round.
 *
 *   member: GET status / POST an application (fields + three JPEGs: license or pocket card, government ID, selfie)
 *           after agreeing to the ID / face image notice (manual review only, no face templates, deleted 30 days
 *           after the decision)
 *   staff (ERP Misaeng → Licensed Agents, through /api/internal/agents/agent-licenses): list, 60-second photo
 *           links, approve with the expiration date, reject with an internal reason (never sent to the member) → push + in-app notice; edit the display
 *           details (holder name, brokerage, contact, license type) of a pending or approved agent (owner 11-26)
 *
 * Business contact (owner 11-26): both a phone and an email are required (NY 175.25 wants contact details on every
 * listing). They live in contact_phone / contact_email (supabase/agent_contact_split.sql); `contact` keeps
 * "phone · email" for older app builds. Before that SQL has run, only `contact` is written and the two are read back
 * from it (see hasSplitColumns).
 *
 * In-house agents (misaeng_in_house active, e.g. @misaeng.com) always list under the configured brokerage
 * (misaeng_settings 'brokerage' → Fact Real Estate): the application, the approval and staff edits store that name,
 * and the listing disclosure (listings.server.ts) shows it whatever the row says.
 *
 * Profile photo (owner 11-28): profile_photo_path (supabase/agent_profile_photo.sql) is a PUBLIC photo in the listing
 * bucket (agents/<uid>/profile-<ms>.jpg) that the agent sets themselves and that the listing disclosure shows. It is
 * not one of the three private verification photos. Before that SQL has run the photo just reads as absent.
 *
 * Preferred name (owner 12-15): preferred_name (supabase/agent_preferred_name.sql) is the name the agent goes by
 * ("Simon"); every public place shows agentDisplayName(holder_name, preferred_name) → "Seunghoon (Simon) Lee", the
 * license name kept for NY 175.25. The agent sets it on their profile (agentContact.server.ts), staff in the ERP.
 * Before that SQL has run it reads as absent and saving it answers 503 SETUP_REQUIRED.
 *
 * Status: none → pending → approved | rejected; an approved license past expires_on reads as "expired" (badge hidden,
 * the member applies again). Only `approved` and not expired counts as a Licensed Agent.
 */

export const AGENT_LICENSE_BUCKET = 'misaeng-agent-licenses'
const TABLE = 'misaeng_agent_licenses'
const PHOTO_MAX_BYTES = 5 * 1024 * 1024
export const PHOTO_KEEP_DAYS = 30
/** Consent text version the app shows before the photos (bump when the wording changes). */
export const PHOTO_CONSENT_VERSION = '2026-11-26'
export const LICENSE_TYPES = ['salesperson', 'associate_broker', 'broker'] as const
export type LicenseType = (typeof LICENSE_TYPES)[number]
/** "Licensed Real Estate Salesperson" etc. — the words NY advertising rules expect next to the agent's name. */
export function licenseTypeLabel(type: string | null | undefined) {
  if (type === 'broker') return 'Licensed Real Estate Broker'
  if (type === 'associate_broker') return 'Licensed Associate Real Estate Broker'
  return 'Licensed Real Estate Salesperson'
}
export type AgentPhotoKind = 'license' | 'id' | 'selfie'
const PHOTO_COLUMN: Record<AgentPhotoKind, 'photo_path' | 'id_photo_path' | 'selfie_path'> = {
  license: 'photo_path',
  id: 'id_photo_path',
  selfie: 'selfie_path',
}
export type AgentStatus = 'none' | 'pending' | 'approved' | 'rejected' | 'expired'

export class AgentLicenseError extends Error {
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

type Row = {
  id: string
  user_id: string
  license_number: string
  license_type: string | null
  holder_name: string
  brokerage: string
  contact: string
  /** supabase/agent_contact_split.sql; missing before it runs (then read from `contact`). */
  contact_email?: string | null
  contact_phone?: string | null
  applicant_expires_on: string | null
  photo_path: string | null
  id_photo_path: string | null
  selfie_path: string | null
  /** supabase/agent_profile_photo.sql; missing before it runs. Public bucket path. */
  profile_photo_path?: string | null
  /** supabase/agent_preferred_name.sql; missing before it runs. "Simon" → shown as "Seunghoon (Simon) Lee". */
  preferred_name?: string | null
  status: 'pending' | 'approved' | 'rejected'
  expires_on: string | null
  reject_reason: string | null
  reviewed_by: string | null
  reviewed_at: string | null
  created_at: string
}

const BASE_COLUMNS =
  'id, user_id, license_number, license_type, holder_name, brokerage, contact, applicant_expires_on, photo_path, id_photo_path, selfie_path, status, expires_on, reject_reason, reviewed_by, reviewed_at, created_at'
const SPLIT_COLUMNS = 'contact_email, contact_phone'

/**
 * Has supabase/agent_contact_split.sql run (contact_email / contact_phone exist)? A yes is kept for the process; a no
 * is checked again after a minute, so the server starts using the columns soon after the SQL runs, without a restart.
 */
let splitColumns: { ok: boolean; at: number } | null = null
async function hasSplitColumns() {
  if (splitColumns && (splitColumns.ok || Date.now() - splitColumns.at < 60_000)) return splitColumns.ok
  const { error } = await db().from(TABLE).select(SPLIT_COLUMNS).limit(1)
  // Only a missing column (42703 / PostgREST schema cache) means "not yet"; other errors are not cached.
  const missing = Boolean(error && (error.code === '42703' || error.code === 'PGRST204' || /column|schema cache/i.test(error.message ?? '')))
  if (error && !missing) return false
  splitColumns = { ok: !error, at: Date.now() }
  return splitColumns.ok
}

/** Has supabase/agent_profile_photo.sql run (profile_photo_path exists)? Same caching as hasSplitColumns. */
let photoColumn: { ok: boolean; at: number } | null = null
export async function hasProfilePhotoColumn() {
  if (photoColumn && (photoColumn.ok || Date.now() - photoColumn.at < 60_000)) return photoColumn.ok
  const { error } = await db().from(TABLE).select('profile_photo_path').limit(1)
  const missing = Boolean(error && (error.code === '42703' || error.code === 'PGRST204' || /column|schema cache/i.test(error.message ?? '')))
  if (error && !missing) return false
  photoColumn = { ok: !error, at: Date.now() }
  return photoColumn.ok
}

/** Has supabase/agent_preferred_name.sql run (preferred_name exists)? Same caching as hasSplitColumns. */
let preferredColumn: { ok: boolean; at: number } | null = null
export async function hasPreferredNameColumn() {
  if (preferredColumn && (preferredColumn.ok || Date.now() - preferredColumn.at < 60_000)) return preferredColumn.ok
  const { error } = await db().from(TABLE).select('preferred_name').limit(1)
  const missing = Boolean(error && (error.code === '42703' || error.code === 'PGRST204' || /column|schema cache/i.test(error.message ?? '')))
  if (error && !missing) return false
  preferredColumn = { ok: !error, at: Date.now() }
  return preferredColumn.ok
}

async function columns() {
  const [split, photo, preferred] = await Promise.all([hasSplitColumns(), hasProfilePhotoColumn(), hasPreferredNameColumn()])
  return [BASE_COLUMNS, split ? SPLIT_COLUMNS : '', photo ? 'profile_photo_path' : '', preferred ? 'preferred_name' : '']
    .filter(Boolean)
    .join(', ')
}

/**
 * The public listing-photo bucket (listings.server.ts AGENT_LISTINGS_BUCKET; repeated here so the two files don't
 * import each other) holds the agents' profile photos under agents/<uid>/.
 */
const PROFILE_PHOTO_BUCKET = 'misaeng-agent-listings'
const PROFILE_PHOTO_MAX_BYTES = 3 * 1024 * 1024

export function agentProfilePhotoUrl(path: string | null | undefined) {
  if (!path) return null
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '')
  return base ? `${base}/storage/v1/object/public/${PROFILE_PHOTO_BUCKET}/${path}` : null
}

/** Table not there yet (SQL not run): read as "never applied". */
function missingTable(error: { code?: string; message?: string } | null) {
  return Boolean(error && (error.code === '42P01' || error.code === 'PGRST205' || /does not exist|schema cache/i.test(error.message ?? '')))
}

/** yyyy-mm-dd in New York (a license is good through its expiration day). */
function todayNY() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date())
}

function statusOf(row: Row | null): AgentStatus {
  if (!row) return 'none'
  if (row.status === 'approved') return row.expires_on && row.expires_on >= todayNY() ? 'approved' : 'expired'
  return row.status
}

/** What the member's app sees. */
function toMember(row: Row | null) {
  const status = statusOf(row)
  return {
    status,
    brokerage: row?.brokerage ?? null,
    /** The name on the license (legal; the status page shows it). */
    holderName: row?.holder_name ?? null,
    /** The name the agent goes by ("Simon"), or null. */
    preferredName: row?.preferred_name ?? null,
    /** What listings show: "Seunghoon (Simon) Lee" (= holderName without a preferred name). */
    displayName: row ? agentDisplayName(row.holder_name, row.preferred_name) || null : null,
    licenseNumber: row?.license_number ?? null,
    licenseType: row?.license_type ?? null,
    /** "phone · email" (older app builds show this one line). */
    contact: row?.contact ?? null,
    contactEmail: row ? contactOf(row).email : null,
    contactPhone: row ? contactOf(row).phone : null,
    /** yyyy-mm-dd; approved / expired only. */
    expiresOn: status === 'approved' || status === 'expired' ? row?.expires_on ?? null : null,
    /** Always null: the staff's reject reason stays internal (members are told to email info@misaeng.com). Kept for older builds. */
    rejectReason: null,
    appliedAt: row?.created_at ?? null,
    /** The agent's public profile photo (listing disclosure), or null. */
    profilePhotoUrl: agentProfilePhotoUrl(row?.profile_photo_path),
  }
}

export type AgentLicenseState = ReturnType<typeof toMember>

async function latestRow(uid: string): Promise<Row | null> {
  const { data, error } = await db()
    .from(TABLE)
    .select(await columns())
    .eq('user_id', uid)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle<Row>()
  if (missingTable(error)) return null
  if (error) throw new AgentLicenseError(error.message, 'LOAD_FAILED', 500)
  return data
}

export async function agentLicenseState(uid: string) {
  return toMember(await latestRow(uid))
}

/** Never throws: for /api/app/me and listings (a missing table means "none"). */
export async function agentLicenseStateSafe(uid: string): Promise<AgentLicenseState> {
  try {
    return await agentLicenseState(uid)
  } catch (error) {
    console.error('Misaeng agent license status error:', error)
    return toMember(null)
  }
}

/** The member's approved, unexpired license (brokered listings need it), else null. */
export async function activeLicense(uid: string) {
  const row = await latestRow(uid)
  return statusOf(row) === 'approved' ? row : null
}

/** Licensed Agent badge for many owners at once (listing board). Missing table → nobody. */
export async function licensedOwners(uids: string[]) {
  const out = new Map<
    string,
    {
      brokerage: string
      holderName: string
      /** "Seunghoon (Simon) Lee": what the listing shows. */
      displayName: string
      licenseType: string | null
      phone: string | null
      email: string | null
      inHouse: boolean
      photoUrl: string | null
    }
  >()
  if (uids.length === 0) return out
  const [split, photo, preferred] = await Promise.all([hasSplitColumns(), hasProfilePhotoColumn(), hasPreferredNameColumn()])
  const { data, error } = await db()
    .from(TABLE)
    .select(
      `user_id, brokerage, holder_name, license_type, contact, expires_on${split ? `, ${SPLIT_COLUMNS}` : ''}${photo ? ', profile_photo_path' : ''}${preferred ? ', preferred_name' : ''}`,
    )
    .in('user_id', [...new Set(uids)].slice(0, 200))
    .eq('status', 'approved')
    .gte('expires_on', todayNY())
    // A member with several approved rows (re-applied / renewed): the newest is set last and wins, the same row the
    // agent's own profile shows and edits (latestRow). Unordered, an older row's phone showed on listings (12-15).
    .order('created_at', { ascending: true })
    .returns<
      (Pick<
        Row,
        | 'user_id'
        | 'brokerage'
        | 'holder_name'
        | 'license_type'
        | 'contact'
        | 'contact_email'
        | 'contact_phone'
        | 'profile_photo_path'
        | 'preferred_name'
      > & {
        expires_on: string
      })[]
    >()
  if (error) return out
  const inHouse = await activeInHouse((data ?? []).map((row) => row.user_id))
  for (const row of data ?? []) {
    out.set(row.user_id, {
      brokerage: row.brokerage,
      holderName: row.holder_name,
      displayName: agentDisplayName(row.holder_name, row.preferred_name) || row.holder_name,
      licenseType: row.license_type,
      ...contactOf(row),
      inHouse: inHouse.has(row.user_id),
      photoUrl: agentProfilePhotoUrl(row.profile_photo_path),
    })
  }
  return out
}

// MARK: - In-house brokerage

/**
 * Active in-house members among these uids, from misaeng_in_house only (cheap, for the listing board). A qualifying
 * member is put in that table the first time isInHouse() sees them, which the application and approval below do.
 */
async function activeInHouse(uids: string[]) {
  const out = new Set<string>()
  if (uids.length === 0) return out
  const { data, error } = await db()
    .from('misaeng_in_house')
    .select('user_id')
    .in('user_id', [...new Set(uids)].slice(0, 200))
    .eq('status', 'active')
    .returns<{ user_id: string }[]>()
  if (error) return out
  for (const row of data ?? []) out.add(row.user_id)
  return out
}

/** The business email on the member's approved license (lower case), or null. */
export async function activeLicenseEmail(uid: string) {
  const row = await activeLicense(uid)
  return row ? normalizeAgentEmail(contactOf(row).email) : null
}

/**
 * Display name ("Seunghoon (Simon) Lee", owner 2026-12-15), profile photo and business phone of approved agents by business email (the ERP names a Misaeng listing's agent by
 * email only): a Misaeng listing shows its agent's photo (owner 2026-12-09) and the phone the agent keeps on their
 * Misaeng profile, not the copy saved when the listing was published (owner 2026-12-15). Newest row per email wins.
 * Never throws.
 */
export async function agentProfilesByEmail(
  emails: string[],
): Promise<Map<string, AgentProfileByEmail>> {
  const out = new Map<string, AgentProfileByEmail>()
  const wanted = new Set(emails.map(normalizeAgentEmail).filter((e): e is string => Boolean(e)))
  if (!wanted.size) return out
  try {
    const [split, photo, preferred] = await Promise.all([hasSplitColumns(), hasProfilePhotoColumn(), hasPreferredNameColumn()])
    const { data, error } = await db()
      .from(TABLE)
      .select(`user_id, holder_name, contact${photo ? ', profile_photo_path' : ''}${split ? `, ${SPLIT_COLUMNS}` : ''}${preferred ? ', preferred_name' : ''}`)
      .eq('status', 'approved')
      .gte('expires_on', todayNY())
      .order('created_at', { ascending: false })
    if (error) return out
    type ProfileRow = Pick<Row, 'user_id' | 'holder_name' | 'contact' | 'contact_email' | 'contact_phone' | 'profile_photo_path' | 'preferred_name'>
    const rows = (data ?? []) as unknown as ProfileRow[]
    // The ERP names the agent by their staff email = their sign-in email, which may differ from the business email on
    // the license (owner 12-15: simon@misaeng.com signs in, simon@factrealestate.com is shown): match either.
    const logins = await accountEmails(rows.map((row) => row.user_id))
    for (const row of rows) {
      const { email, phone } = contactOf(row)
      const profile = {
        photoUrl: agentProfilePhotoUrl(row.profile_photo_path ?? null),
        phone,
        email: normalizeAgentEmail(email),
        displayName: agentDisplayName(row.holder_name, row.preferred_name) || null,
      }
      for (const key of [normalizeAgentEmail(email), logins.get(row.user_id) ?? null]) {
        if (key && wanted.has(key) && !out.has(key)) out.set(key, profile)
      }
    }
  } catch {
    // The listing's own copy rather than no listing
  }
  return out
}

export type AgentProfileByEmail = {
  photoUrl: string | null
  phone: string | null
  /** The business email on the license (shown on listings) */
  email: string | null
  displayName: string | null
}

/** Sign-in emails (auth_accounts, lower case) of these members; empty when the table can't be read. */
async function accountEmails(uids: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  const ids = [...new Set(uids.filter(Boolean))].slice(0, 200)
  if (!ids.length) return out
  const { data, error } = await db()
    .from('auth_accounts')
    .select('uid, email')
    .in('uid', ids)
    .returns<{ uid: string; email: string | null }[]>()
  if (error) return out
  for (const row of data ?? []) {
    const email = normalizeAgentEmail(row.email ?? '')
    if (email) out.set(row.uid, email)
  }
  return out
}

/** Emails a Misaeng (ERP) listing may name this agent by: the license's business email and the sign-in email. */
export async function agentListingEmails(uid: string): Promise<string[]> {
  const row = await activeLicense(uid)
  if (!row) return []
  const business = normalizeAgentEmail(contactOf(row).email)
  const login = (await accountEmails([uid])).get(uid) ?? null
  return [...new Set([business, login].filter((e): e is string => Boolean(e)))]
}

/** Is this member in-house right now (adds a qualifying member, see inHouse.server.ts)? Never throws. */
export async function isInHouseAgent(uid: string) {
  const { isInHouse } = await import('./inHouse.server')
  return isInHouse(uid).catch(() => false)
}

/** The configured brokerage name (misaeng_settings 'brokerage' → Fact Real Estate). */
export async function inHouseBrokerageName() {
  const { getBrokerageSettings } = await import('./brokerage.server')
  return (await getBrokerageSettings()).name
}

export type AgentApplication = {
  licenseNumber: string
  /** salesperson | associate_broker | broker (optional; staff confirm it against NY DOS). */
  licenseType?: string | null
  /** The member agreed to the ID / face image notice (required). */
  photoConsent?: boolean
  holderName: string
  brokerage: string
  /** Business email + phone, both required (owner 11-26). */
  contactEmail?: string | null
  contactPhone?: string | null
  /** Older app builds: one business phone or email (used only when both fields above are empty). */
  contact?: string | null
  /** yyyy-mm-dd, optional. */
  expiresOn?: string | null
}

const clean = (value: unknown) => String(value ?? '').trim().replace(/\s+/g, ' ')

function validate(input: AgentApplication, forcedBrokerage: string | null = null) {
  const fail = (message: string) => {
    throw new AgentLicenseError(message, 'INVALID')
  }
  const number = clean(input.licenseNumber).toUpperCase().replace(/\s/g, '')
  if (!/^[A-Z0-9-]{4,20}$/.test(number)) fail('Enter your U.S. real estate license number (letters and numbers, as on the license).')
  const holderName = clean(input.holderName)
  if (holderName.length < 2 || holderName.length > 80) fail('Enter your full name as it appears on the license.')
  const brokerage = forcedBrokerage ?? clean(input.brokerage)
  if (brokerage.length < 2 || brokerage.length > 80) fail('Enter your brokerage name.')
  const contact = contactInput(input)
  const expiresOn = input.expiresOn ? clean(input.expiresOn) : null
  if (expiresOn && (!/^\d{4}-\d{2}-\d{2}$/.test(expiresOn) || Number.isNaN(Date.parse(expiresOn)))) {
    fail('Expiration date is not valid.')
  }
  if (expiresOn && expiresOn < todayNY()) fail('This license has expired. Renew it first.')
  const licenseType = input.licenseType ? clean(input.licenseType) : null
  if (licenseType && !(LICENSE_TYPES as readonly string[]).includes(licenseType)) fail('Pick a license type.')
  if (!input.photoConsent) {
    throw new AgentLicenseError('Agree to the ID and selfie notice to continue.', 'CONSENT_REQUIRED')
  }
  return { number, holderName, brokerage, contact, expiresOn, licenseType }
}

// MARK: - Business contact (phone + email)

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const EMAIL_MAX = 90
const PHONE_MAX = 25

/** Lower-cased business email, or null when it is not one. */
export function normalizeAgentEmail(value: unknown) {
  const email = clean(value).toLowerCase()
  return email.length <= EMAIL_MAX && EMAIL_RE.test(email) ? email : null
}

/** US numbers as "(212) 555-0123" (a leading 1 dropped); other 10–15 digit numbers as typed. Null when not a phone. */
export function normalizeAgentPhone(value: unknown) {
  const phone = clean(value)
  if (!/^[+\d\s().-]+$/.test(phone)) return null
  let digits = phone.replace(/\D/g, '')
  if (digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1)
  if (digits.length === 10) return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`
  return digits.length >= 10 && digits.length <= 15 && phone.length <= PHONE_MAX ? phone : null
}

/** The `contact` column (5–120 characters): "phone · email", or the one there is. */
function joinContact(phone: string | null, email: string | null) {
  return [phone, email].filter(Boolean).join(' · ')
}

/** Phone and email of a row: the split columns when set, else read out of `contact` ("phone · email" or one of them). */
export function contactOf(row: Pick<Row, 'contact' | 'contact_email' | 'contact_phone'>) {
  const parts = (row.contact ?? '').split('·').map((part) => part.trim()).filter(Boolean)
  return {
    phone: row.contact_phone || parts.map(normalizeAgentPhone).find(Boolean) || null,
    email: row.contact_email || parts.map(normalizeAgentEmail).find(Boolean) || null,
  }
}

/**
 * Both business email and phone, required; codes CONTACT_EMAIL_REQUIRED / CONTACT_EMAIL_INVALID /
 * CONTACT_PHONE_REQUIRED / CONTACT_PHONE_INVALID. An older build sends only `contact` (a phone or an email): taken
 * as before.
 */
function contactInput(input: Pick<AgentApplication, 'contactEmail' | 'contactPhone' | 'contact'>) {
  const rawEmail = clean(input.contactEmail)
  const rawPhone = clean(input.contactPhone)
  const legacy = clean(input.contact)
  if (!rawEmail && !rawPhone && legacy) {
    const phone = normalizeAgentPhone(legacy)
    const email = phone ? null : normalizeAgentEmail(legacy)
    if (!phone && !email) throw new AgentLicenseError('Enter a business phone number or email.', 'INVALID')
    return { phone, email, contact: joinContact(phone, email) }
  }
  if (!rawEmail) throw new AgentLicenseError('Enter your business email.', 'CONTACT_EMAIL_REQUIRED')
  const email = normalizeAgentEmail(rawEmail)
  if (!email) throw new AgentLicenseError('Enter a valid business email (name@company.com).', 'CONTACT_EMAIL_INVALID')
  if (!rawPhone) throw new AgentLicenseError('Enter your business phone number.', 'CONTACT_PHONE_REQUIRED')
  const phone = normalizeAgentPhone(rawPhone)
  if (!phone) throw new AgentLicenseError('Enter a business phone number with at least 10 digits.', 'CONTACT_PHONE_INVALID')
  return { phone, email, contact: joinContact(phone, email) }
}

function isJpeg(bytes: Uint8Array) {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
}

function safeFolder(uid: string) {
  return uid.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 80) || 'user'
}

async function readJpeg(file: File | null, missing: string) {
  if (!file) throw new AgentLicenseError(missing, 'PHOTO_REQUIRED')
  if (file.size > PHOTO_MAX_BYTES) throw new AgentLicenseError('Photo is too large (max 5 MB).', 'FILE_TOO_LARGE', 413)
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (!isJpeg(bytes)) throw new AgentLicenseError('Photos must be JPEG.', 'FILE_TYPE')
  return bytes
}

/**
 * New application (after none, rejected or expired). The three photos go to the private bucket first; a failed
 * insert removes them again.
 */
export async function applyAgentLicense(
  uid: string,
  input: AgentApplication,
  photos: { license: File | null; id: File | null; selfie: File | null },
) {
  // In-house agents list under the configured brokerage, whatever they typed.
  const fields = validate(input, (await isInHouseAgent(uid)) ? (await inHouseBrokerageName()).slice(0, 80) : null)
  const files = {
    license: await readJpeg(photos.license, 'Add a photo of your license or pocket card.'),
    id: await readJpeg(photos.id, 'Add a photo of your government ID.'),
    selfie: await readJpeg(photos.selfie, 'Take a selfie.'),
  }

  const previous = await latestRow(uid)
  const current = statusOf(previous)
  if (current === 'pending') throw new AgentLicenseError('Your application is already in review.', 'ALREADY_PENDING', 409)
  if (current === 'approved') throw new AgentLicenseError('You are already a verified Licensed Agent.', 'ALREADY_APPROVED', 409)

  const folder = safeFolder(uid)
  const paths = {
    license: `${folder}/${randomUUID()}-license.jpg`,
    id: `${folder}/${randomUUID()}-id.jpg`,
    selfie: `${folder}/${randomUUID()}-selfie.jpg`,
  }
  const uploaded: string[] = []
  const cleanup = () => (uploaded.length ? db().storage.from(AGENT_LICENSE_BUCKET).remove(uploaded) : null)
  for (const kind of ['license', 'id', 'selfie'] as const) {
    const { error } = await db()
      .storage.from(AGENT_LICENSE_BUCKET)
      .upload(paths[kind], files[kind], { contentType: 'image/jpeg', upsert: false })
    if (error) {
      await cleanup()
      throw new AgentLicenseError(`Upload failed: ${error.message}`, 'UPLOAD_FAILED', 500)
    }
    uploaded.push(paths[kind])
  }

  const { data, error } = await db()
    .from(TABLE)
    .insert({
      user_id: uid,
      license_number: fields.number,
      license_type: fields.licenseType,
      holder_name: fields.holderName,
      brokerage: fields.brokerage,
      contact: fields.contact.contact,
      ...((await hasSplitColumns()) ? { contact_email: fields.contact.email, contact_phone: fields.contact.phone } : {}),
      applicant_expires_on: fields.expiresOn,
      photo_path: paths.license,
      id_photo_path: paths.id,
      selfie_path: paths.selfie,
      consent_at: new Date().toISOString(),
      consent_version: PHOTO_CONSENT_VERSION,
      // The public profile photo carries over to a new application (renewal after expiry, a new try after a reject).
      ...(previous?.profile_photo_path ? { profile_photo_path: previous.profile_photo_path } : {}),
    } as never)
    .select(await columns())
    .single<Row>()
  if (error || !data) {
    await cleanup()
    if (error?.code === '23505') throw new AgentLicenseError('Your application is already in review.', 'ALREADY_PENDING', 409)
    if (missingTable(error)) throw new AgentLicenseError('Agent verification is not set up yet.', 'SETUP_REQUIRED', 503)
    throw new AgentLicenseError(error?.message ?? 'Save failed', 'SAVE_FAILED', 500)
  }
  alertNewAgentApplication(uid, fields)
  return toMember(data)
}

const LICENSE_TYPE_LABELS: Record<string, string> = {
  salesperson: 'Salesperson',
  associate_broker: 'Associate Broker',
  broker: 'Broker',
}

/**
 * New agent application → push in the Misaeng ERP app to the Super Admin only (like sign-ups and workplace requests;
 * owner 11-27). Tap → Misaeng › Users, that member. English like every staff-app text. Never throws.
 */
function alertNewAgentApplication(
  uid: string,
  fields: { holderName: string; brokerage: string; number: string; licenseType: string | null },
) {
  void sendStaffPush([SUPER_ADMIN_EMAIL], {
    title: 'Agent verification request',
    subtitle: [BRAND_CONFIG.name, fields.licenseType ? LICENSE_TYPE_LABELS[fields.licenseType] ?? '' : '']
      .filter(Boolean)
      .join(' · '),
    body: `${fields.holderName} · ${fields.brokerage} · #${fields.number}`,
    threadId: 'agent-verification',
    data: { type: 'agent_license', uid },
  }).catch((error) => console.error('[agent application alert]', error))
}

// MARK: - Profile photo (public, shown on the agent's listings)

/**
 * The approved agent sets their profile photo (JPEG the app shrank to ≤1024 px): stored in the public listing bucket
 * at agents/<uid>/profile-<ms>.jpg, then the previous file is removed (best effort). Only an approved, unexpired
 * agent (403 NOT_AGENT); 503 SETUP_REQUIRED before supabase/agent_profile_photo.sql has run.
 */
export async function setAgentProfilePhoto(uid: string, file: File | null) {
  if (!file) throw new AgentLicenseError('Choose a photo.', 'PHOTO_REQUIRED')
  if (file.size > PROFILE_PHOTO_MAX_BYTES) throw new AgentLicenseError('Photo is too large (max 3 MB).', 'FILE_TOO_LARGE', 413)
  const bytes = await readJpeg(file, 'Choose a photo.')
  const license = await activeLicense(uid)
  if (!license) throw new AgentLicenseError('Only verified Licensed Agents can set a profile photo.', 'NOT_AGENT', 403)
  if (!(await hasProfilePhotoColumn())) {
    throw new AgentLicenseError('Profile photos are not set up yet.', 'SETUP_REQUIRED', 503)
  }

  const path = `agents/${safeFolder(uid)}/profile-${Date.now()}.jpg`
  const { error: uploadError } = await db()
    .storage.from(PROFILE_PHOTO_BUCKET)
    .upload(path, bytes, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false })
  if (uploadError) throw new AgentLicenseError(`Upload failed: ${uploadError.message}`, 'UPLOAD_FAILED', 500)

  const { error } = await db()
    .from(TABLE)
    .update({ profile_photo_path: path, updated_at: new Date().toISOString() } as never)
    .eq('id', license.id)
  if (error) {
    await db().storage.from(PROFILE_PHOTO_BUCKET).remove([path])
    throw new AgentLicenseError(error.message, 'SAVE_FAILED', 500)
  }
  await removeOldProfilePhotos(uid, path)
  return { profilePhotoUrl: agentProfilePhotoUrl(path) }
}

/** Removes the photo from every license row of the member (and the files). Never fails when there is none. */
export async function clearAgentProfilePhoto(uid: string) {
  if (!(await hasProfilePhotoColumn())) return { profilePhotoUrl: null }
  const { error } = await db()
    .from(TABLE)
    .update({ profile_photo_path: null, updated_at: new Date().toISOString() } as never)
    .eq('user_id', uid)
    .not('profile_photo_path', 'is', null)
  if (missingTable(error)) return { profilePhotoUrl: null }
  if (error) throw new AgentLicenseError(error.message, 'SAVE_FAILED', 500)
  await removeOldProfilePhotos(uid, null)
  return { profilePhotoUrl: null }
}

/**
 * Best effort: deletes the member's profile files except `keep`, and points older license rows (kept from earlier
 * applications) at the new photo, so no row refers to a deleted file.
 */
async function removeOldProfilePhotos(uid: string, keep: string | null) {
  try {
    const folder = `agents/${safeFolder(uid)}`
    if (keep) {
      await db()
        .from(TABLE)
        .update({ profile_photo_path: keep } as never)
        .eq('user_id', uid)
        .not('profile_photo_path', 'is', null)
        .neq('profile_photo_path', keep)
    }
    const { data } = await db().storage.from(PROFILE_PHOTO_BUCKET).list(folder, { limit: 100 })
    const stale = (data ?? [])
      .map((item) => `${folder}/${item.name}`)
      .filter((path) => path !== keep && /\/profile-\d+\.jpg$/.test(path))
    if (stale.length) await db().storage.from(PROFILE_PHOTO_BUCKET).remove(stale)
  } catch (error) {
    console.error('Misaeng agent profile photo cleanup error:', error)
  }
}

// MARK: - Staff (ERP)

export type ReviewFilter = 'pending' | 'approved' | 'rejected' | 'expired' | 'all'

export async function listForReview(filter: ReviewFilter, limit = 200) {
  let query = db().from(TABLE).select(await columns()).order('created_at', { ascending: filter !== 'pending' ? false : true })
  const today = todayNY()
  if (filter === 'pending' || filter === 'rejected') query = query.eq('status', filter)
  if (filter === 'approved') query = query.eq('status', 'approved').gte('expires_on', today)
  if (filter === 'expired') query = query.eq('status', 'approved').lt('expires_on', today)
  const { data, error } = await query.limit(Math.min(Math.max(limit, 1), 500)).returns<Row[]>()
  if (missingTable(error)) return { applications: [], counts: { pending: 0 }, setupRequired: true }
  if (error) throw new AgentLicenseError(error.message, 'LOAD_FAILED', 500)

  const rows = data ?? []
  const profiles = new Map<string, { email: string | null; nickname: string | null; name: string | null }>()
  await Promise.all(
    [...new Set(rows.map((row) => row.user_id))].map(async (uid) => {
      const profile = await getSupabaseProfile(uid).catch(() => null)
      const name = [profile?.firstName, profile?.lastName].map((part) => part?.trim()).filter(Boolean).join(' ')
      profiles.set(uid, { email: profile?.email ?? null, nickname: profile?.nickname ?? null, name: name || null })
    }),
  )
  const { count } = await db().from(TABLE).select('id', { count: 'exact', head: true }).eq('status', 'pending')
  // In-house (brokerage locked) for open applications and approved agents; staff edit history per license.
  const openUids = [...new Set(rows.filter((row) => row.status !== 'rejected').map((row) => row.user_id))]
  const inHouse = new Set(
    (await Promise.all(openUids.map(async (uid) => ((await isInHouseAgent(uid)) ? uid : null)))).filter(Boolean) as string[],
  )
  const lockedBrokerage = inHouse.size > 0 ? await inHouseBrokerageName() : null
  const edits = await editHistories(rows.map((row) => row.id))
  return {
    applications: rows.map((row) => ({
      id: row.id,
      uid: row.user_id,
      member: profiles.get(row.user_id) ?? null,
      status: statusOf(row),
      licenseNumber: row.license_number,
      licenseType: row.license_type,
      licenseTypeLabel: row.license_type ? licenseTypeLabel(row.license_type) : null,
      holderName: row.holder_name,
      preferredName: row.preferred_name ?? null,
      displayName: agentDisplayName(row.holder_name, row.preferred_name),
      brokerage: row.brokerage,
      contact: row.contact,
      contactEmail: contactOf(row).email,
      contactPhone: contactOf(row).phone,
      applicantExpiresOn: row.applicant_expires_on,
      expiresOn: row.expires_on,
      rejectReason: row.reject_reason,
      reviewedBy: row.reviewed_by,
      reviewedAt: row.reviewed_at,
      createdAt: row.created_at,
      hasPhoto: Boolean(row.photo_path),
      photos: { license: Boolean(row.photo_path), id: Boolean(row.id_photo_path), selfie: Boolean(row.selfie_path) },
      /** Decided and the photos are gone (30-day retention). */
      photoDeleted: !row.photo_path && !row.id_photo_path && !row.selfie_path && row.status !== 'pending',
      /** In-house: the brokerage is always the configured one (shown locked in the ERP). */
      inHouse: inHouse.has(row.user_id),
      lockedBrokerage: inHouse.has(row.user_id) ? lockedBrokerage : null,
      /** Staff edits of the details, newest first. */
      edits: edits.get(row.id) ?? [],
    })),
    counts: { pending: count ?? 0 },
    setupRequired: false,
  }
}

/** 60-second signed link to one of the three photos (private bucket; staff only). */
export async function licensePhotoUrl(id: string, kind: AgentPhotoKind = 'license') {
  const column = PHOTO_COLUMN[kind] ?? 'photo_path'
  const { data: row, error } = await db().from(TABLE).select(column).eq('id', id).maybeSingle<Record<string, string | null>>()
  if (error) throw new AgentLicenseError(error.message, 'LOAD_FAILED', 500)
  const path = row?.[column]
  if (!path) throw new AgentLicenseError('Photo not found.', 'NOT_FOUND', 404)
  const { data, error: signError } = await db().storage.from(AGENT_LICENSE_BUCKET).createSignedUrl(path, 60)
  if (signError || !data?.signedUrl) throw new AgentLicenseError(signError?.message ?? 'Could not open the photo.', 'SIGN_FAILED', 500)
  return { url: data.signedUrl, expiresIn: 60, mimeType: 'image/jpeg' }
}

export async function decideAgentLicense(input: {
  id: string
  action: 'approve' | 'reject'
  expiresOn?: string | null
  /** Staff confirm the type shown on NY DOS (salesperson | associate_broker | broker). */
  licenseType?: string | null
  rejectReason?: string | null
  reviewer: string
}) {
  const patch: Record<string, unknown> = {
    reviewed_by: input.reviewer.slice(0, 200),
    reviewed_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }
  if (input.action === 'approve') {
    const expiresOn = clean(input.expiresOn)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiresOn) || Number.isNaN(Date.parse(expiresOn))) {
      throw new AgentLicenseError('Enter the license expiration date (yyyy-mm-dd).', 'INVALID')
    }
    if (expiresOn < todayNY()) throw new AgentLicenseError('That expiration date has passed: reject instead.', 'INVALID')
    Object.assign(patch, { status: 'approved', expires_on: expiresOn, reject_reason: null })
    const type = clean(input.licenseType)
    if (type) {
      if (!(LICENSE_TYPES as readonly string[]).includes(type)) throw new AgentLicenseError('Pick a license type.', 'INVALID')
      patch.license_type = type
    }
  } else {
    const reason = clean(input.rejectReason)
    if (reason.length < 3) throw new AgentLicenseError('Enter a reject reason (internal: the member does not see it).', 'INVALID')
    Object.assign(patch, { status: 'rejected', reject_reason: reason.slice(0, 300) })
  }
  if (input.action === 'approve') {
    const { data: pending } = await db().from(TABLE).select('user_id').eq('id', input.id).maybeSingle<{ user_id: string }>()
    if (pending && (await isInHouseAgent(pending.user_id))) patch.brokerage = (await inHouseBrokerageName()).slice(0, 80)
  }
  const { data, error } = await db()
    .from(TABLE)
    .update(patch as never)
    .eq('id', input.id)
    .eq('status', 'pending')
    .select(await columns())
    .maybeSingle<Row>()
  if (error) throw new AgentLicenseError(error.message, 'SAVE_FAILED', 500)
  if (!data) throw new AgentLicenseError('Application not found or already reviewed.', 'ALREADY_DECIDED', 409)
  notifyDecision(data)
  return toMember(data)
}

// MARK: - Staff edits (details shown on the listing disclosure)

export type AgentLicenseEdit = {
  at: string
  by: string
  changes: Record<string, { from: string | null; to: string | null }>
}

/**
 * Edit history lives in misaeng_settings 'agent_license_edits:<license id>' → { history: [...] } (newest first, last
 * 50), so no table change is needed; updated_by / updated_at there are the latest edit.
 */
const EDITS_KEY = 'agent_license_edits:'

async function editHistories(ids: string[]) {
  const out = new Map<string, AgentLicenseEdit[]>()
  if (ids.length === 0) return out
  const { data, error } = await db()
    .from('misaeng_settings')
    .select('key, value')
    .in('key', ids.map((id) => EDITS_KEY + id))
    .returns<{ key: string; value: { history?: AgentLicenseEdit[] } | null }[]>()
  if (error) return out
  for (const row of data ?? []) {
    if (Array.isArray(row.value?.history)) out.set(row.key.slice(EDITS_KEY.length), row.value.history)
  }
  return out
}

export type AgentLicenseEditInput = {
  id: string
  holderName?: string | null
  /** "" clears it; null / omitted leaves it. */
  preferredName?: string | null
  brokerage?: string | null
  contactEmail?: string | null
  contactPhone?: string | null
  /** Older ERP: one phone or email, replacing the matching one. */
  contact?: string | null
  licenseType?: string | null
  editor: string
}

/**
 * ERP: change the display details of a pending or approved (incl. expired) license — holder name, preferred name,
 * brokerage, contact, license type (the agent's own profile edits use it too). Omitted fields stay. In-house agents always get the configured brokerage. The listing disclosure
 * reads the license row on every request, so /api/housing and listing detail change at once.
 */
export async function editAgentLicense(input: AgentLicenseEditInput) {
  const fail = (message: string): never => {
    throw new AgentLicenseError(message, 'INVALID')
  }
  const { data: row, error } = await db().from(TABLE).select(await columns()).eq('id', input.id).maybeSingle<Row>()
  if (missingTable(error)) throw new AgentLicenseError('Agent verification is not set up yet.', 'SETUP_REQUIRED', 503)
  if (error) throw new AgentLicenseError(error.message, 'LOAD_FAILED', 500)
  if (!row) throw new AgentLicenseError('License not found.', 'NOT_FOUND', 404)
  if (row.status === 'rejected') throw new AgentLicenseError('A rejected application cannot be edited.', 'NOT_EDITABLE', 409)

  const current = contactOf(row)
  const before = {
    holder_name: row.holder_name,
    preferred_name: row.preferred_name ?? null,
    brokerage: row.brokerage,
    contact_phone: current.phone,
    contact_email: current.email,
    license_type: row.license_type,
  }
  const next = { ...before }
  if (input.holderName != null) {
    const holderName = clean(input.holderName)
    if (holderName.length < 2 || holderName.length > 80) fail('Name must be 2–80 characters.')
    next.holder_name = holderName
  }
  const preferredColumn = await hasPreferredNameColumn()
  if (input.preferredName != null) {
    if (!preferredColumn) throw new AgentLicenseError('Preferred names are not set up yet.', 'SETUP_REQUIRED', 503)
    const preferred = normalizePreferredName(input.preferredName)
    if (!preferred.ok) {
      throw new AgentLicenseError("Preferred name: up to 30 English letters (spaces . - ' allowed).", preferred.code)
    }
    next.preferred_name = preferred.value
  }
  if (input.brokerage != null) {
    const brokerage = clean(input.brokerage)
    if (brokerage.length < 2 || brokerage.length > 80) fail('Brokerage must be 2–80 characters.')
    next.brokerage = brokerage
  }
  if (input.contactEmail != null) {
    const email = normalizeAgentEmail(input.contactEmail)
    if (!email) throw new AgentLicenseError('Enter a valid business email (name@company.com).', 'CONTACT_EMAIL_INVALID')
    next.contact_email = email
  }
  if (input.contactPhone != null) {
    const phone = normalizeAgentPhone(input.contactPhone)
    if (!phone) throw new AgentLicenseError('Enter a business phone number with at least 10 digits.', 'CONTACT_PHONE_INVALID')
    next.contact_phone = phone
  }
  if (input.contact != null && input.contactEmail == null && input.contactPhone == null) {
    const phone = normalizeAgentPhone(input.contact)
    const email = phone ? null : normalizeAgentEmail(input.contact)
    if (!phone && !email) fail('Contact must be a business phone number (10+ digits) or an email.')
    if (phone) next.contact_phone = phone
    if (email) next.contact_email = email
  }
  if (input.licenseType != null) {
    const licenseType = clean(input.licenseType)
    if (!(LICENSE_TYPES as readonly string[]).includes(licenseType)) fail('Pick a license type: salesperson, associate_broker or broker.')
    next.license_type = licenseType
  }
  const inHouse = await isInHouseAgent(row.user_id)
  if (inHouse) next.brokerage = (await inHouseBrokerageName()).slice(0, 80)

  const changes: AgentLicenseEdit['changes'] = {}
  for (const key of Object.keys(next) as (keyof typeof next)[]) {
    if ((next[key] ?? null) !== (before[key] ?? null)) changes[key] = { from: before[key] ?? null, to: next[key] ?? null }
  }
  if (Object.keys(changes).length === 0) return { application: toMember(row), changed: false, inHouse }

  const now = new Date().toISOString()
  const by = input.editor.slice(0, 200)
  const { data: saved, error: saveError } = await db()
    .from(TABLE)
    .update({
      holder_name: next.holder_name,
      ...(preferredColumn ? { preferred_name: next.preferred_name } : {}),
      brokerage: next.brokerage,
      license_type: next.license_type,
      contact: joinContact(next.contact_phone, next.contact_email) || row.contact,
      ...((await hasSplitColumns()) ? { contact_email: next.contact_email, contact_phone: next.contact_phone } : {}),
      updated_at: now,
    } as never)
    .eq('id', row.id)
    .neq('status', 'rejected')
    .select(await columns())
    .maybeSingle<Row>()
  if (saveError) throw new AgentLicenseError(saveError.message, 'SAVE_FAILED', 500)
  if (!saved) throw new AgentLicenseError('License not found or no longer editable.', 'NOT_EDITABLE', 409)

  // Audit (best effort after the save: a failed log is reported, not rolled back).
  const history = (await editHistories([row.id])).get(row.id) ?? []
  const { error: logError } = await db()
    .from('misaeng_settings')
    .upsert(
      { key: EDITS_KEY + row.id, value: { history: [{ at: now, by, changes }, ...history].slice(0, 50) }, updated_at: now, updated_by: by } as never,
      { onConflict: 'key' },
    )
  if (logError) console.error('Misaeng agent license edit log error:', logError.message)
  return { application: toMember(saved), changed: true, inHouse }
}

/**
 * Deletes license photos 30 days after the decision (approved or rejected): the file first, then photo_path.
 * Called by /api/internal/agents/purge-files. Missing table → nothing to do.
 */
export async function purgeLicensePhotos(batch = 200) {
  const cutoff = new Date(Date.now() - PHOTO_KEEP_DAYS * 86_400_000).toISOString()
  const { data, error } = await db()
    .from(TABLE)
    .select('id, photo_path, id_photo_path, selfie_path')
    .neq('status', 'pending')
    .or('photo_path.not.is.null,id_photo_path.not.is.null,selfie_path.not.is.null')
    .lte('reviewed_at', cutoff)
    .limit(batch)
    .returns<{ id: string; photo_path: string | null; id_photo_path: string | null; selfie_path: string | null }[]>()
  if (missingTable(error)) return { deleted: 0 }
  if (error) throw new AgentLicenseError(error.message, 'PURGE_FAILED', 500)
  const rows = data ?? []
  if (rows.length === 0) return { deleted: 0 }
  const paths = rows.flatMap((row) => [row.photo_path, row.id_photo_path, row.selfie_path]).filter((p): p is string => Boolean(p))
  const { error: removeError } = await db().storage.from(AGENT_LICENSE_BUCKET).remove(paths)
  if (removeError) throw new AgentLicenseError(removeError.message, 'PURGE_FAILED', 500)
  const { error: rowError } = await db()
    .from(TABLE)
    .update({ photo_path: null, id_photo_path: null, selfie_path: null, photo_deleted_at: new Date().toISOString() } as never)
    .in('id', rows.map((row) => row.id))
  if (rowError) throw new AgentLicenseError(rowError.message, 'PURGE_FAILED', 500)
  return { deleted: paths.length }
}

// MARK: - Push + in-app notification

function notifyDecision(row: Row) {
  const until = row.expires_on ?? ''
  notifyUsers({
    type: 'account',
    userIds: [row.user_id],
    build: (t) =>
      row.status === 'approved'
        ? {
            title: t('api.push.agentLicense.approved.title'),
            body: t('api.push.agentLicense.approved.body', { until }),
            data: { type: 'agent_license', status: 'approved' },
            threadId: `agent-license-${row.id}`,
          }
        : {
            title: t('api.push.agentLicense.rejected.title'),
            // The staff's reason stays internal; members are pointed to info@misaeng.com.
            body: t('api.push.agentLicense.rejected.body'),
            data: { type: 'agent_license', status: 'rejected' },
            threadId: `agent-license-${row.id}`,
          },
  })
}
