import { NextResponse } from 'next/server'

import { getRequestT } from '@lib/i18n/server'
import { resolveAuthenticatedUser } from '../../agent-auth/lib/authHelpers'
import { hasPremiumAccess } from '@lib/premium/access.server'
import { countReviewsByCompany } from '@lib/supabase/companies.server'
import { getPublicProgram, listFollowedProgramIds, programForViewer, programSponsorFlags } from '@lib/supabase/programs.server'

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
    const [following, unlocked] = await Promise.all([
      user?.uid ? listFollowedProgramIds(user.uid).then((ids) => ids.has(program.id)) : Promise.resolve(false),
      hasPremiumAccess(user).catch(() => false),
    ])
    const reviewCount = program.companyId ? reviewCounts[program.companyId] || 0 : 0
    return NextResponse.json(
      {
        program: {
          // Last year's opening / estimate / prep window: Premium only (owner 12-15)
          ...programForViewer(program, unlocked),
          reviewCount,
          // H-1B / green card flags: Premium only too (owner 12-15); others get visaLocked
          sponsor: unlocked && program.companyId ? sponsors?.get(program.companyId) ?? null : null,
          visaLocked: !unlocked,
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
