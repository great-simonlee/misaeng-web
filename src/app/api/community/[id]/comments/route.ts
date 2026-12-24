import { NextResponse } from 'next/server'

import { apiErrorMessage } from '@lib/i18n/apiError'
import { formatNumber } from '@lib/i18n/format'
import { getRequestContentLocale, getRequestLocale, getRequestT, getT } from '@lib/i18n/server'

import { resolveAuthenticatedUser } from '../../../agent-auth/lib/authHelpers'
import {
  sanitizeAnonymousCommunityComment, hideCommentAuthorEmail, commentShowsAuthor, withCommentAuthor,
} from '@lib/community/anonymous'
import {
  canComment,
  isWorkplacePending,
  isSchoolUnverifiedStudent,
  isWorkplaceUnverifiedProfessional,
  SCHOOL_VERIFY_REQUIRED_CODE,
  WORKPLACE_PENDING_COMMENT_CODE,
} from '@lib/community/schoolGate'
import { anonBadgeKindFor, isHeldPost } from '@lib/community/heldPosts'
import { getMockCommunityPost } from '@lib/constants/communityMock'
import { listMockCommunityComments } from '@lib/constants/communityCommentsMock'
import { isAnonymousBoard, isFeedBoard } from '@lib/constants/nyc'
import { notifyUsers, previewText } from '@lib/push/notify.server'
import {
  getStoredCommunityPost,
  isCommunityStorageConfigured,
  patchStoredCommunityPost,
} from '@lib/supabase/community.server'
import {
  isCommunityCommentStorageConfigured,
  listStoredCommunityComments,
  saveStoredCommunityComments,
} from '@lib/supabase/communityComments.server'
import { getSupabaseProfile } from '@lib/supabase/profile.server'
import { listProfileCache } from '@lib/supabase/listCache.server'
import { resolveCommunityNickname, sanitizeCommunityNickname } from '@lib/community/author'
import type { CommunityComment } from '@/types/nyc'
import { localizeComments } from '@lib/translations/localize.server'
import { getViewerBlockedUids, withoutBlockedAuthors } from '@lib/community/blocks.server'
import { CONTENT_BLOCKED_CODE, findBlockedContent } from '@lib/community/contentFilter'
import { personalInfoResponse } from '@lib/protect/personalInfoGuard.server'
import { moderateComments } from '@lib/community/moderation'
import { getViewerReportedKeys } from '@lib/community/reports.server'
import { isMisaengEmail } from '@lib/constants/nyc'
import { isPostInViewerSpace } from '@lib/community/space.server'
import {
  isOtherCommunityReview,
  isReviewSpaceLocked,
  isSpaceLockedReviewBoard,
  REVIEW_PREMIUM_REQUIRED_CODE,
} from '@lib/community/reviewSpaceLock'
import { getReviewSpaceViewer } from '@lib/community/reviewSpaceLock.server'
import { isVerificationGateOn, requireVerifiedMember } from '@lib/verification/memberGate.server'

/**
 * Another community's interview / visa review (src/lib/community/reviewSpaceLock.ts): `locked` = the viewer is not
 * Premium; `other` = another community's review at all — its author's comments then hide who wrote them, Premium too.
 */
async function reviewSpaceForViewer(
  post: { categoryId: string; authorUid?: string | null; authorSpace?: unknown },
  user: { uid?: string | null; email?: string | null } | null | undefined,
): Promise<{ locked: boolean; other: boolean }> {
  if (!isSpaceLockedReviewBoard(post.categoryId)) return { locked: false, other: false }
  if (user?.uid && post.authorUid === user.uid) return { locked: false, other: false }
  const viewer = await getReviewSpaceViewer(user)
  return { locked: isReviewSpaceLocked(post, viewer), other: isOtherCommunityReview(post, viewer) }
}

async function isReviewLockedForViewer(
  post: { categoryId: string; authorUid?: string | null; authorSpace?: unknown },
  user: { uid?: string | null; email?: string | null } | null | undefined,
): Promise<boolean> {
  return (await reviewSpaceForViewer(post, user)).locked
}

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface RouteContext {
  params: Promise<{ id: string }>
}

