import { NextResponse } from 'next/server'

import { getRequestT } from '@lib/i18n/server'
import { resolveAuthenticatedUser } from '../../agent-auth/lib/authHelpers'
import { countReviewsByCompany } from '@lib/supabase/companies.server'
import { getPublicProgram, listFollowedProgramIds, programSponsorFlags } from '@lib/supabase/programs.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type RouteContext = { params: Promise<{ id: string }> }

/**
 * GET /api/programs/{id} → { program } — one program (push tap / share link), same shape as a list row, plus
 * `company` ({ slug, name, logoUrl, reviewCount } when the firm is a Misaeng company, for the reviews / visa links).
 */
export async function GET(request: Request, context: RouteContext) {
  const t = await getRequestT(request, 'api')
  try {
    const { id } = await context.params
    const program = await getPublicProgram(id)
    if (!program) return NextResponse.json({ error: t('programs.notFound') }, { status: 404 })
    const [reviewCounts, sponsors, user] = await Promise.all([
      countReviewsByCompany().catch(() => ({}) as Record<string, number>),
      programSponsorFlags(),
      resolveAuthenticatedUser().catch(() => null),
    ])
    const following = user?.uid ? (await listFollowedProgramIds(user.uid)).has(program.id) : false
    const reviewCount = program.companyId ? reviewCounts[program.companyId] || 0 : 0
    return NextResponse.json(
      {
        program: {
          ...program,
          reviewCount,
          sponsor: program.companyId ? sponsors?.get(program.companyId) ?? null : null,
          following,
        },
        company: program.companySlug
          ? { slug: program.companySlug, name: program.companyName, logoUrl: program.logoUrl, reviewCount }
          : null,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    console.error('Program detail error:', error)
    return NextResponse.json({ error: t('programs.loadFailed') }, { status: 500 })
  }
}
