import { NextResponse } from 'next/server'
import { getRequestContentLocale, getRequestLocale, getRequestT } from '@lib/i18n/server'
import { localizePosting } from '@lib/translations/postings'
import { getPublicPosting, listPublicPostingsForCompany } from '@lib/supabase/jobPostings.server'
import { hasOrgIntro, orgIntroFor } from '@lib/company/orgIntros'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type RouteContext = { params: Promise<{ id: string }> }

/** GET /api/postings/{id} — 공고 하나 (공유 링크로 앱이 열 때). 목록 항목과 같은 모양. 숨겨진·마감된 공고는 404 */
export async function GET(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params
    const [posting, locale] = await Promise.all([getPublicPosting(id), getRequestLocale(request)])
    if (!posting) {
      const t = await getRequestT(request, 'api')
      return NextResponse.json({ error: t('postings.notFound') }, { status: 404 })
    }
    // Link-only postings (international organizations): our own short 기관 소개 + how many other postings it has (owner 12-15)
    let orgIntro = null
    if (posting.linkOnly && hasOrgIntro(posting.company.slug)) {
      const [contentLocale, companyPostings] = await Promise.all([
        getRequestContentLocale(request),
        listPublicPostingsForCompany(posting.company.slug),
      ])
      orgIntro = orgIntroFor(posting.company.slug, contentLocale, companyPostings.filter((p) => p.id !== posting.id).length)
    }
    return NextResponse.json({ posting: { ...localizePosting(posting, locale), ...(orgIntro ? { orgIntro } : {}) } })
  } catch (error) {
    console.error('Posting detail error:', error)
    const t = await getRequestT(request, 'api')
    return NextResponse.json({ error: t('postings.loadFailed') }, { status: 500 })
  }
}
