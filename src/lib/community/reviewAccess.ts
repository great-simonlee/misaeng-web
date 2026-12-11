import type { CommunityPost } from '@/types/nyc'
import { COMPANY_REVIEW_BOARD } from '@lib/constants/company'
import { isStatusCommunityBoard } from '@lib/constants/nyc'

/**
 * 면접/취업 후기 본문 열람 판단은 이 파일 한 곳에서만 한다.
 * 모든 후기 API(목록, 상세, 회사별 후기)가 이 함수를 거친다.
 *
 * 규칙 (owner 2026-12-11, 인증 게이트): 게이트가 켜지면(VERIFICATION_GATE_START) 앱 요청에서 인증 안 된 회원은
 * 면접·취업 후기와 CPT/OPT/비자 후기(status 게시판) 본문을 볼 수 없다 — 포인트 열람은 없다.
 * 잠글지(`verificationLocked`)는 라우트가 reviewBodiesLockedFor(request, user)로 정해서 넘긴다
 * (src/lib/verification/memberGate.server.ts). 웹 요청·게이트 꺼짐 → 누구나 본문을 본다 (예전과 같음).
 */
export type ReviewViewer = { uid: string; email?: string | null } | null

export type ReviewAccessOptions = {
  /** viewer is not verified and the gate is on (app request) */
  verificationLocked?: boolean
}

export function isGatedReviewBoard(categoryId: string): boolean {
  return categoryId === COMPANY_REVIEW_BOARD || isStatusCommunityBoard(categoryId)
}

export function canViewReviewBody(
  viewer: ReviewViewer,
  review: Pick<CommunityPost, 'categoryId' | 'authorUid'>,
  options: ReviewAccessOptions = {},
): boolean {
  if (!isGatedReviewBoard(review.categoryId)) return true
  if (viewer?.uid && viewer.uid === review.authorUid) return true
  return !options.verificationLocked
}

const BODY_FIELDS = ['contentHtml', 'description', 'jobReviewTimeline', 'jobReviewTips', 'cptOptTimeline', 'cptOptTips'] as const

/** 본문을 볼 수 없으면 본문 필드를 비운 사본을 돌려준다. */
export function applyReviewBodyAccess(
  post: CommunityPost,
  viewer: ReviewViewer,
  options: ReviewAccessOptions = {},
): CommunityPost & { bodyLocked?: boolean; lockReason?: 'verification' } {
  if (canViewReviewBody(viewer, post, options)) return post
  // 잠긴 본문은 번역·원문으로도 새지 않게 비운다
  const { translations: _translations, ...rest } = post
  void _translations
  return {
    ...rest,
    // 원문 segments (번역 원문 보기)도 본문이다
    i18n: rest.i18n ? { ...rest.i18n, original: undefined } : undefined,
    contentHtml: '',
    description: '',
    jobReviewTimeline: [],
    jobReviewTips: null,
    cptOptTimeline: [],
    cptOptTips: null,
    bodyLocked: true,
    lockReason: 'verification',
  }
}

/** 공개 메타데이터와 본문을 나눠서 돌려준다 (회사별 후기 API). */
export function splitReviewForViewer(post: CommunityPost, viewer: ReviewViewer, options: ReviewAccessOptions = {}) {
  const canViewBody = canViewReviewBody(viewer, post, options)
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
