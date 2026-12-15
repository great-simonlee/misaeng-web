import { NextResponse } from 'next/server'

import { getRequestT } from '@lib/i18n/server'
import { resolveAuthenticatedUser } from '../agent-auth/lib/authHelpers'
import { hasPremiumAccess } from '@lib/premium/access.server'
import { countReviewsByCompany } from '@lib/supabase/companies.server'
import {
  filterPrograms,
  listFollowedProgramIds,
  listPublicPrograms,
  parseProgramCategory,
  parseProgramCohort,
  parseProgramStatus,
  programSponsorFlags,
  programsForViewer,
} from '@lib/supabase/programs.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * GET /api/programs?category=ib&cohort=junior_summer&status=open — program tracker list (owner 12-14).
 * Open to everyone, like postings. Sorted: open (nearest deadline first), opening soon, not known, closed.
 * Each program carries the Misaeng edge for its row: reviewCount (company interview reviews) and sponsor
 * ({ h1b, greenCard } from DOL filings; Premium only since 12-15, others get `visaLocked: true`) — and `following` when signed in.
 * `counts` = programs per status over the category / cohort filter (the app's status segment).
 * Last year's opening (lastOpened*), estimatedOpen and inPrepWindow only for Premium; others get prepLocked + hasLastYear
 * and a list sorted without the estimate (owner 12-15).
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
    const [following, unlocked] = await Promise.all([
      user?.uid ? listFollowedProgramIds(user.uid) : Promise.resolve(new Set<string>()),
      hasPremiumAccess(user).catch(() => false),
    ])
    const scoped = filterPrograms(all, { category, cohort })
    const counts = { open: 0, opening_soon: 0, closed: 0, unknown: 0 }
    for (const p of scoped) counts[p.status] += 1
    // Last year's opening / the estimate / the prep window: Premium only (owner 12-15)
    const programs = programsForViewer(filterPrograms(scoped, { status }), unlocked).map((p) => ({
      ...p,
      reviewCount: p.companyId ? reviewCounts[p.companyId] || 0 : 0,
      // H-1B / green card flags: Premium only too (owner 12-15); others get visaLocked
      sponsor: unlocked && p.companyId ? sponsors?.get(p.companyId) ?? null : null,
      visaLocked: !unlocked,
      following: following.has(p.id),
    }))
    return NextResponse.json({ programs, counts }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('Programs list error:', error)
    const t = await getRequestT(request, 'api')
    return NextResponse.json({ programs: [], error: t('programs.loadFailed') }, { status: 500 })
  }
}
