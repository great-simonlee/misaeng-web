import type { CommunityPost } from '@/types/nyc'
import { COMPANY_REVIEW_BOARD } from '@lib/constants/company'
import { isStatusCommunityBoard } from '@lib/constants/nyc'
import {
  hiddenAuthorPatch,
  isOtherCommunityReview,
  isReviewSpaceLocked,
  lockedReviewPatch,
  PREMIUM_LOCK_REASON,
  type ReviewSpaceViewer,
} from '@lib/community/reviewSpaceLock'

/**
 * 면접/취업 후기 본문 열람 판단은 이 파일 한 곳에서만 한다.
 * 모든 후기 API(목록, 상세, 회사별 후기)가 이 함수를 거친다.
 *
 * 규칙 (owner 2026-12-11, 인증 게이트): 게이트가 켜지면(VERIFICATION_GATE_START) 앱 요청에서 인증 안 된 회원은
 * 면접·취업 후기와 CPT/OPT/비자 후기(status 게시판) 본문을 볼 수 없다 — 포인트 열람은 없다.
 * 잠글지(`verificationLocked`)는 라우트가 reviewBodiesLockedFor(request, user)로 정해서 넘긴다
 * (src/lib/verification/memberGate.server.ts). 웹 요청·게이트 꺼짐 → 누구나 본문을 본다 (예전과 같음).
 *
 * 다른 커뮤니티 후기 (owner 2026-12-15, src/lib/community/reviewSpaceLock.ts): 다른 커뮤니티 회원이 쓴 면접·취업 /
 * 비자 후기는 Premium 전용 — `spaceViewer`(getReviewSpaceViewer)를 넘기면 잠근다 (웹·앱 요청 모두). 잠긴 후기는
 * 회사·직무·결과·날짜만 남고 본문·단계 내용·팁·작성자(닉네임·id·학교)가 빠진다 (lockReason 'premium').
 * Premium 이 읽을 때도 다른 커뮤니티 후기의 작성자(닉네임·사진·학교·배지)와 커피챗은 숨긴다 (owner 12-15,
 * hiddenAuthorPatch) — 닉네임·커피챗은 같은 커뮤니티끼리만. 비동기 커리어 질문(선배에게 묻기)은 그대로 열린다.
 */
export type ReviewViewer = { uid: string; email?: string | null } | null

export type ReviewAccessOptions = {
  /** viewer is not verified and the gate is on (app request) */
  verificationLocked?: boolean
  /** other-community reviews: the viewer (community, Premium, author map) — omitted = no space lock */
  spaceViewer?: ReviewSpaceViewer | null
}

/** Locked because it is another community's review and the viewer is not Premium */
export function isPremiumLockedReview(
  review: Pick<CommunityPost, 'categoryId' | 'authorUid'> & { authorSpace?: unknown },
  options: ReviewAccessOptions = {},
): boolean {
  return isReviewSpaceLocked(review, options.spaceViewer)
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
  if (isPremiumLockedReview(review, options)) return false
  return !options.verificationLocked
}

const BODY_FIELDS = ['contentHtml', 'description', 'jobReviewTimeline', 'jobReviewTips', 'cptOptTimeline', 'cptOptTips'] as const

/** 본문을 볼 수 없으면 본문 필드를 비운 사본을 돌려준다. */
export function applyReviewBodyAccess(
  post: CommunityPost,
  viewer: ReviewViewer,
  options: ReviewAccessOptions = {},
): CommunityPost & { bodyLocked?: boolean; lockReason?: 'verification' | 'premium'; premiumLocked?: boolean } {
  // 다른 커뮤니티 후기를 Premium 이 읽을 때 (본문이 보이든 인증 게이트로 잠기든): 작성자·커피챗만 숨긴다
  const authorPatch = isOtherCommunityReview(post, options.spaceViewer) ? hiddenAuthorPatch() : null
  if (canViewReviewBody(viewer, post, options)) return authorPatch ? { ...post, ...authorPatch } : post
  if (isPremiumLockedReview(post, options)) {
    // 다른 커뮤니티 후기: 본문·단계 내용·팁·작성자까지 비운다 (번역·원문 segments 포함)
    const { translations: _translations, ...rest } = post
    void _translations
    return {
      ...rest,
      i18n: rest.i18n ? { ...rest.i18n, original: undefined } : undefined,
      ...lockedReviewPatch(rest),
      lockReason: PREMIUM_LOCK_REASON,
    } as CommunityPost & { bodyLocked: true; lockReason: 'premium'; premiumLocked: true }
  }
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
    ...authorPatch,
    bodyLocked: true,
    lockReason: 'verification',
  }
}

/** 공개 메타데이터와 본문을 나눠서 돌려준다 (회사별 후기 API). */
export function splitReviewForViewer(post: CommunityPost, viewer: ReviewViewer, options: ReviewAccessOptions = {}) {
  const canViewBody = canViewReviewBody(viewer, post, options)
  const premiumLocked = !canViewBody && isPremiumLockedReview(post, options)
  if (premiumLocked) {
    // 다른 커뮤니티 후기: 회사·직무·결과·날짜만 (작성자 없음)
    const locked = lockedReviewPatch(post)
    return {
      meta: {
        id: post.id,
        title: post.title,
        jobReviewType: post.jobReviewType,
        typeLabel: post.detail || null,
        jobReviewIndustry: post.jobReviewIndustry,
        jobReviewOutcome: post.jobReviewOutcome ?? null,
        jobReviewTimeline: locked.jobReviewTimeline,
        companyId: post.companyId ?? null,
        companyText: post.location || null,
        city: post.city ?? null,
        createdAt: post.createdAt,
        updatedAt: post.updatedAt,
        viewCount: post.viewCount,
        commentCount: post.commentCount,
        recommendCount: post.recommendCount,
        authorNickname: null,
        authorSchoolId: null,
        authorSchoolName: null,
        i18n: post.i18n ? { ...post.i18n, original: undefined } : undefined,
        lockReason: PREMIUM_LOCK_REASON,
        premiumLocked: true,
      },
      body: null,
      canViewBody: false,
      premiumLocked: true,
    }
  }
  const otherCommunity = isOtherCommunityReview(post, options.spaceViewer)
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
    // 다른 커뮤니티 후기: Premium 에게도 작성자 없음 (owner 12-15)
    ...(otherCommunity
      ? { authorNickname: null, authorSchoolId: null, authorSchoolName: null, authorHidden: true }
      : {
          authorNickname: post.authorNickname,
          authorSchoolId: post.authorSchoolId ?? null,
          authorSchoolName: post.authorSchoolName,
        }),
    // 번역 상태만 (원문 segments는 본문 열람 권한이 있을 때 body에)
    i18n: post.i18n ? { ...post.i18n, original: undefined } : undefined,
  }
  const body = canViewBody
    ? Object.fromEntries(BODY_FIELDS.map((field) => [field, post[field]]))
    : null
  return { meta, body, canViewBody }
}
