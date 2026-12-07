/*
 * Hiring data shared by misaeng.com/careers, /applicants and GET /api/careers (supabase/hiring_positions.sql), plus the
 * pure row → view mapping. No server-only imports: the screens use the types and labels too. Relative imports only
 * (src/lib/careers/careers.test.mjs runs this file with node --test).
 */

export type EmploymentType = 'intern' | 'full_time' | 'part_time' | 'contract'
export type PositionStatus = 'draft' | 'open' | 'closed'

export type PositionSections = {
  roleOverview: string
  keyResponsibilities: string[]
  requirements: string[]
  preferred: string[]
  performanceCareerPath: string[]
}

export type JobPosition = {
  /** null for the built-in fallback copy (the tables are not there yet) */
  id: string | null
  slug: string
  title: string
  team: string
  employmentType: EmploymentType
  workMode: string
  duration: string | null
  compensation: string | null
  /** YYYY-MM-DD */
  applyBy: string | null
  summary: string
  sections: PositionSections
  interviewMinutes: number
  status: PositionStatus
}

export type CareersPage = {
  heroEyebrow: string
  heroTitle: string
  heroSubtitle: string
  openingsTitle: string
  /** Stored but no longer shown on /careers (the cards list the roles; ERP no longer edits page text) */
  openingsBody: string
  applyTitle: string
  applyBody: string
  contactEmail: string
}

export type CareersData = {
  page: CareersPage
  /** Open positions in sort order */
  positions: JobPosition[]
  /** 'fallback' = the tables are missing / the read failed: the built-in copy is shown */
  source: 'db' | 'fallback'
}

const EMPLOYMENT_TYPES: EmploymentType[] = ['intern', 'full_time', 'part_time', 'contract']
const STATUSES: PositionStatus[] = ['draft', 'open', 'closed']

/** "Intern" / "Full-time" … (card eyebrow, list meta) */
export const EMPLOYMENT_LABELS: Record<EmploymentType, string> = {
  intern: 'Intern',
  full_time: 'Full-time',
  part_time: 'Part-time',
  contract: 'Contract',
}

/** "Internship" / "Full-time" … (card pill: "New York City Internship") */
const EMPLOYMENT_NOUNS: Record<EmploymentType, string> = {
  intern: 'Internship',
  full_time: 'Full-time',
  part_time: 'Part-time',
  contract: 'Contract',
}

/** "On-site · New York City" → "New York City" (the place after the last "·"; the whole text when there is none) */
export function placeOf(workMode: string) {
  const parts = workMode
    .split('·')
    .map((part) => part.trim())
    .filter(Boolean)
  return parts[parts.length - 1] || ''
}

/** Card pill: "New York City Internship" */
export function positionPill(position: Pick<JobPosition, 'employmentType' | 'workMode'>) {
  const place = placeOf(position.workMode)
  const noun = EMPLOYMENT_NOUNS[position.employmentType]
  return place ? `${place} ${noun}` : noun
}

/** Modal eyebrow: "Intern · New York City" */
export function positionEyebrow(position: Pick<JobPosition, 'employmentType' | 'workMode'>) {
  const place = placeOf(position.workMode)
  const label = EMPLOYMENT_LABELS[position.employmentType]
  return place ? `${label} · ${place}` : label
}

/** "Marketing · Intern · On-site · New York City" */
export function positionMeta(position: Pick<JobPosition, 'team' | 'employmentType' | 'workMode'>) {
  return [position.team, EMPLOYMENT_LABELS[position.employmentType], position.workMode].filter((part) => part && part.trim()).join(' · ')
}

/** "2026-12-31" → "December 31, 2026" (no time zone shift) */
export function formatApplyBy(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  if (!y || !m || !d) return date
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' })
}