async function resolvePost(postId: string) {
  if (postId.startsWith('mock-')) {
    return getMockCommunityPost(postId) ?? null
  }
  if (!isCommunityStorageConfigured()) return null
  return getStoredCommunityPost(postId)
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const { id: postId } = await context.params
    const post = await resolvePost(postId)
    const categoryId = post?.categoryId ?? null
    const isAnonymous = categoryId ? isAnonymousBoard(categoryId) : false
    const user = await resolveAuthenticatedUser()
    // 질문·자유 feed (12-10): comments of a post in another community space → not found
    if (post && !(await isPostInViewerSpace(post, user?.uid))) {
      return NextResponse.json({ comments: [], error: 'Not found' }, { status: 404 })
    }
    // 다른 커뮤니티 후기 (owner 12-15): Premium 이 아니면 댓글도 없다 (본문처럼 잠긴다)
    const reviewSpace = post ? await reviewSpaceForViewer(post, user) : { locked: false, other: false }
    if (reviewSpace.locked) {
      return NextResponse.json({ comments: [], locked: true, code: REVIEW_PREMIUM_REQUIRED_CODE })
    }
    const stored = isCommunityCommentStorageConfigured()
      ? await listStoredCommunityComments(postId)
      : []
    const blocked = await getViewerBlockedUids(user?.uid)
    let comments = withoutBlockedAuthors(
      stored.length > 0 ? stored : listMockCommunityComments(postId),
      blocked,
    )

    // 피드 (12-10): comments with showAuthor show the writer like other boards. 질문·자유 comments stay anonymous.
    const shows = (item: CommunityComment) => commentShowsAuthor(item, categoryId)
    const isFeed = isFeedBoard(categoryId)
    if (stored.length > 0 && stored.some(shows)) {
      const enriched = await enrichCommentAuthors(stored, shows)
      const changed = enriched.some(
        (item, index) =>
          item.authorPhotoURL !== stored[index]?.authorPhotoURL ||
          item.authorNickname !== stored[index]?.authorNickname,
      )
      if (changed) {
        try {
          // 저장은 항상 전체 목록으로 (보는 사람 기준으로 거른 목록을 저장하면 안 됨)
          await saveStoredCommunityComments(postId, enriched)
        } catch {
          // 표시만 보강
        }
      }
      comments = withoutBlockedAuthors(enriched, blocked)
      comments = await attachCommentBadges(comments, shows)
    }

    // 신고로 숨겨진 댓글·내가 신고한 댓글 (운영팀은 모두 본다). 익명 정리 전에 (authorUid 필요)
    comments = moderateComments(comments, {
      reported: await getViewerReportedKeys(user?.uid),
      viewerUid: user?.uid,
      canSeeHidden: isMisaengEmail(user?.email),
    })

    if (isAnonymous) {
      comments = comments.map((item) =>
        shows(item) ? item : sanitizeAnonymousCommunityComment(item, user?.uid),
      )
    }
    // 다른 커뮤니티 후기: 후기 작성자의 댓글도 닉네임·프로필 없이 (Premium 포함, owner 12-15)
    if (reviewSpace.other && post?.authorUid) {
      const reviewAuthor = post.authorUid
      comments = comments.map((item) =>
        item.authorUid === reviewAuthor ? sanitizeAnonymousCommunityComment(item, user?.uid) : item,
      )
    }

    // Comment text in the app's own language (zh-Hans / zh-Hant / ja too)
    const locale = await getRequestContentLocale(request)
    // isMine: 앱이 내 댓글(수정·삭제)과 남의 댓글(신고·차단)을 구분하는 값. 익명 댓글의 작성자 uid는 내보내지 않는다
    // 질문·자유 and the other boards: the same response as before the feed
    if (!isFeed) {
      return NextResponse.json({
        comments: localizeComments(comments, locale, { viewerUid: user?.uid, anonymous: isAnonymous }).map((item) => ({
          ...hideCommentAuthorEmail(item, user?.uid),
          isMine: Boolean(user?.uid && item.authorUid === user.uid),
        })),
      })
    }
    // 피드: author / isPostAuthor (12-10): see withCommentAuthor — null on anonymous comments
    return NextResponse.json({
      comments: comments.map((raw) => {
        const [item] = localizeComments([raw], locale, {
          viewerUid: user?.uid,
          anonymous: isAnonymous && !shows(raw),
        })
        return {
          ...hideCommentAuthorEmail(withCommentAuthor(item, { categoryId, post }), user?.uid),
          isMine: Boolean(user?.uid && item.authorUid === user.uid),
          // 질문 글의 채택된 답변 (owner 12-10)
          adopted: Boolean(post?.adoptedCommentId && item.id === post.adoptedCommentId),
        }
      }),
    })
  } catch (error) {
    console.error('Community comments list error:', error)
    return NextResponse.json(
      { comments: [], error: 'Failed to load comments.' },
      { status: 500 },
    )
  }
}

