import { daysUntil, todayInNewYork } from '@lib/company/postings'
import { listActiveCompanies, type PublicCompany } from '@lib/supabase/companies.server'
import { listPublicPostings } from '@lib/supabase/jobPostings.server'
import { TtlCache } from '@lib/supabase/listCache.server'
import { getVisaSponsorCompanyIds } from '@lib/supabase/visaSponsors.server'
import { normalizeProgramSeason, programTerm, type ProgramSeason } from '@lib/programs/terms'

/*
 * Program tracker (owner 12-14): yearly student programs (Summer Analyst, sophomore programs, insight weeks …) kept by
 * staff in Misaeng ERP Web (Misaeng → Jobs → Programs), supabase/programs.sql. Members see active programs only; follows
 * ("notify me when it opens") and member reports ("it's open now") are written here with the service role key.
 * Missing tables (SQL not run yet) read as "no programs".
 */

export const PROGRAM_CATEGORIES = ['ib', 'markets', 'asset_mgmt', 'hedge_fund', 'quant', 'pe_vc', 'consulting', 'tech', 'other'] as const
export const PROGRAM_COHORTS = ['freshman_sophomore', 'junior_summer', 'full_time', 'mba', 'other'] as const
export const PROGRAM_STATUSES = ['open', 'opening_soon', 'closed', 'unknown'] as const
export type ProgramCategory = (typeof PROGRAM_CATEGORIES)[number]
export type ProgramCohort = (typeof PROGRAM_COHORTS)[number]
export type ProgramStatus = (typeof PROGRAM_STATUSES)[number]

export type PublicProgram = {
  id: string
  companyId: string | null
  companySlug: string | null
  companyName: string
  logoUrl: string | null
  title: string
  category: ProgramCategory
  cohort: ProgramCohort
  locations: string[]
  programUrl: string
  applyUrl: string | null
  status: ProgramStatus
  opensOn: string | null
  opensOnEstimated: boolean
  closesOn: string | null
  closesOnEstimated: boolean
  /** Days until closesOn in New York (0 = today, negative = past); null without a date */
  daysLeft: number | null
  seasonYear: number
  /** Season the internship starts (supabase/programs_season_links.sql; 'summer' before it runs) */
  season: ProgramSeason
  /** "2027-summer": season_year + season, the same words as job_postings.intern_term (the apps' term tabs) */
  term: string
  /**
   * The collected intern posting that IS this program's opening (owner 12-15: program = parent, posting = child) —
   * only while that posting is publicly visible (listPublicPostings). Then the program reads open and applies there.
   */
  linkedPosting: ProgramLinkedPosting | null
  lastCheckedAt: string | null
  visaNote: string | null
  /** Last cycle's opening date (supabase/programs_last_opened.sql) with its source and confidence */
  lastOpenedOn: string | null
  lastOpenedSource: string | null
  lastOpenedConfidence: 'high' | 'medium' | 'low' | null
  /** Not open yet (opening soon / not announced) + a last-year date → that date one year on, as month + part */
  estimatedOpen: EstimatedOpen | null
  updatedAt: string
}

export type ProgramLinkedPosting = {
  id: string
  title: string
  /** The posting's official link (job_postings.source_url) */
  applyUrl: string
  /** ms since epoch, like PublicPosting.postedAt */
  postedAt: number
}

export type EstimatedOpen = {
  /** last_opened_on + 1 year (for "days until" / the apps' This week strip) */
  date: string
  year: number
  month: number
  /** days 1–10 early, 11–20 mid, 21+ late */
  part: 'early' | 'mid' | 'late'
}

type ProgramRow = {
  id: string
  company_id: string | null
  company_name: string
  title: string
  category: string
  cohort: string
  locations: string[] | null
  program_url: string
  apply_url: string | null
  status: string
  opens_on: string | null
  opens_on_estimated: boolean | null
  closes_on: string | null
  closes_on_estimated: boolean | null
  season_year: number
  last_checked_at: string | null
  visa_note: string | null
  updated_at: string
  last_opened_on?: string | null
  last_opened_source?: string | null
  last_opened_confidence?: string | null
  season?: string | null
  linked_posting_id?: string | null
}

