import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'

/*
 * Applicant interview booking data (supabase/applicant_interviews.sql) through PostgREST + Storage with the service
 * role key. Tables have RLS on and no policies: only server code reaches them. Resumes / cover letters go to the
 * PRIVATE bucket `applicants` (env SUPABASE_APPLICANTS_BUCKET to override); the ERP serves them via signed URLs.
 */

export const APPLICANTS_BUCKET = process.env.SUPABASE_APPLICANTS_BUCKET?.trim() || 'applicants'

const CODE_TTL_MS = 10 * 60_000
const CODE_MAX_ATTEMPTS = 5
const CODE_RESEND_COOLDOWN_MS = 60_000
const CODE_HOURLY_LIMIT = 5
const SESSION_TTL_MS = 2 * 60 * 60_000

export type ApplicantRow = {
  id: string
  full_name: string
  email: string
  email_verified_at: string | null
  resume_path: string | null
  cover_letter_path: string | null
  files_uploaded_at: string | null
  session_expires_at: string | null
  created_at: string
}

export type BookingRow = {
  id: string
  applicant_id: string
  slot_start: string
  status: 'booked' | 'cancelled'
  meet_url: string | null
  calendar_event_id: string | null
  calendar_html_link: string | null
  calendar_status: string
  created_at: string
  cancelled_at: string | null
}

export class ApplicantStoreError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly pgCode?: string,
  ) {
    super(message)
    this.name = 'ApplicantStoreError'
  }
  /** Postgres unique violation (slot taken / already booked) */
  get isUniqueViolation() {
    return this.pgCode === '23505' || this.status === 409
  }
  /** Tables not created yet (supabase/applicant_interviews.sql not run) */
  get isSetupMissing() {
    return this.pgCode === 'PGRST205' || this.pgCode === '42P01'
  }
}

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!url || !key) throw new ApplicantStoreError('Supabase is not configured.', 503)
  return { url, key }
}