/** 작성자 프로필 (응답에만): 지금 닉네임·사진과 인증 배지(대표 학교·직장인·인스타그램). 바뀌면 예전 댓글에도 바로 보인다 */
async function attachCommentBadges(
  comments: CommunityComment[],
  shows: (item: CommunityComment) => boolean,
): Promise<CommunityComment[]> {
  const uids = [...new Set(comments.filter(shows).map((item) => item.authorUid).filter(Boolean))]
  const profiles = new Map(
    await Promise.all(
      uids.map(async (uid) => [uid, await listProfileCache.get(uid, () => getSupabaseProfile(uid))] as const),
    ),
  )
  return comments.map((item) => {
    // 익명 댓글에는 프로필을 붙이지 않는다
    const profile = shows(item) ? profiles.get(item.authorUid) : undefined
    if (!profile) return item
    if (item.authorDeleted || profile.status === 'deleted') {
      return {
        ...item,
        authorDeleted: true,
        authorPhotoURL: null,
        authorSchoolId: null,
        authorWorkplaceVerified: false,
        authorWorkplaceUnverified: false,
        authorSchoolUnverified: false,
        authorInstagramVerified: false,
      }
    }
    const schoolId = profile.schoolEmailVerified ? profile.verifiedSchoolId?.trim() || null : null
    // 지금 프로필 사진 우선 (사진을 바꾸면 예전 댓글에도 바로 보인다), 없으면 댓글에 저장된 사진
    const livePhoto = typeof profile.photoURL === 'string' ? profile.photoURL.trim() : ''
    // 닉네임도 지금 프로필 우선 (닉네임을 바꾸면 예전 댓글에도 바로 보인다). 이메일형·이메일 아이디는 제외
    const liveNickname = sanitizeCommunityNickname(
      typeof profile.nickname === 'string' ? profile.nickname : null,
      typeof profile.email === 'string' ? profile.email : item.authorEmail,
    )
    return {
      ...item,
      authorNickname: liveNickname || item.authorNickname,
      authorPhotoURL: livePhoto && !livePhoto.startsWith('blob:') ? livePhoto : item.authorPhotoURL,
      authorSchoolId: schoolId ?? item.authorSchoolId,
      authorWorkplaceVerified: profile.workplaceStatus === 'approved',
      // 직장인 계정, 직장 인증 전 (owner 12-24): "직장 미인증"
      authorWorkplaceUnverified: isWorkplaceUnverifiedProfessional(profile),
      // 학생 계정, 학교 인증 전 (owner 12-24): "학교 미인증"
      authorSchoolUnverified: !(schoolId ?? item.authorSchoolId) && isSchoolUnverifiedStudent(profile),
      authorInstagramVerified: Boolean(profile.instagramVerified),
      authorParent: profile.accountType === 'parent',
    }
  })
}