const PUBLIC_COLUMNS = [
  'id', 'company_id', 'company_name', 'title', 'category', 'cohort', 'locations', 'program_url', 'apply_url', 'status',
  'opens_on', 'opens_on_estimated', 'closes_on', 'closes_on_estimated', 'season_year', 'last_checked_at', 'visa_note',
  'updated_at',
].join(',')
const LAST_OPENED_COLUMNS = 'last_opened_on,last_opened_source,last_opened_confidence'
const SEASON_LINK_COLUMNS = 'season,linked_posting_id'

/** "2025-01-14" → { date: "2026-01-14", year: 2026, month: 1, part: "mid" } (Feb 29 → Feb 28) */
export function estimateFromLastOpened(lastOpenedOn: string | null | undefined): EstimatedOpen | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(lastOpenedOn || ''))
  if (!m) return null
  const year = Number(m[1]) + 1
  const month = Number(m[2])
  let day = Number(m[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  if (month === 2 && day === 29) day = 28
  const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  return { date, year, month, part: day <= 10 ? 'early' : day <= 20 ? 'mid' : 'late' }
}

const CACHE_TTL_MS = 60_000
/** Programs as stored (no posting overlay) + program id → linked posting id */
type LoadedPrograms = { programs: PublicProgram[]; links: Map<string, string> }
const listCache = new TtlCache<LoadedPrograms>(CACHE_TTL_MS, 4)

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  return url && key ? { url, key } : null
}

export class ProgramStoreError extends Error {
  constructor(
    message: string,
    readonly setupRequired = false,
    readonly code?: string,
  ) {
    super(message)
  }
}

