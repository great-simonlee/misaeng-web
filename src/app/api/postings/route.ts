import { NextResponse } from 'next/server'
import { getRequestLocale, getRequestT } from '@lib/i18n/server'
import { localizePosting } from '@lib/translations/postings'
import { toListPosting } from '@lib/company/postingList'
import type { PublicPosting } from '@lib/company/postings'
import { getActiveCompanyBySlug } from '@lib/supabase/companies.server'
import {
  getCompanyMoreUrl,
  listPublicPostings,
  forClientLevels,
  listPublicPostingsForCompany,
  listClosedPostingsForCompany,
} from '@lib/supabase/jobPostings.server'
import { getRequestViewerSpace } from '@lib/community/space.server'
import { forCommunitySpace } from '@lib/jobs/postingSpace'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * GET /api/postings?company=goldman-sachs&levels=all — 승인된 공고 (company 없으면 전체). levels=all 이 없으면 인턴·신입만 (예전 앱)
 * &closed=1 — 그 회사의 마감된 공고
 * &view=list — 목록용으로 가볍게 (긴 요약 없이, minDegree 포함). 앱은 상세에서 /api/postings/{id} 로 전체를 받는다.
 * 한국·베트남·일본·태국·중국·대만 근무 공고는 그 나라 커뮤니티(+ Global)에만 (owner 12-14, lib/jobs/postingSpace.ts).
 */
export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams
    const company = params.get('company')?.trim() || ''
    const [locale, space] = await Promise.all([getRequestLocale(request), getRequestViewerSpace()])
    const light = params.get('view') === 'list'
    const shape = (posting: PublicPosting) => {
      const localized = localizePosting(posting, locale)
      return light ? toListPosting(localized) : localized
    }
    // 회사 페이지 "마감된 공고": ?company=…&closed=1
    if (company && params.get('closed') === '1') {
      const closed = forCommunitySpace(forClientLevels(await listClosedPostingsForCompany(company), request), space)
      return NextResponse.json({ postings: closed.map(shape) })
    }
    if (!company) {
      const postings = forCommunitySpace(forClientLevels(await listPublicPostings(), request), space)
      return NextResponse.json({ postings: postings.map(shape) })
    }
    const [all, found] = await Promise.all([listPublicPostingsForCompany(company), getActiveCompanyBySlug(company)])
    const postings = forCommunitySpace(forClientLevels(all, request), space)
    const moreUrl = found ? await getCompanyMoreUrl(found.id) : null
    return NextResponse.json({ postings: postings.map(shape), moreUrl })
  } catch (error) {
    console.error('Postings list error:', error)
    const t = await getRequestT(request, 'api')
    return NextResponse.json({ postings: [], error: t('postings.loadFailed') }, { status: 500 })
  }
}
