import { careersPageFromRow, openPositionsFromRows, positionFromRow, type CareersData, type JobPosition } from './careers'
import { FALLBACK_CAREERS, FALLBACK_CAREERS_PAGE, FALLBACK_POSITIONS } from './defaults'

/*
 * Careers data from Supabase (supabase/hiring_positions.sql) with the service role key, cached ~60 s (Next fetch
 * cache), for /careers, /applicants and GET /api/careers. Any failure — tables not created yet, Supabase down, env
 * missing — returns the built-in copy (src/lib/careers/defaults.ts), so misaeng.com/careers never breaks.
 */

export const CAREERS_REVALIDATE_SECONDS = 60

const POSITION_COLUMNS =
  'id,slug,title,team,employment_type,work_mode,duration,compensation,apply_by,summary,sections,interview_minutes,status,sort_order'
const PAGE_COLUMNS = 'hero_eyebrow,hero_title,hero_subtitle,openings_title,openings_body,apply_title,apply_body,contact_email'

async function read<T>(path: string, cached: boolean): Promise<T> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!url || !key) throw new Error('Supabase is not configured')
  const res = await fetch(`${url}/rest/v1/${path}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
    ...(cached ? { next: { revalidate: CAREERS_REVALIDATE_SECONDS, tags: ['careers'] } } : { cache: 'no-store' as const }),
    signal: AbortSignal.timeout(6000),
  })
  if (!res.ok) throw new Error(`careers ${res.status}: ${(await res.text()).slice(0, 160)}`)
  return (await res.json()) as T
}

/** Page text + open positions (sort order). Never throws. */
export async function loadCareers(): Promise<CareersData> {
  try {
    const [positionRows, pageRows] = await Promise.all([
      read<unknown[]>(`job_positions?status=eq.open&select=${POSITION_COLUMNS}&order=sort_order.asc,created_at.asc`, true),
      read<Record<string, unknown>[]>(`careers_page?id=eq.main&select=${PAGE_COLUMNS}&limit=1`, true),
    ])
    return {
      page: careersPageFromRow(pageRows?.[0], FALLBACK_CAREERS_PAGE),
      positions: openPositionsFromRows(positionRows),
      source: 'db',
    }
  } catch (error) {
    console.warn('[careers] using the built-in copy:', (error as Error)?.message || error)
    return FALLBACK_CAREERS
  }
}

/**
 * Any position by slug, whatever its status (/applicants/<slug> tells a closed role apart from an unknown link).
 * Fallback copy when the table is missing. Never throws.
 */
export async function positionBySlug(slug: string): Promise<JobPosition | null> {
  const clean = String(slug || '').toLowerCase().slice(0, 80)
  try {
    const rows = await read<Record<string, unknown>[]>(
      `job_positions?slug=eq.${encodeURIComponent(clean)}&status=neq.draft&select=${POSITION_COLUMNS}&limit=1`,
      true,
    )
    return positionFromRow(rows?.[0])
  } catch {
    return FALLBACK_POSITIONS.find((position) => position.slug === clean) || null
  }
}

/**
 * Open position id for an applicant's chosen slug (fresh read, verify time). null = no slug, unknown / closed role, or
 * the table is missing (the applicant is then saved without a position).
 */
export async function openPositionIdForSlug(slug: unknown): Promise<{ id: string; title: string } | null> {
  const clean = typeof slug === 'string' ? slug.trim().toLowerCase().slice(0, 80) : ''
  if (!clean) return null
  try {
    const rows = await read<Record<string, unknown>[]>(
      `job_positions?slug=eq.${encodeURIComponent(clean)}&status=eq.open&select=id,title&limit=1`,
      false,
    )
    const row = rows?.[0]
    return row && typeof row.id === 'string' ? { id: row.id, title: String(row.title || '') } : null
  } catch {
    return null
  }
}

/** Title of the role an applicant applied for (mails, push, calendar). null when none / not set up. Never throws. */
export async function positionTitleForApplicant(applicantId: string | null | undefined): Promise<string | null> {
  if (!applicantId) return null
  try {
    const rows = await read<{ job_positions: { title: string } | null }[]>(
      `applicants?id=eq.${encodeURIComponent(applicantId)}&select=job_positions(title)&limit=1`,
      false,
    )
    return rows?.[0]?.job_positions?.title?.trim() || null
  } catch {
    return null
  }
}
