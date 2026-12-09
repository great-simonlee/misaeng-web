import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto'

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

/** requested = slot held, waiting for the owner · booked = confirmed (calendar event + Meet) · declined · cancelled */
export type BookingStatus = 'requested' | 'booked' | 'declined' | 'cancelled'

export type BookingRow = {
  id: string
  applicant_id: string
  slot_start: string
  status: BookingStatus
  meet_url: string | null
  calendar_event_id: string | null
  calendar_html_link: string | null
  calendar_status: string
  calendar_error: string | null
  created_at: string
  cancelled_at: string | null
  cancelled_by: string | null
}

/** Statuses that hold a slot (supabase/applicant_interviews_confirm.sql: partial unique indexes on these) */
export const ACTIVE_STATUSES: BookingStatus[] = ['requested', 'booked']
export const isActiveStatus = (status: string) => (ACTIVE_STATUSES as string[]).includes(status)
const ACTIVE_FILTER = 'status=in.(requested,booked)'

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
  /**
   * Tables not created yet (supabase/applicant_interviews.sql not run), or the request → confirm migration
   * (supabase/applicant_interviews_confirm.sql) missing: the old status check rejects 'requested' (23514) or a new
   * column is unknown (PGRST204 / 42703).
   */
  get isSetupMissing() {
    return ['PGRST205', '42P01', '23514', 'PGRST204', '42703'].includes(this.pgCode || '')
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

/**
 * Manage link token of a booking, derived from its id (HMAC) so the server can put the same link in every later
 * email (confirmed, declined, …) — only its sha256 is stored, like a random token. Key: APPLICANTS_TOKEN_SECRET,
 * else the service role key (server-only either way).
 */
function deriveManageToken(bookingId: string) {
  const key = process.env.APPLICANTS_TOKEN_SECRET?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!key) throw new ApplicantStoreError('Supabase is not configured.', 503)
  return createHmac('sha256', key).update(`applicant-manage|${bookingId}`).digest('base64url')
}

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

const BOOKING_COLUMNS =
  'id,applicant_id,slot_start,status,meet_url,calendar_event_id,calendar_html_link,calendar_status,calendar_error,created_at,cancelled_at,cancelled_by'

/** Slot starts held by a request / booking or blocked by the team, within [fromIso, toIso] */
export async function unavailableSlotStarts(fromIso: string, toIso: string) {
  const range = `slot_start=gte.${enc(fromIso)}&slot_start=lte.${enc(toIso)}`
  const [booked, blocked] = await Promise.all([
    rest<{ slot_start: string }[]>(`interview_bookings?${ACTIVE_FILTER}&${range}&select=slot_start`),
    rest<{ slot_start: string }[]>(`interview_blocked_slots?${range}&select=slot_start`),
  ])
  return new Set([...booked, ...blocked].map((row) => new Date(row.slot_start).toISOString()))
}

export async function isSlotBlocked(slotIso: string) {
  const rows = await rest<{ slot_start: string }[]>(`interview_blocked_slots?slot_start=eq.${enc(slotIso)}&select=slot_start`)
  return rows.length > 0
}

/**
 * A request nobody confirmed before its time came stays 'requested' (the ERP shows "Expired"), so it still counted as
 * active and blocked a new request (owner 2026-12-08). Those are closed here: cancelled, cancelled_by 'expired'.
 * Confirmed interviews are left alone.
 */
async function closeExpiredRequests(applicantId: string) {
  const now = new Date().toISOString()
  const closed = await rest<BookingRow[]>(
    `interview_bookings?applicant_id=eq.${enc(applicantId)}&status=eq.requested&slot_start=lte.${enc(now)}&select=${BOOKING_COLUMNS}`,
    { method: 'PATCH', prefer: 'return=representation', body: { status: 'cancelled', cancelled_at: now, cancelled_by: 'expired', updated_at: now } },
  )
  // A reschedule nobody confirmed still has the confirmed interview's Google event: delete it
  const withEvent = (closed || []).filter((row) => row.calendar_event_id && row.calendar_status !== 'deleted')
  if (withEvent.length) {
    const { syncInterviewCalendar } = await import('./flow.server')
    for (const row of withEvent) await syncInterviewCalendar(row)
  }
}

/** Reschedule history of a booking (supabase/applicant_interview_reschedules.sql) */
export type BookingHistory = {
  confirmed_slot_start: string | null
  original_slot_start: string | null
  previous_slot_start: string | null
  reschedule_count: number
}