async function enrichCommentAuthors(
  comments: CommunityComment[],
  shows: (item: CommunityComment) => boolean,
): Promise<CommunityComment[]> {
  const needsEnrich = comments.filter((item) => {
    if (item.status !== 'open' || item.authorDeleted || !shows(item)) return false
    if (!item.authorPhotoURL?.trim()) return true
    const nick = item.authorNickname?.trim() || ''
    if (!nick) return true
    // 예전에 저장된 이메일 아이디도 닉네임으로 교체
    const emailLocal = item.authorEmail?.split('@')[0]?.trim()
    if (emailLocal && nick === emailLocal) return true
    if (nick.includes('@')) return true
    return false
  })
  if (needsEnrich.length === 0) return comments

  const uids = [...new Set(needsEnrich.map((item) => item.authorUid))]
  const profiles = await Promise.all(
    uids.map(async (uid) => {
      const profile = await getSupabaseProfile(uid)
      return [uid, profile] as const
    }),
  )
  const byUid = new Map(profiles)

  return comments.map((item) => {
    // 익명 댓글은 저장할 때도 닉네임·사진을 채우지 않는다
    const profile = shows(item) ? byUid.get(item.authorUid) : undefined
    if (!profile || profile.status === 'deleted') return item
    const email =
      (typeof profile.email === 'string' ? profile.email : null) ||
      item.authorEmail
    const nickname =
      sanitizeCommunityNickname(item.authorNickname, email) ||
      resolveCommunityNickname({
        nickname:
          typeof profile.nickname === 'string' ? profile.nickname : null,
        firstName:
          typeof profile.firstName === 'string' ? profile.firstName : null,
        lastName:
          typeof profile.lastName === 'string' ? profile.lastName : null,
        email,
      })
    const photoURL =
      item.authorPhotoURL?.trim() ||
      (typeof profile.photoURL === 'string' ? profile.photoURL.trim() : '') ||
      null
    if (
      nickname === (item.authorNickname?.trim() || null) &&
      photoURL === item.authorPhotoURL
    ) {
      return item
    }
    return { ...item, authorNickname: nickname, authorPhotoURL: photoURL }
  })
}

type CreateBody = {
  body?: string
  parentId?: string | null
  authorNickname?: string | null
  authorPhotoURL?: string | null
  authorSchoolId?: string | null
}