const text = (value: unknown, max = 4000) => (typeof value === 'string' ? value.trim().slice(0, max) : '')
const optionalText = (value: unknown, max = 200) => text(value, max) || null
const lines = (value: unknown) =>
  Array.isArray(value)
    ? value
        .map((item) => text(item, 1000))
        .filter(Boolean)
        .slice(0, 40)
    : []

export function normalizeSections(value: unknown): PositionSections {
  const raw = value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
  return {
    roleOverview: text(raw.roleOverview),
    keyResponsibilities: lines(raw.keyResponsibilities),
    requirements: lines(raw.requirements),
    preferred: lines(raw.preferred),
    performanceCareerPath: lines(raw.performanceCareerPath),
  }
}

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Row of public.job_positions → JobPosition (null when the row is unusable) */
export function positionFromRow(row: Record<string, unknown> | null | undefined): JobPosition | null {
  if (!row) return null
  const slug = text(row.slug, 80)
  const title = text(row.title, 120)
  if (!slug || !SLUG_PATTERN.test(slug) || !title) return null
  const employmentType = EMPLOYMENT_TYPES.includes(row.employment_type as EmploymentType) ? (row.employment_type as EmploymentType) : 'intern'
  const status = STATUSES.includes(row.status as PositionStatus) ? (row.status as PositionStatus) : 'draft'
  const minutes = Number(row.interview_minutes)
  const applyBy = text(row.apply_by, 10)
  return {
    id: typeof row.id === 'string' ? row.id : null,
    slug,
    title,
    team: text(row.team, 80),
    employmentType,
    workMode: text(row.work_mode, 120),
    duration: optionalText(row.duration),
    compensation: optionalText(row.compensation),
    applyBy: /^\d{4}-\d{2}-\d{2}$/.test(applyBy) ? applyBy : null,
    summary: text(row.summary, 600),
    sections: normalizeSections(row.sections),
    interviewMinutes: Number.isFinite(minutes) && minutes >= 15 && minutes <= 240 ? Math.round(minutes) : 60,
    status,
  }
}

/** Row of public.careers_page → CareersPage; empty fields fall back to the built-in text */
export function careersPageFromRow(row: Record<string, unknown> | null | undefined, fallback: CareersPage): CareersPage {
  if (!row) return fallback
  const pick = (key: string, own: keyof CareersPage, max = 2000) => text(row[key], max) || fallback[own]
  return {
    heroEyebrow: pick('hero_eyebrow', 'heroEyebrow', 80),
    heroTitle: pick('hero_title', 'heroTitle', 160),
    heroSubtitle: pick('hero_subtitle', 'heroSubtitle', 1000),
    openingsTitle: pick('openings_title', 'openingsTitle', 80),
    openingsBody: pick('openings_body', 'openingsBody'),
    applyTitle: pick('apply_title', 'applyTitle', 80),
    applyBody: pick('apply_body', 'applyBody'),
    contactEmail: pick('contact_email', 'contactEmail', 254),
  }
}

/** Open positions only, in sort order (rows already come ordered; ties keep their order) */
export function openPositionsFromRows(rows: unknown): JobPosition[] {
  if (!Array.isArray(rows)) return []
  return rows
    .map((row) => positionFromRow(row as Record<string, unknown>))
    .filter((position): position is JobPosition => Boolean(position && position.status === 'open'))
}

/**
 * Light inline format for the editable page text: "**bold**" and line breaks. Returns segments the screen renders
 * (no HTML from the database ever reaches the page).
 */
export type RichSegment = { text: string; bold: boolean } | { br: true }
export function richSegments(value: string): RichSegment[] {
  const out: RichSegment[] = []
  value.split('\n').forEach((line, index) => {
    if (index > 0) out.push({ br: true })
    line.split(/(\*\*[^*]+\*\*)/g).forEach((part) => {
      if (!part) return
      const bold = part.startsWith('**') && part.endsWith('**') && part.length > 4
      out.push({ text: bold ? part.slice(2, -2) : part, bold })
    })
  })
  return out
}
