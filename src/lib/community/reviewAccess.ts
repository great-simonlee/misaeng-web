import type { CommunityPost } from '@/types/nyc'
import { COMPANY_REVIEW_BOARD } from '@lib/constants/company'

/**
 * 면접/취업 후기 본문 열람 판단은 이 파일 한 곳에서만 한다.
 * 모든 후기 API(목록, 상세, 회사별 후기)가 이 함수를 거친다.
 *
 * 현재 규칙: 누구나 본문을 볼 수 있다 (열람 제한·크레딧 차감 없음).
 * 나중에 "기여하면 열람" / "결제 열람(fast track)" 을 붙일 때 이 함수만 바꾼다.
 */
export type ReviewViewer = { uid: string; email?: string | null } | null

export function isGatedReviewBoard(categoryId: string): boolean {
  return categoryId === COMPANY_REVIEW_BOARD
}

export function canViewReviewBody(
  viewer: ReviewViewer,
  review: Pick<CommunityPost, 'categoryId' | 'authorUid'>,
): boolean {
  if (!isGatedReviewBoard(review.categoryId)) return true
  if (viewer?.uid && viewer.uid === review.authorUid) return true
  return true
}

const BODY_FIELDS = ['contentHtml', 'description', 'jobReviewTimeline', 'jobReviewTips'] as const

/** 본문을 볼 수 없으면 본문 필드를 비운 사본을 돌려준다. */
export function applyReviewBodyAccess(
  post: CommunityPost,
  viewer: ReviewViewer,
): CommunityPost & { bodyLocked?: boolean } {
  if (canViewReviewBody(viewer, post)) return post
  // 잠긴 본문은 번역·원문으로도 새지 않게 비운다
  const { translations: _translations, ...rest } = post
  void _translations
  return {
    ...rest,
    contentHtml: '',
    description: '',
    jobReviewTimeline: [],
    jobReviewTips: null,
    bodyLocked: true,
  }
}

/** 공개 메타데이터와 본문을 나눠서 돌려준다 (회사별 후기 API). */
export function splitReviewForViewer(post: CommunityPost, viewer: ReviewViewer) {
  const canViewBody = canViewReviewBody(viewer, post)
  const meta = {
    id: post.id,
    title: post.title,
    jobReviewType: post.jobReviewType,
    typeLabel: post.detail || null,
    jobReviewIndustry: post.jobReviewIndustry,
    companyId: post.companyId ?? null,
    companyText: post.location || null,
    city: post.city ?? null,
    createdAt: post.createdAt,
    updatedAt: post.updatedAt,
    viewCount: post.viewCount,
    commentCount: post.commentCount,
    recommendCount: post.recommendCount,
    authorNickname: post.authorNickname,
    authorSchoolId: post.authorSchoolId ?? null,
    authorSchoolName: post.authorSchoolName,
    // 번역 상태만 (원문 segments는 본문 열람 권한이 있을 때 body에)
    i18n: post.i18n ? { ...post.i18n, original: undefined } : undefined,
  }
  const body = canViewBody
    ? Object.fromEntries(BODY_FIELDS.map((field) => [field, post[field]]))
    : null
  return { meta, body, canViewBody }
}
