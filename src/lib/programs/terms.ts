/**
 * Internship terms for the program tracker (owner 2026-12-15): the apps' internship tab is grouped by year + season
 * ("2027 summer"), the same words as job_postings.intern_term ("2027-summer", src/lib/jobs/internTerm.ts). Program =
 * parent, intern posting = child: a program's term is season_year + season (supabase/programs_season_links.sql).
 * Pure module (no imports, so node:test runs it directly: terms.test.mjs).
 *
 *  - Order: chronological — year, then spring < summer < fall < winter (winter 2027 starts Dec 2027 / Jan 2028).
 *  - A term is "over" the day after its season ends: spring after May 31, summer after Aug 31, fall after Dec 31,
 *    winter after the last day of February of the next year (dates in New York, YYYY-MM-DD).
 *  - Default term (the tab the apps open on): the earliest term with programs that isn't over yet; when every term is
 *    over, the last one; null without programs.
 */

export const PROGRAM_SEASONS = ['spring', 'summer', 'fall', 'winter'] as const
export type ProgramSeason = (typeof PROGRAM_SEASONS)[number]

/** Same rule as INTERN_TERM_PATTERN in src/lib/jobs/internTerm.ts ("2027-summer") */
const TERM_PATTERN = /^(20\d{2})-(spring|summer|fall|winter)$/

/** Stored season, else 'summer' (the column default; also the answer before programs_season_links.sql runs) */
export function normalizeProgramSeason(value: unknown): ProgramSeason {
  return typeof value === 'string' && (PROGRAM_SEASONS as readonly string[]).includes(value) ? (value as ProgramSeason) : 'summer'
}

/** 2027 + 'summer' → "2027-summer" */
export function programTerm(year: number, season: ProgramSeason): string {
  return `${year}-${season}`
}

/** "2027-summer" → { year: 2027, season: 'summer' }; null when not a valid term (trimmed, lower-cased first) */
export function parseProgramTerm(value: unknown): { term: string; year: number; season: ProgramSeason } | null {
  if (typeof value !== 'string') return null
  const m = TERM_PATTERN.exec(value.trim().toLowerCase())
  if (!m) return null
  return { term: `${m[1]}-${m[2]}`, year: Number(m[1]), season: m[2] as ProgramSeason }
}

/** Chronological compare of two { year, season } */
export function compareTerms(a: { year: number; season: ProgramSeason }, b: { year: number; season: ProgramSeason }): number {
  return a.year - b.year || PROGRAM_SEASONS.indexOf(a.season) - PROGRAM_SEASONS.indexOf(b.season)
}

const isLeapYear = (year: number) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0

/** Last day of the season (YYYY-MM-DD): spring May 31, summer Aug 31, fall Dec 31, winter end of Feb of the next year */
export function termLastDay(year: number, season: ProgramSeason): string {
  switch (season) {
    case 'spring':
      return `${year}-05-31`
    case 'summer':
      return `${year}-08-31`
    case 'fall':
      return `${year}-12-31`
    case 'winter':
      return `${year + 1}-02-${isLeapYear(year + 1) ? 29 : 28}`
  }
}

/** true the day after the season's last day (today = New York date, YYYY-MM-DD) */
export function isTermOver(year: number, season: ProgramSeason, today: string): boolean {
  return today > termLastDay(year, season)
}

export type ProgramTermSummary = {
  term: string
  year: number
  season: ProgramSeason
  /** programs in the term (within the category / cohort filter) */
  count: number
  /** of those, reported open (a linked, visible posting counts as open) */
  open: number
}

/** Terms present in the programs, with counts, sorted chronologically */
export function summarizeTerms(programs: Array<{ seasonYear: number; season: ProgramSeason; status: string }>): ProgramTermSummary[] {
  const byTerm = new Map<string, ProgramTermSummary>()
  for (const p of programs) {
    const term = programTerm(p.seasonYear, p.season)
    let row = byTerm.get(term)
    if (!row) {
      row = { term, year: p.seasonYear, season: p.season, count: 0, open: 0 }
      byTerm.set(term, row)
    }
    row.count += 1
    if (p.status === 'open') row.open += 1
  }
  return [...byTerm.values()].sort(compareTerms)
}

/** Earliest term (with programs) that isn't over; else the last term; null when there are none. */
export function pickDefaultTerm(terms: Array<{ term: string; year: number; season: ProgramSeason; count?: number }>, today: string): string | null {
  const withPrograms = terms.filter((t) => t.count === undefined || t.count > 0).sort(compareTerms)
  if (!withPrograms.length) return null
  return (withPrograms.find((t) => !isTermOver(t.year, t.season, today)) ?? withPrograms[withPrograms.length - 1]).term
}