export async function POST(request: Request, context: RouteContext) {
  const locale = await getRequestLocale(request)
  const t = await getT(locale, 'api')
  if (!isCommunityCommentStorageConfigured()) {
    return NextResponse.json(
      {
        error: t('common.supabaseNotConfiguredLocal'),
        code: 'STORAGE_UNAVAILABLE',
      },
      { status: 503 },
    )
  }

  const user = await resolveAuthenticatedUser()
  if (!user?.uid || !user.email) {
    return NextResponse.json({ error: t('common.loginRequired') }, { status: 401 })
  }

  const profile = await getSupabaseProfile(user.uid)
  if (profile?.status === 'suspended') {
    return NextResponse.json(
      { error: t('common.accountSuspended') },
      { status: 403 },
    )
  }
  // 인증 게이트 (owner 12-11): 학교·직장 인증 회원만 (src/lib/verification/memberGate.server.ts)
  const gate = await requireVerifiedMember(user, t, { legacyCode: SCHOOL_VERIFY_REQUIRED_CODE, profile })
  if (gate) return gate
  // 게이트 꺼짐 — 댓글: 학교 인증 · 직장 승인 · 학부모. 직장 인증 대기만으로는 못 쓴다 (src/lib/community/schoolGate.ts)
  if (!(await isVerificationGateOn()) && !canComment(profile)) {
    if (isWorkplacePending(profile)) {
      return NextResponse.json(
        { error: t('community.held.commentBlocked'), code: WORKPLACE_PENDING_COMMENT_CODE },
        { status: 403 },
      )
    }
    return NextResponse.json(
      {
        error: t('common.identityVerificationRequired'),
        code: SCHOOL_VERIFY_REQUIRED_CODE,
      },
      { status: 403 },
    )
  }

  const { id: postId } = await context.params
  const targetPost =
    !postId.startsWith('mock-') && isCommunityStorageConfigured()
      ? await getStoredCommunityPost(postId)
      : null
  // 보류 글(직장 인증 대기)은 작성자 말고는 없는 글
  const postExists =
    postId.startsWith('mock-') ||
    (isCommunityStorageConfigured()
      ? Boolean(targetPost && (!isHeldPost(targetPost) || targetPost.authorUid === user.uid))
      : true)

  if (!postExists || (targetPost && !(await isPostInViewerSpace(targetPost, user.uid)))) {
    return NextResponse.json({ error: t('common.postNotFound') }, { status: 404 })
  }
  if (targetPost && (await isReviewLockedForViewer(targetPost, user))) {
    return NextResponse.json(
      { error: 'Premium is needed to read reviews from other communities.', code: REVIEW_PREMIUM_REQUIRED_CODE },
      { status: 403 },
    )
  }

  const payload = (await request.json().catch(() => null)) as CreateBody | null
  const body = String(payload?.body || '').trim()
  if (!body) {
    return NextResponse.json({ error: t('comments.bodyRequired') }, { status: 400 })
  }
  if (body.length > 2000) {
    return NextResponse.json(
      { error: t('comments.bodyTooLong', { max: formatNumber(locale, 2000) }) },
      { status: 400 },
    )
  }
  if (findBlockedContent(body)) {
    return NextResponse.json(
      { error: t('community.contentBlocked'), code: CONTENT_BLOCKED_CODE },
      { status: 400 },
    )
  }
  // 개인정보 (owner 12-15, src/lib/protect/personalInfo.ts): 전화번호 · 이메일 · 주민/SSN · 집 주소 · 면접관 실명
  const personalInfo = personalInfoResponse(t, 'comment', body)
  if (personalInfo) return personalInfo

  const resolvedPost = await resolvePost(postId)
  const categoryId = resolvedPost?.categoryId ?? null
  // 피드 (owner 2026-12-10): comments (and replies) show the writer's nickname + avatar (showAuthor).
  // 질문·자유 ('anonymous', live apps): comments are anonymous, as before.
  const showAuthor = isFeedBoard(categoryId)
  const isAnonymous = categoryId ? isAnonymousBoard(categoryId) && !showAuthor : false

  const existing = await listStoredCommunityComments(postId)
  let parentId =
    payload?.parentId == null || payload.parentId === ''
      ? null
      : String(payload.parentId).trim()

  if (parentId) {
    const parent = existing.find((item) => item.id === parentId)
    if (!parent || parent.status !== 'open') {
      return NextResponse.json(
        { error: t('comments.parentNotFound') },
        { status: 400 },
      )
    }
    if (isFeedBoard(categoryId)) {
      // 피드: 답글의 답글도 그 답글 밑에 (owner 12-11), 깊이 FEED_REPLY_MAX_DEPTH까지. 더 깊으면 부모 옆(형제)으로.
      if (commentDepth(parent, existing) >= FEED_REPLY_MAX_DEPTH) parentId = parent.parentId
    } else if (parent.parentId) {
      // 대댓글의 대댓글은 루트 댓글에 붙임 (1단만)
      parentId = parent.parentId
    }
  }

  const now = Date.now()
  const authorNickname = isAnonymous
    ? null
    : resolveCommunityNickname(
        profile
          ? {
              nickname:
                typeof profile.nickname === 'string' ? profile.nickname : null,
              firstName:
                typeof profile.firstName === 'string'
                  ? profile.firstName
                  : null,
              lastName:
                typeof profile.lastName === 'string' ? profile.lastName : null,
              email: user.email,
            }
          : { email: user.email },
      ) ||
      sanitizeCommunityNickname(
        typeof payload?.authorNickname === 'string'
          ? payload.authorNickname
          : null,
        user.email,
      ) ||
      null
  const authorPhotoURL = isAnonymous
    ? null
    : (typeof profile?.photoURL === 'string' && profile.photoURL.trim()) ||
      (typeof payload?.authorPhotoURL === 'string'
        ? payload.authorPhotoURL.trim() || null
        : null) ||
      null
  const authorSchoolId = isAnonymous
    ? null
    : (typeof profile?.verifiedSchoolId === 'string' &&
        profile.verifiedSchoolId.trim()) ||
      null

  // 익명 댓글: 배지 종류만 남긴다 (1.0.7부터 새 댓글만, 학교 이름은 없음)
  const anonBadgeKind = isAnonymous ? anonBadgeKindFor(profile) : null

  const comment: CommunityComment = {
    ...(anonBadgeKind ? { anonBadgeKind } : {}),
    ...(showAuthor ? { showAuthor: true } : {}),
    id: `cmt_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    postId,
    parentId,
    body,
    sourceLocale: await getRequestContentLocale(request),
    authorUid: user.uid,
    authorEmail: user.email,
    authorNickname,
    authorPhotoURL,
    authorSchoolId,
    createdAt: now,
    updatedAt: now,
    status: 'open',
  }

  try {
    const next = [...existing, comment]
    await saveStoredCommunityComments(postId, next)

    try {
      const post = isCommunityStorageConfigured()
        ? await getStoredCommunityPost(postId)
        : null
      const parent = parentId
        ? existing.find((item) => item.id === parentId)
        : null
      // 포인트: 전환 전 = 기존 크레딧, 후 = 원장 (최소 글자 수 규칙에 body 필요) — src/lib/points/WIRING.md
      const { onCommentCreated } = await import('@lib/points/facade.server')
      await onCommentCreated({
        uid: user.uid,
        commentId: comment.id,
        postId,
        boardId: categoryId,
        postAuthorUid: post?.authorUid ?? null,
        parentAuthorUid: parent?.authorUid ?? null,
        body: comment.body,
      })
      // 피드 댓글은 작성자를 보이므로 푸시에도 닉네임 (질문·자유는 예전처럼 익명)
      void notifyCommentPush({ comment, post, parent, isAnonymous }).catch((pushError) => {
        console.error('Community comment push error:', pushError)
      })
    } catch (creditError) {
      console.error('Community credit award (comment) error:', creditError)
    }

    return NextResponse.json({
      comment: showAuthor
        ? { ...withCommentAuthor(comment, { categoryId, post: resolvedPost }), isMine: true }
        : sanitizeAnonymousCommunityComment(comment, user.uid),
    })
  } catch (error) {
    console.error('Community comment create error:', error)
    return NextResponse.json(
      {
        error: apiErrorMessage(t, error, 'comments.createFailed'),
      },
      { status: 500 },
    )
  }
}

type PatchBody = {
  commentId?: string
  body?: string
}

export async function PATCH(request: Request, context: RouteContext) {
  const locale = await getRequestLocale(request)
  const t = await getT(locale, 'api')
  if (!isCommunityCommentStorageConfigured()) {
    return NextResponse.json(
      {
        error: t('common.supabaseNotConfiguredLocal'),
        code: 'STORAGE_UNAVAILABLE',
      },
      { status: 503 },
    )
  }

  const user = await resolveAuthenticatedUser()
  if (!user?.uid) {
    return NextResponse.json({ error: t('common.loginRequired') }, { status: 401 })
  }

  const { id: postId } = await context.params
  const payload = (await request.json().catch(() => null)) as PatchBody | null
  const commentId = String(payload?.commentId || '').trim()
  const body = String(payload?.body || '').trim()

  if (!commentId) {
    return NextResponse.json(
      { error: t('comments.editTargetRequired') },
      { status: 400 },
    )
  }
  if (!body) {
    return NextResponse.json({ error: t('comments.bodyRequired') }, { status: 400 })
  }
  if (body.length > 2000) {
    return NextResponse.json(
      { error: t('comments.bodyTooLong', { max: formatNumber(locale, 2000) }) },
      { status: 400 },
    )
  }
  if (findBlockedContent(body)) {
    return NextResponse.json(
      { error: t('community.contentBlocked'), code: CONTENT_BLOCKED_CODE },
      { status: 400 },
    )
  }
  // 개인정보 (owner 12-15, src/lib/protect/personalInfo.ts): 전화번호 · 이메일 · 주민/SSN · 집 주소 · 면접관 실명
  const personalInfo = personalInfoResponse(t, 'comment', body)
  if (personalInfo) return personalInfo

  const existing = await listStoredCommunityComments(postId)
  const target = existing.find((item) => item.id === commentId)
  if (!target || target.status !== 'open') {
    return NextResponse.json(
      { error: t('comments.notFound') },
      { status: 404 },
    )
  }
  if (target.authorUid !== user.uid) {
    return NextResponse.json(
      { error: t('comments.editOwnOnly') },
      { status: 403 },
    )
  }

  const now = Date.now()
  const updated: CommunityComment = {
    ...target,
    body,
    updatedAt: now,
  }
  const next = existing.map((item) =>
    item.id === commentId ? updated : item,
  )

  try {
    await saveStoredCommunityComments(postId, next)
    const post = await resolvePost(postId)
    const categoryId = post?.categoryId ?? null
    const isAnonymous = categoryId ? isAnonymousBoard(categoryId) : false
    return NextResponse.json({
      comment: isFeedBoard(categoryId) && commentShowsAuthor(updated, categoryId)
        ? { ...withCommentAuthor(updated, { categoryId, post }), isMine: true }
        : isAnonymous
          ? sanitizeAnonymousCommunityComment(updated, user.uid)
          : updated,
    })
  } catch (error) {
    console.error('Community comment update error:', error)
    return NextResponse.json(
      {
        error: apiErrorMessage(t, error, 'comments.updateFailed'),
      },
      { status: 500 },
    )
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const t = await getRequestT(request, 'api')
  if (!isCommunityCommentStorageConfigured()) {
    return NextResponse.json(
      {
        error: t('common.supabaseNotConfiguredLocal'),
        code: 'STORAGE_UNAVAILABLE',
      },
      { status: 503 },
    )
  }

  const user = await resolveAuthenticatedUser()
  if (!user?.uid) {
    return NextResponse.json({ error: t('common.loginRequired') }, { status: 401 })
  }

  const { id: postId } = await context.params
  const { searchParams } = new URL(request.url)
  const commentId = String(searchParams.get('commentId') || '').trim()
  if (!commentId) {
    return NextResponse.json(
      { error: t('comments.deleteTargetRequired') },
      { status: 400 },
    )
  }

  const existing = await listStoredCommunityComments(postId)
  const target = existing.find((item) => item.id === commentId)
  if (!target || target.status !== 'open') {
    return NextResponse.json(
      { error: t('comments.notFound') },
      { status: 404 },
    )
  }
  if (target.authorUid !== user.uid) {
    return NextResponse.json(
      { error: t('comments.deleteOwnOnly') },
      { status: 403 },
    )
  }

  const now = Date.now()
  // The comment and every open reply under it (feed replies can be nested)
  const removed = descendantIds(commentId, existing)
  const next = existing.map((item) => {
    const shouldDelete =
      item.id === commentId || (removed.has(item.id) && item.status === 'open')
    if (!shouldDelete) return item
    return {
      ...item,
      status: 'deleted' as const,
      updatedAt: now,
    }
  })

  try {
    await saveStoredCommunityComments(postId, next)
    try {
      const { onCommentDeleted } = await import('@lib/points/facade.server')
      await onCommentDeleted({ uid: user.uid, commentId })
      // 함께 삭제된 대댓글 회수 (작성자 본인 것만 위에서 soft-delete됨 — 타인의 대댓글도 soft-delete될 수 있음)
      for (const item of next) {
        if (
          removed.has(item.id) &&
          item.status === 'deleted' &&
          item.authorUid
        ) {
          await onCommentDeleted({ uid: item.authorUid, commentId: item.id })
        }
      }
    } catch (creditError) {
      console.error('Community credit revoke (comment) error:', creditError)
    }
    // 채택된 답변이 지워지면 질문은 다시 미해결 (owner 12-10)
    try {
      const post = await resolvePost(postId)
      if (post?.adoptedCommentId === commentId) {
        await patchStoredCommunityPost(postId, { adoptedCommentId: null, adoptedAt: null })
      }
    } catch (adoptError) {
      console.error('Community adopted answer delete error:', adoptError)
    }
    return NextResponse.json({ ok: true, commentId })
  } catch (error) {
    console.error('Community comment delete error:', error)
    return NextResponse.json(
      {
        error: apiErrorMessage(t, error, 'comments.deleteFailed'),
      },
      { status: 500 },
    )
  }
}

/** App push: reply → the parent comment's author, comment → the post's author. Never to yourself, never to someone who blocked the commenter. */
async function notifyCommentPush(input: {
  comment: CommunityComment
  post: { authorUid?: string | null; title?: string | null; categoryId?: string | null; authorSpace?: unknown } | null
  parent: CommunityComment | null | undefined
  isAnonymous: boolean
}) {
  const { comment, post, parent, isAnonymous } = input
  const me = comment.authorUid
  const name = (t: (key: string) => string) =>
    isAnonymous ? t('api.push.anonymous') : comment.authorNickname?.trim() || t('api.push.someone')
  const preview = previewText(comment.body)
  const data = { type: 'comment', postId: comment.postId, boardId: post?.categoryId ?? '' }

  const blockedMe = async (uid: string) => (await getViewerBlockedUids(uid)).has(me)

  const parentAuthor = parent?.authorUid && parent.authorUid !== me ? parent.authorUid : null
  if (parentAuthor && !(await blockedMe(parentAuthor))) {
    // 다른 커뮤니티 후기 (owner 12-15): 후기 작성자의 답글 알림에도 닉네임 없이 — 받는 사람이 다른 커뮤니티면 (Premium 포함)
    const hideReviewAuthor = Boolean(
      post?.categoryId &&
        isSpaceLockedReviewBoard(post.categoryId) &&
        post.authorUid === me &&
        isOtherCommunityReview(
          { categoryId: post.categoryId, authorUid: post.authorUid, authorSpace: post.authorSpace },
          await getReviewSpaceViewer({ uid: parentAuthor }),
        ),
    )
    notifyUsers({
      type: 'reply',
      userIds: [parentAuthor],
      build: (t) => ({
        title: t('api.push.reply.title'),
        body: t('api.push.reply.body', { name: hideReviewAuthor ? t('api.push.someone') : name(t), preview }),
        data,
        threadId: `post-${comment.postId}`,
      }),
    })
  }

  const postAuthor = post?.authorUid && post.authorUid !== me && post.authorUid !== parentAuthor ? post.authorUid : null
  if (postAuthor && !(await blockedMe(postAuthor))) {
    notifyUsers({
      type: 'comment',
      userIds: [postAuthor],
      build: (t) => ({
        title: post?.title ? t('api.push.comment.onPost', { title: previewText(post.title, 40) }) : t('api.push.comment.title'),
        body: t('api.push.comment.body', { name: name(t), preview }),
        data,
        threadId: `post-${comment.postId}`,
      }),
    })
  }
}

/** 피드 답글 깊이 한도: 댓글(0) → 답글(1) → 답글(2) → 답글(3). Same number in the apps (FeedCommentTree). */
const FEED_REPLY_MAX_DEPTH = 3

/** 0 for a top-level comment, 1 for a reply, … (stops on a broken / looping chain). */
function commentDepth(comment: CommunityComment, all: CommunityComment[]): number {
  const byId = new Map(all.map((item) => [item.id, item]))
  let depth = 0
  let current: CommunityComment | undefined = comment
  while (current?.parentId && depth < 20) {
    depth += 1
    current = byId.get(current.parentId)
  }
  return depth
}

/** Ids of all replies under a comment, at any depth. */
function descendantIds(commentId: string, all: CommunityComment[]): Set<string> {
  const out = new Set<string>()
  let frontier = [commentId]
  while (frontier.length) {
    const parents = new Set(frontier)
    frontier = all.filter((item) => item.parentId && parents.has(item.parentId) && !out.has(item.id)).map((item) => item.id)
    frontier.forEach((id) => out.add(id))
  }
  return out
}