export async function rest<T>(path: string, init: { method?: string; body?: unknown; prefer?: string } = {}): Promise<T> {
  const { url, key } = config()
  const res = await fetch(`${url}/rest/v1/${path}`, {
    method: init.method || 'GET',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...(init.prefer ? { Prefer: init.prefer } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  })
  const text = await res.text()
  if (!res.ok) {
    let pgCode: string | undefined
    try {
      pgCode = (JSON.parse(text) as { code?: string }).code
    } catch {
      // not JSON
    }
    throw new ApplicantStoreError(`applicants store ${res.status}: ${text.slice(0, 200)}`, res.status, pgCode)
  }
  return (text ? JSON.parse(text) : null) as T
}

export const enc = encodeURIComponent

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')

function safeEqualHex(a: string, b: string) {
  const left = Buffer.from(a, 'hex')
  const right = Buffer.from(b, 'hex')
  return left.length === right.length && left.length > 0 && timingSafeEqual(left, right)
}

/** Random URL-safe token; only its sha256 is stored */
export function newToken() {
  const token = randomBytes(32).toString('base64url')
  return { token, hash: sha256(`token|${token}`) }
}

export const tokenHash = (token: string) => sha256(`token|${token}`)

/* ───────────── applicants ───────────── */

const APPLICANT_COLUMNS = 'id,full_name,email,email_verified_at,resume_path,cover_letter_path,files_uploaded_at,session_expires_at,created_at'

export async function findApplicantByEmail(email: string) {
  const rows = await rest<ApplicantRow[]>(`applicants?email=eq.${enc(email)}&select=${APPLICANT_COLUMNS}&limit=1`)
  return rows[0] ?? null
}

/** Applicant for this email, created on first request (the name is updated only after email verification) */
export async function ensureApplicant(input: { fullName: string; email: string; ip: string | null; userAgent: string | null }) {
  const existing = await findApplicantByEmail(input.email)
  if (existing) return existing
  try {
    const rows = await rest<ApplicantRow[]>('applicants', {
      method: 'POST',
      prefer: 'return=representation',
      body: { full_name: input.fullName, email: input.email, ip: input.ip, user_agent: input.userAgent },
    })
    return rows[0]
  } catch (error) {
    // Two requests at once: the other one created it
    if (error instanceof ApplicantStoreError && error.isUniqueViolation) {
      const row = await findApplicantByEmail(input.email)
      if (row) return row
    }
    throw error
  }
}

/** Applicant behind a session token from email verification (null = missing / expired) */
export async function applicantForSession(token: string) {
  if (!token || token.length > 200) return null
  const rows = await rest<ApplicantRow[]>(
    `applicants?session_token_hash=eq.${tokenHash(token)}&select=${APPLICANT_COLUMNS}&limit=1`,
  )
  const row = rows[0]
  if (!row || !row.email_verified_at || !row.session_expires_at || Date.parse(row.session_expires_at) <= Date.now()) return null
  return row
}

export async function updateApplicant(id: string, body: Record<string, unknown>) {
  await rest(`applicants?id=eq.${enc(id)}`, {
    method: 'PATCH',
    prefer: 'return=minimal',
    body: { ...body, updated_at: new Date().toISOString() },
  })
}

/* ───────────── email codes ───────────── */

export type CodeFailure = 'cooldown' | 'rate_limited' | 'invalid' | 'expired' | 'too_many_attempts'

export class ApplicantCodeError extends Error {
  constructor(readonly reason: CodeFailure) {
    super(reason)
    this.name = 'ApplicantCodeError'
  }
}

const codeHash = (email: string, code: string) => sha256(`applicant|${email}|${code}`)

/** Whether this email got a code in the last hour (resend without a new Turnstile check) */
export async function hasRecentCode(email: string, ip: string | null) {
  const since = new Date(Date.now() - 60 * 60_000).toISOString()
  const rows = await rest<{ ip: string | null }[]>(
    `applicant_email_codes?email=eq.${enc(email)}&created_at=gte.${enc(since)}&select=ip&limit=5`,
  )
  return rows.some((row) => !ip || row.ip === ip)
}

/** New 6-digit code (the caller emails it). Throws ApplicantCodeError('cooldown' | 'rate_limited'). */
export async function issueCode(email: string, ip: string | null) {
  const since = new Date(Date.now() - 60 * 60_000).toISOString()
  const byEmail = await rest<{ created_at: string }[]>(
    `applicant_email_codes?email=eq.${enc(email)}&created_at=gte.${enc(since)}&select=created_at&order=created_at.desc`,
  )
  if (byEmail[0] && Date.now() - Date.parse(byEmail[0].created_at) < CODE_RESEND_COOLDOWN_MS) throw new ApplicantCodeError('cooldown')
  if (byEmail.length >= CODE_HOURLY_LIMIT) throw new ApplicantCodeError('rate_limited')
  if (ip) {
    const byIp = await rest<{ id: string }[]>(`applicant_email_codes?ip=eq.${enc(ip)}&created_at=gte.${enc(since)}&select=id`)
    if (byIp.length >= CODE_HOURLY_LIMIT) throw new ApplicantCodeError('rate_limited')
  }
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  await rest('applicant_email_codes', {
    method: 'POST',
    prefer: 'return=minimal',
    body: { email, ip, code_hash: codeHash(email, code), expires_at: new Date(Date.now() + CODE_TTL_MS).toISOString() },
  })
  return code
}

/** Checks the latest unused code; marks it used. Throws ApplicantCodeError. */
export async function verifyCode(email: string, code: string) {
  const rows = await rest<{ id: string; code_hash: string; attempts: number; expires_at: string }[]>(
    `applicant_email_codes?email=eq.${enc(email)}&used_at=is.null&select=id,code_hash,attempts,expires_at&order=created_at.desc&limit=1`,
  )
  const row = rows[0]
  if (!row) throw new ApplicantCodeError('invalid')
  if (Date.parse(row.expires_at) <= Date.now()) throw new ApplicantCodeError('expired')
  if (row.attempts >= CODE_MAX_ATTEMPTS) throw new ApplicantCodeError('too_many_attempts')
  const ok = safeEqualHex(row.code_hash, codeHash(email, code.replace(/\D/g, '').slice(0, 6)))
  await rest(`applicant_email_codes?id=eq.${row.id}`, {
    method: 'PATCH',
    prefer: 'return=minimal',
    body: ok ? { used_at: new Date().toISOString() } : { attempts: row.attempts + 1 },
  })
  if (!ok) throw new ApplicantCodeError(row.attempts + 1 >= CODE_MAX_ATTEMPTS ? 'too_many_attempts' : 'invalid')
}

/** Marks the email verified and opens a 2-hour session; returns the session token */
export async function startSession(applicantId: string, fullName: string) {
  const { token, hash } = newToken()
  const now = Date.now()
  await updateApplicant(applicantId, {
    full_name: fullName,
    email_verified_at: new Date(now).toISOString(),
    session_token_hash: hash,
    session_expires_at: new Date(now + SESSION_TTL_MS).toISOString(),
  })
  return token
}

/* ───────────── storage ───────────── */

export async function uploadPdf(path: string, bytes: Uint8Array) {
  const { url, key } = config()
  const res = await fetch(`${url}/storage/v1/object/${APPLICANTS_BUCKET}/${path}`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/pdf', 'x-upsert': 'true' },
    body: Buffer.from(bytes),
    signal: AbortSignal.timeout(20_000),
  })
  if (!res.ok) throw new ApplicantStoreError(`applicants upload ${res.status}: ${(await res.text()).slice(0, 200)}`, res.status)
}

