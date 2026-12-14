import { NextResponse } from 'next/server'

import { getRequestT } from '@lib/i18n/server'
import { resolveAuthenticatedUser } from '../agent-auth/lib/authHelpers'
import { countReviewsByCompany } from '@lib/supabase/companies.server'
import {
  filterPrograms,
  listFollowedProgramIds,
  listPublicPrograms,
  parseProgramCategory,
  parseProgramCohort,
  parseProgramStatus,
  programSponsorFlags,
} from '@lib/supabase/programs.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * GET /api/programs?category=ib&cohort=junior_summer&status=open — program tracker list (owner 12-14).
 * Open to everyone, like postings. Sorted: open (nearest deadline first), opening soon, not known, closed.
 * Each program carries the Misaeng edge for its row: reviewCount (company interview reviews) and sponsor
 * ({ h1b, greenCard } from DOL filings; free summary, details stay Premium) — and `following` when signed in.
 * `counts` = programs per status over the category / cohort filter (the app's status segment).
 */
export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams
    const category = parseProgramCategory(params.get('category'))
    const cohort = parseProgramCohort(params.get('cohort'))
    const status = parseProgramStatus(params.get('status'))
    const [all, reviewCounts, sponsors, user] = await Promise.all([
      listPublicPrograms(),
      countReviewsByCompany().catch(() => ({}) as Record<string, number>),
      programSponsorFlags(),
      resolveAuthenticatedUser().catch(() => null),
    ])
    const following = user?.uid ? await listFollowedProgramIds(user.uid) : new Set<string>()
    const scoped = filterPrograms(all, { category, cohort })
    const counts = { open: 0, opening_soon: 0, closed: 0, unknown: 0 }
    for (const p of scoped) counts[p.status] += 1
    const programs = filterPrograms(scoped, { status }).map((p) => ({
      ...p,
      reviewCount: p.companyId ? reviewCounts[p.companyId] || 0 : 0,
      sponsor: p.companyId ? sponsors?.get(p.companyId) ?? null : null,
      following: following.has(p.id),
    }))
    return NextResponse.json({ programs, counts }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('Programs list error:', error)
    const t = await getRequestT(request, 'api')
    return NextResponse.json({ programs: [], error: t('programs.loadFailed') }, { status: 500 })
  }
}
