import { NextResponse } from 'next/server'
import { getRequestLocale, getRequestT } from '@lib/i18n/server'
import { localizePosts } from '@lib/translations/localize.server'
import { resolveAuthenticatedUser } from '@/app/api/agent-auth/lib/authHelpers'
import { resolveCityId } from '@lib/constants/cities'
import { sanitizeAnonymousCommunityPost } from '@lib/community/anonymous'
import { getViewerBlockedUids, withoutBlockedAuthors } from '@lib/community/blocks.server'
import { withoutModeratedPosts } from '@lib/community/moderation'
import { getViewerReportedKeys } from '@lib/community/reports.server'
import { splitReviewForViewer } from '@lib/community/reviewAccess'
import { reviewBodiesLockedFor } from '@lib/verification/memberGate.server'
import { getReviewSpaceViewer } from '@lib/community/reviewSpaceLock.server'
import { withLiveAuthors } from '@lib/supabase/community.server'
import { guardContentRead } from '@lib/protect/readGuard.server'
import { demoteStaleReviews, reviewFreshness, toExcerptReviewBody } from '@lib/protect/reviewShape'
import {
  getActiveCompanyBySlug,
  isCompanyStorageConfigured,
  listActiveCompanies,
  listCompanyReviewPosts,
} from '@lib/supabase/companies.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type RouteContext = { params: Promise<{ slug: string }> }

/**
 * GET /api/companies/{slug}/reviews?includeSubsidiaries=1&type=intern&city=nyc
 * 각 후기는 { meta, body, canViewBody } — 본문 열람 판단은 canViewReviewBody 한 곳에서.
 */
export async function GET(request: Request, context: RouteContext) {
  try {
    if (!isCompanyStorageConfigured()) {
      const t = await getRequestT(request, 'api')
      return NextResponse.json({ error: t('common.supabaseNotConfigured') }, { status: 503 })
    }
    const { slug } = await context.params
    const company = await getActiveCompanyBySlug(slug)
    if (!company) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    const { searchParams } = new URL(request.url)
    const includeSubsidiaries = searchParams.get('includeSubsidiaries') === '1'
    const type = searchParams.get('type')?.trim() || ''
    const city = searchParams.get('city') ? resolveCityId(searchParams.get('city')) : undefined

    const ids = new Set([company.id])
    if (includeSubsidiaries) {
      for (const c of await listActiveCompanies()) {
        if (c.parentCompanyId === company.id) ids.add(c.id)
      }
    }

    const [viewer, posts] = await Promise.all([
      resolveAuthenticatedUser(),
      listCompanyReviewPosts(city),
    ])
    // 후기 데이터 보호 (owner 12-15, src/lib/protect/readGuard.ts): 목록 요청 횟수 제한 → 429
    const readLimited = guardContentRead(request, { kind: 'list', user: viewer })
    if (readLimited) return readLimited
    const [blocked, reported] = await Promise.all([
      getViewerBlockedUids(viewer?.uid),
      getViewerReportedKeys(viewer?.uid),
    ])
    const locale = await getRequestLocale(request)
    // 인증 게이트 (owner 12-11): 앱 요청 + 미인증 → 본문 없이 (canViewBody false)
    // 다른 커뮤니티 후기 (owner 12-15): Premium 전용 — meta 만 (작성자 없이), premiumLocked true
    const [verificationLocked, spaceViewer] = await Promise.all([
      reviewBodiesLockedFor(request, viewer),
      getReviewSpaceViewer(viewer),
    ])
    // 신고로 숨겨진 후기·내가 신고한 후기는 뺀다
    const matching = withoutModeratedPosts(withoutBlockedAuthors(posts, blocked), reported)
      .filter((post) => post.companyId && ids.has(post.companyId))
      .filter((post) => !type || post.jobReviewType === type)
    // 작성자의 지금 닉네임·사진 (바꾸면 예전 후기에도 바로 보인다). 이 회사 후기만 보강한다
    // 오래된 후기 (owner 12-15): 2년 지난 후기는 뒤로 + meta.freshness. 본문은 요약만 (전체는 상세 /api/community/{id})
    const reviews = demoteStaleReviews(
      localizePosts(await withLiveAuthors(matching), locale).sort((a, b) => b.createdAt - a.createdAt),
    ).map((post) => {
      const split = splitReviewForViewer(sanitizeAnonymousCommunityPost(post, viewer?.uid), viewer, {
        verificationLocked,
        spaceViewer,
      })
      const { year, stale } = reviewFreshness(post)
      return { ...split, meta: { ...split.meta, freshness: { year, stale } }, body: toExcerptReviewBody(split.body) }
    })

    return NextResponse.json({ reviews })
  } catch (error) {
    console.error('Company reviews error:', error)
    return NextResponse.json({ reviews: [], error: 'Failed to load reviews.' }, { status: 500 })
  }
}