/** Null when the booking is missing or the migration has not run (callers then treat it as never rescheduled) */
export async function bookingHistory(id: string): Promise<BookingHistory | null> {
  try {
    const rows = await rest<BookingHistory[]>(
      `interview_bookings?id=eq.${enc(id)}&select=confirmed_slot_start,original_slot_start,previous_slot_start,reschedule_count&limit=1`,
    )
    return rows[0] ?? null
  } catch (error) {
    if (error instanceof ApplicantStoreError && (error.pgCode === '42703' || error.pgCode === 'PGRST204')) return null
    throw error
  }
}

/** The applicant's request or confirmed booking (at most one: partial unique index); expired requests are closed first */
export async function activeBookingFor(applicantId: string) {
  await closeExpiredRequests(applicantId)
  const rows = await rest<BookingRow[]>(
    `interview_bookings?applicant_id=eq.${enc(applicantId)}&${ACTIVE_FILTER}&select=${BOOKING_COLUMNS}&limit=1`,
  )
  return rows[0] ?? null
}

/**
 * Inserts an interview REQUEST (the owner confirms it in the ERP). A held slot / second active row →
 * ApplicantStoreError with isUniqueViolation. applicantName = the name typed for this request (kept on the booking,
 * supabase/applicant_booking_name.sql; without that column the booking is saved without it).
 */
export async function insertBooking(applicantId: string, slotIso: string, applicantName?: string | null) {
  const id = randomUUID()
  const token = deriveManageToken(id)
  const body: Record<string, unknown> = { id, applicant_id: applicantId, slot_start: slotIso, status: 'requested', manage_token_hash: tokenHash(token) }
  const name = applicantName?.trim().slice(0, 100)
  let rows: BookingRow[]
  try {
    rows = await rest<BookingRow[]>('interview_bookings', {
      method: 'POST',
      prefer: 'return=representation',
      body: name ? { ...body, applicant_name: name } : body,
    })
  } catch (error) {
    if (!(name && error instanceof ApplicantStoreError && ['PGRST204', '42703'].includes(error.pgCode || ''))) throw error
    rows = await rest<BookingRow[]>('interview_bookings', { method: 'POST', prefer: 'return=representation', body })
  }
  return { booking: rows[0], manageToken: token }
}

/**
 * Manage link token for a booking's later emails. Bookings made before tokens were derived (random token) get the
 * derived one stored instead, so from then on the newest email's link is the one that works.
 */
export async function manageTokenFor(bookingId: string) {
  const token = deriveManageToken(bookingId)
  const hash = tokenHash(token)
  const rows = await rest<{ manage_token_hash: string }[]>(`interview_bookings?id=eq.${enc(bookingId)}&select=manage_token_hash&limit=1`)
  if (rows[0] && rows[0].manage_token_hash !== hash) {
    await rest(`interview_bookings?id=eq.${enc(bookingId)}`, { method: 'PATCH', prefer: 'return=minimal', body: { manage_token_hash: hash } })
  }
  return token
}

export type BookingWithApplicant = BookingRow & { applicants: { full_name: string; email: string } | null }

export async function bookingForManageToken(token: string) {
  if (!token || token.length > 200) return null
  const rows = await rest<BookingWithApplicant[]>(
    `interview_bookings?manage_token_hash=eq.${tokenHash(token)}&select=${BOOKING_COLUMNS},applicants(full_name,email)&limit=1`,
  )
  return rows[0] ?? null
}

export async function bookingById(id: string) {
  const rows = await rest<BookingWithApplicant[]>(
    `interview_bookings?id=eq.${enc(id)}&select=${BOOKING_COLUMNS},applicants(full_name,email)&limit=1`,
  )
  return rows[0] ?? null
}

/**
 * Applicant picked another time for a request or a confirmed booking: same row (and link), new slot, back to
 * 'requested' so the owner confirms again (unique index rejects a held time). The Meet link is cleared; the old
 * calendar_event_id stays so the calendar sync deletes that event.
 */
export async function rerequestBooking(id: string, slotIso: string) {
  const rows = await rest<BookingRow[]>(`interview_bookings?id=eq.${enc(id)}&${ACTIVE_FILTER}`, {
    method: 'PATCH',
    prefer: 'return=representation',
    body: {
      slot_start: slotIso,
      status: 'requested',
      meet_url: null,
      calendar_html_link: null,
      calendar_error: null,
      confirmed_at: null,
      confirmed_by: null,
      updated_at: new Date().toISOString(),
    },
  })
  return rows[0] ?? null
}

/** Cancels a request or booking; null when it was not active */
export async function cancelBookingRow(id: string, by: string) {
  const now = new Date().toISOString()
  const rows = await rest<BookingRow[]>(`interview_bookings?id=eq.${enc(id)}&${ACTIVE_FILTER}`, {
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