/* ───────────── bookings ───────────── */

const BOOKING_COLUMNS = 'id,applicant_id,slot_start,status,meet_url,calendar_event_id,calendar_html_link,calendar_status,created_at,cancelled_at'

/** Slot starts taken by an active booking or blocked by the team, within [fromIso, toIso] */
export async function unavailableSlotStarts(fromIso: string, toIso: string) {
  const range = `slot_start=gte.${enc(fromIso)}&slot_start=lte.${enc(toIso)}`
  const [booked, blocked] = await Promise.all([
    rest<{ slot_start: string }[]>(`interview_bookings?status=eq.booked&${range}&select=slot_start`),
    rest<{ slot_start: string }[]>(`interview_blocked_slots?${range}&select=slot_start`),
  ])
  return new Set([...booked, ...blocked].map((row) => new Date(row.slot_start).toISOString()))
}

export async function isSlotBlocked(slotIso: string) {
  const rows = await rest<{ slot_start: string }[]>(`interview_blocked_slots?slot_start=eq.${enc(slotIso)}&select=slot_start`)
  return rows.length > 0
}

export async function activeBookingFor(applicantId: string) {
  const rows = await rest<BookingRow[]>(
    `interview_bookings?applicant_id=eq.${enc(applicantId)}&status=eq.booked&select=${BOOKING_COLUMNS}&limit=1`,
  )
  return rows[0] ?? null
}

/** Inserts a booking. A taken slot / second active booking → ApplicantStoreError with isUniqueViolation. */
export async function insertBooking(applicantId: string, slotIso: string) {
  const { token, hash } = newToken()
  const rows = await rest<BookingRow[]>('interview_bookings', {
    method: 'POST',
    prefer: 'return=representation',
    body: { applicant_id: applicantId, slot_start: slotIso, status: 'booked', manage_token_hash: hash },
  })
  return { booking: rows[0], manageToken: token }
}

export async function bookingForManageToken(token: string) {
  if (!token || token.length > 200) return null
  const rows = await rest<(BookingRow & { applicants: { full_name: string; email: string } | null })[]>(
    `interview_bookings?manage_token_hash=eq.${tokenHash(token)}&select=${BOOKING_COLUMNS},applicants(full_name,email)&limit=1`,
  )
  return rows[0] ?? null
}

export async function bookingById(id: string) {
  const rows = await rest<(BookingRow & { applicants: { full_name: string; email: string } | null })[]>(
    `interview_bookings?id=eq.${enc(id)}&select=${BOOKING_COLUMNS},applicants(full_name,email)&limit=1`,
  )
  return rows[0] ?? null
}

/** Moves an active booking to another slot (unique index rejects a taken slot) */
export async function moveBooking(id: string, slotIso: string) {
  const rows = await rest<BookingRow[]>(`interview_bookings?id=eq.${enc(id)}&status=eq.booked`, {
    method: 'PATCH',
    prefer: 'return=representation',
    body: { slot_start: slotIso, updated_at: new Date().toISOString() },
  })
  return rows[0] ?? null
}

/** Cancels an active booking; null when it was not active */
export async function cancelBookingRow(id: string, by: string) {
  const now = new Date().toISOString()
  const rows = await rest<BookingRow[]>(`interview_bookings?id=eq.${enc(id)}&status=eq.booked`, {
    method: 'PATCH',
    prefer: 'return=representation',
    body: { status: 'cancelled', cancelled_at: now, cancelled_by: by.slice(0, 200), updated_at: now },
  })
  return rows[0] ?? null
}

export async function updateBookingCalendar(id: string, body: Record<string, unknown>) {
  await rest(`interview_bookings?id=eq.${enc(id)}`, {
    method: 'PATCH',
    prefer: 'return=minimal',
    body: { ...body, updated_at: new Date().toISOString() },
  })
}