async function rest<T>(path: string, init: RequestInit & { prefer?: string } = {}): Promise<T | null> {
  const c = config()
  if (!c) throw new ProgramStoreError('Supabase is not configured.', true)
  const res = await fetch(`${c.url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: c.key,
      Authorization: `Bearer ${c.key}`,
      'Content-Type': 'application/json',
      ...(init.prefer ? { Prefer: init.prefer } : {}),
    },
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  })
  const text = await res.text()
  const data = text ? (JSON.parse(text) as unknown) : null
  if (!res.ok) {
    const code = (data as { code?: string } | null)?.code
    if (code === 'PGRST205' || code === '42P01') throw new ProgramStoreError('Run supabase/programs.sql.', true, code)
    throw new ProgramStoreError(`Programs request failed (${res.status}).`, false, code)
  }
  return data as T
}

const isCategory = (v: string): v is ProgramCategory => (PROGRAM_CATEGORIES as readonly string[]).includes(v)
const isCohort = (v: string): v is ProgramCohort => (PROGRAM_COHORTS as readonly string[]).includes(v)
const isStatus = (v: string): v is ProgramStatus => (PROGRAM_STATUSES as readonly string[]).includes(v)
export const parseProgramCategory = (v: string | null | undefined) => (v && isCategory(v) ? v : null)
export const parseProgramCohort = (v: string | null | undefined) => (v && isCohort(v) ? v : null)
export const parseProgramStatus = (v: string | null | undefined) => (v && isStatus(v) ? v : null)

function toPublic(row: ProgramRow, companies: Map<string, PublicCompany>, today: string): PublicProgram {
  // A hidden (not active) company keeps the program but not the link / logo
  const company = row.company_id ? companies.get(row.company_id) : undefined
  const closesOn = row.closes_on || null
  const season = normalizeProgramSeason(row.season)
  return {
    id: row.id,
    companyId: company?.id ?? null,
    companySlug: company?.slug ?? null,
    companyName: row.company_name,
    logoUrl: company?.logoUrl ?? null,
    title: row.title,
    category: isCategory(row.category) ? row.category : 'other',
    cohort: isCohort(row.cohort) ? row.cohort : 'other',
    locations: row.locations ?? [],
    programUrl: row.program_url,
    applyUrl: row.apply_url || null,
    status: isStatus(row.status) ? row.status : 'unknown',
    opensOn: row.opens_on || null,
    opensOnEstimated: Boolean(row.opens_on_estimated),
    closesOn,
    closesOnEstimated: Boolean(row.closes_on_estimated),
    daysLeft: closesOn ? daysUntil(closesOn, today) : null,
    seasonYear: row.season_year,
    season,
    term: programTerm(row.season_year, season),
    // Filled per request from the posting cache (withLinkedPostings), so an approval / close shows within its minute
    linkedPosting: null,
    lastCheckedAt: row.last_checked_at,
    visaNote: row.visa_note || null,
    lastOpenedOn: row.last_opened_on || null,
    lastOpenedSource: row.last_opened_source && /^https:\/\//.test(row.last_opened_source) ? row.last_opened_source : null,
    lastOpenedConfidence:
      row.last_opened_confidence === 'high' || row.last_opened_confidence === 'medium' || row.last_opened_confidence === 'low'
        ? row.last_opened_confidence
        : null,
    // Only while it isn't open yet: an open or closed program has its real status
    estimatedOpen: row.status === 'opening_soon' || row.status === 'unknown' ? estimateFromLastOpened(row.last_opened_on) : null,
    updatedAt: row.updated_at,
  }
}

const STATUS_ORDER: Record<ProgramStatus, number> = { open: 0, opening_soon: 1, unknown: 2, closed: 3 }

/**
 * Open first (soonest deadline first, no deadline after dated ones), then opening soon (soonest opening first), then
 * not known yet, then closed; ties by company then title.
 */
export function compareProgramsForList(a: PublicProgram, b: PublicProgram, options: { useEstimate?: boolean } = {}) {
  const useEstimate = options.useEstimate ?? true
  const s = STATUS_ORDER[a.status] - STATUS_ORDER[b.status]
  if (s) return s
  const key = (p: PublicProgram) =>
    p.status === 'open'
      ? p.closesOn
      : p.status === 'opening_soon' || p.status === 'unknown'
        ? p.opensOn ?? (useEstimate ? p.estimatedOpen?.date ?? null : null)
        : null
  const ka = key(a)
  const kb = key(b)
  if (ka !== kb) {
    if (!ka) return 1
    if (!kb) return -1
    return ka < kb ? -1 : 1
  }
  return a.companyName.localeCompare(b.companyName) || a.title.localeCompare(b.title)
}

const isMissingColumn = (error: unknown) =>
  error instanceof ProgramStoreError && (error.code === '42703' || error.code === 'PGRST204')

async function loadPrograms(): Promise<LoadedPrograms> {
  let rows: ProgramRow[] | null = null
  try {
    const read = (columns: string) =>
      rest<ProgramRow[]>(`programs?select=${columns}&deleted_at=is.null&is_active=eq.true&order=company_name.asc&limit=2000`)
    // Newest SQL first; a missing column drops that step and reads again (programs_season_links.sql, then
    // programs_last_opened.sql not run yet → season 'summer', no links / no last year's dates)
    const attempts = [
      `${PUBLIC_COLUMNS},${LAST_OPENED_COLUMNS},${SEASON_LINK_COLUMNS}`,
      `${PUBLIC_COLUMNS},${LAST_OPENED_COLUMNS}`,
      PUBLIC_COLUMNS,
    ]
    for (let i = 0; i < attempts.length; i += 1) {
      try {
        rows = await read(attempts[i])
        break
      } catch (error) {
        if (!isMissingColumn(error) || i === attempts.length - 1) throw error
      }
    }
  } catch (error) {
    if (error instanceof ProgramStoreError && error.setupRequired) return { programs: [], links: new Map() }
    throw error
  }
  const companies = new Map((await listActiveCompanies().catch(() => [])).map((c) => [c.id, c]))
  const today = todayInNewYork()
  const links = new Map<string, string>()
  for (const row of rows ?? []) if (row.linked_posting_id) links.set(row.id, row.linked_posting_id)
  return {
    programs: (rows ?? []).map((row) => toPublic(row, companies, today)).sort((a, b) => compareProgramsForList(a, b)),
    links,
  }
}

// Last overlay, reused while neither the programs nor the postings cache has reloaded (same array identities)
let overlayMemo: { base: LoadedPrograms; postings: unknown; value: PublicProgram[] } | null = null

/**
 * Program = parent, intern posting = child (owner 12-15). A program whose linked posting is publicly visible (approved,
 * not closed, deadline not past, company shown — listPublicPostings' rules) gets `linkedPosting`, reads `open` unless
 * staff already set open / closed, and applies on the posting's link when it has no apply link of its own. A posting
 * that is hidden / closed / gone leaves the program as stored. No links (or the SQL not run) → no postings read.
 */
async function withLinkedPostings(base: LoadedPrograms): Promise<PublicProgram[]> {
  if (!base.links.size) return base.programs
  const postings = await listPublicPostings().catch(() => [])
  if (overlayMemo && overlayMemo.base === base && overlayMemo.postings === postings) return overlayMemo.value
  const byId = new Map(postings.map((p) => [p.id, p]))
  let changed = false
  const programs = base.programs.map((program) => {
    const postingId = base.links.get(program.id)
    const posting = postingId ? byId.get(postingId) : undefined
    if (!posting) return program
    changed = true
    const opens = program.status !== 'open' && program.status !== 'closed'
    return {
      ...program,
      linkedPosting: { id: posting.id, title: posting.title, applyUrl: posting.applyUrl, postedAt: posting.postedAt },
      status: opens ? ('open' as const) : program.status,
      applyUrl: program.applyUrl || posting.applyUrl,
      // The estimate is only for programs not open yet (toPublic)
      estimatedOpen: opens ? null : program.estimatedOpen,
    }
  })
  const value = changed ? programs.sort((a, b) => compareProgramsForList(a, b)) : base.programs
  overlayMemo = { base, postings, value }
  return value
}

/**
 * Every program members may see, sorted for the list, with linked postings applied. The programs are cached a minute
 * (ERP edits show up within a minute); the posting overlay follows the postings' own one-minute cache.
 */
export async function listPublicPrograms(): Promise<PublicProgram[]> {
  return withLinkedPostings(await listCache.get('all', loadPrograms))
}

/** Posting ids linked to any listed program (the "other intern postings" section leaves these out) */
export async function listLinkedPostingIds(): Promise<Set<string>> {
  return new Set((await listCache.get('all', loadPrograms)).links.values())
}

export function invalidateProgramsCache() {
  listCache.clear()
}

export async function getPublicProgram(id: string): Promise<PublicProgram | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const hit = (await listPublicPrograms()).find((p) => p.id === id)
  if (hit) return hit
  invalidateProgramsCache()
  return (await listPublicPrograms()).find((p) => p.id === id) ?? null
}

export function filterPrograms(
  programs: PublicProgram[],
  filters: { category?: ProgramCategory | null; cohort?: ProgramCohort | null; status?: ProgramStatus | null },
) {
  return programs.filter(
    (p) =>
      (!filters.category || p.category === filters.category) &&
      (!filters.cohort || p.cohort === filters.cohort) &&
      (!filters.status || p.status === filters.status),
  )
}

// MARK: sponsor summary per company (free part of the DOL data; years / roles stay Premium)

export type ProgramSponsorFlags = { h1b: boolean; greenCard: boolean }
const sponsorCache = new TtlCache<Map<string, ProgramSponsorFlags> | null>(10 * 60_000, 1)

/** company id → { h1b, greenCard } for companies with any filing in the loaded years; null when the data isn't loaded */
export function programSponsorFlags(): Promise<Map<string, ProgramSponsorFlags> | null> {
  return sponsorCache
    .get('all', async () => {
      const ids = await getVisaSponsorCompanyIds()
      if (!ids) return null
      const out = new Map<string, ProgramSponsorFlags>()
      for (const id of new Set([...ids.h1b, ...ids.greenCard])) out.set(id, { h1b: ids.h1b.has(id), greenCard: ids.greenCard.has(id) })
      return out
    })
    .catch(() => null)
}

// MARK: follows ("notify me when it opens")

export async function listFollowedProgramIds(userId: string): Promise<Set<string>> {
  const rows = await rest<{ program_id: string }[]>(
    `program_follows?user_id=eq.${encodeURIComponent(userId)}&select=program_id&limit=2000`,
  ).catch(() => null)
  return new Set((rows ?? []).map((r) => r.program_id))
}

export async function setProgramFollow(userId: string, programId: string, follow: boolean) {
  if (follow) {
    await rest('program_follows?on_conflict=user_id,program_id', {
      method: 'POST',
      prefer: 'resolution=ignore-duplicates,return=minimal',
      body: JSON.stringify({ user_id: userId, program_id: programId }),
    })
  } else {
    await rest(
      `program_follows?user_id=eq.${encodeURIComponent(userId)}&program_id=eq.${encodeURIComponent(programId)}`,
      { method: 'DELETE', prefer: 'return=minimal' },
    )
  }
}

export async function listProgramFollowers(programId: string): Promise<string[]> {
  const rows = await rest<{ user_id: string }[]>(
    `program_follows?program_id=eq.${encodeURIComponent(programId)}&select=user_id&limit=100000`,
  ).catch(() => null)
  return (rows ?? []).map((r) => r.user_id)
}

// MARK: member reports ("it's open now")

/** Cap per member per day, so the staff queue can't be flooded */
export const PROGRAM_REPORTS_PER_DAY = 10

export type ProgramReportResult = { ok: true; duplicate: boolean } | { ok: false; reason: 'tooMany' }

export async function createProgramReport(input: {
  programId: string
  userId: string
  url: string | null
  note: string | null
}): Promise<ProgramReportResult> {
  const since = new Date(Date.now() - 86_400_000).toISOString()
  const recent = await rest<{ id: string }[]>(
    `program_reports?user_id=eq.${encodeURIComponent(input.userId)}&created_at=gte.${encodeURIComponent(since)}&select=id&limit=${PROGRAM_REPORTS_PER_DAY}`,
  )
  if ((recent?.length ?? 0) >= PROGRAM_REPORTS_PER_DAY) return { ok: false, reason: 'tooMany' }
  try {
    await rest('program_reports', {
      method: 'POST',
      prefer: 'return=minimal',
      body: JSON.stringify({ program_id: input.programId, user_id: input.userId, url: input.url, note: input.note }),
    })
    return { ok: true, duplicate: false }
  } catch (error) {
    // 23505: this member already has a pending report for the program — same answer, nothing new queued
    if (error instanceof ProgramStoreError && error.code === '23505') return { ok: true, duplicate: true }
    throw error
  }
}

/** https link of at most 1000 characters, or null */
export function cleanReportUrl(value: unknown): string | null | 'invalid' {
  const raw = String(value ?? '').trim()
  if (!raw) return null
  try {
    const url = new URL(raw)
    if (url.protocol !== 'https:' || raw.length > 1000) return 'invalid'
    return url.toString()
  } catch {
    return 'invalid'
  }
}

/** Removes a deleted account's program follows and pending reports (account deletion). */
export async function deleteProgramDataForUser(userId: string) {
  if (!userId) return
  const id = encodeURIComponent(userId)
  for (const table of ['program_follows', 'program_reports']) {
    try {
      await rest(`${table}?user_id=eq.${id}`, { method: 'DELETE', prefer: 'return=minimal' })
    } catch (error) {
      if (!(error instanceof ProgramStoreError && error.setupRequired)) throw error
    }
  }
}

// MARK: last year's opening = Premium (owner 12-15)

/** Days before the estimated opening (last year + 1) that count as "time to get ready" */
export const PROGRAM_PREP_WINDOW_DAYS = 30

export type ProgramLastYearView = {
  /** Last year's opening exists for this program (free viewers get only this, never the date) */
  hasLastYear: boolean
  /** true = the viewer isn't Premium: lastOpened* / estimatedOpen / inPrepWindow are withheld */
  prepLocked: boolean
  /** Premium only: not open yet and the estimate is 0–30 days away; null when locked */
  inPrepWindow: boolean | null
}

/**
 * Last year's opening date, its source / confidence, the estimate made from it and the prep-window flag are Premium
 * (owner 12-15; same check as the visa sponsor details). Free viewers get `prepLocked: true` + `hasLastYear` only.
 */
export function programForViewer<T extends PublicProgram>(program: T, unlocked: boolean, today = todayInNewYork()): T & ProgramLastYearView {
  const hasLastYear = Boolean(program.lastOpenedOn)
  if (!unlocked) {
    return {
      ...program,
      lastOpenedOn: null,
      lastOpenedSource: null,
      lastOpenedConfidence: null,
      estimatedOpen: null,
      hasLastYear,
      prepLocked: true,
      inPrepWindow: null,
    }
  }
  const days = !program.opensOn && program.estimatedOpen ? daysUntil(program.estimatedOpen.date, today) : null
  return {
    ...program,
    hasLastYear,
    prepLocked: false,
    inPrepWindow: days !== null && days >= 0 && days <= PROGRAM_PREP_WINDOW_DAYS,
  }
}

/** The list for one viewer: locked fields stripped and, for free viewers, sorted without the estimate (no leak by order). */
export function programsForViewer<T extends PublicProgram>(programs: T[], unlocked: boolean): Array<T & ProgramLastYearView> {
  const today = todayInNewYork()
  const ordered = unlocked ? programs : [...programs].sort((a, b) => compareProgramsForList(a, b, { useEstimate: false }))
  return ordered.map((p) => programForViewer(p, unlocked, today))
}
