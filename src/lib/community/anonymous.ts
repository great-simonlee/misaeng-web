import { sanitizeGuestAuthorForViewer } from '@lib/community/guest'
import { isAnonymousBoard, isFeedBoard } from '@lib/constants/nyc'
import { postCommunitySpace, type CommunitySpace } from '@lib/community/space'
import type { CommunityComment, CommunityPost } from '@/types/nyc'

function isViewerAuthor(
  authorUid: string | undefined,
  viewerUid?: string | null,
): boolean {
  return Boolean(viewerUid && authorUid && viewerUid === authorUid)
}

/**
 * 익명 표시명 — 첫 글자만 보이고 나머지는 ** (예: 익명 → 익**).
 * 화면에서는 `maskAnonymousDisplayName(t('author.anonymous'))`처럼 번역된 이름을 넘긴다.
 */
export function maskAnonymousDisplayName(name?: string | null): string {
  const base = name?.trim() || ''
  const first = Array.from(base)[0]
  if (!first) return '**'
  return `${first}**`
}

/**
 * 공개 응답용 글 정리.
 * - 게스트 글: 이메일·LinkedIn 등 비공개 연락처 제거
 * - 익명 게시판: 타인에게는 작성자 식별 정보를 숨김
 */
export function sanitizeAnonymousCommunityPost(
  post: CommunityPost,
  viewerUid?: string | null,
): CommunityPost {
  const isAuthor = isViewerAuthor(post.authorUid, viewerUid)
  // 작성자 이메일은 어느 게시판이든 본인에게만 (공개 목록·상세에 남의 이메일을 내보내지 않는다)
  const base = {
    ...sanitizeGuestAuthorForViewer(post, viewerUid),
    authorEmail: isAuthor ? post.authorEmail : '',
  }
  // 질문·자유에서 닉네임을 공개한 글은 다른 게시판처럼 보인다
  if (!isAnonymousBoard(base.categoryId) || base.showNickname === true) return base

  // 1.0.7부터 새 익명 글은 배지 종류(anonBadgeKind: 학생/직장인 인증/학부모)만 남는다. 학교 이름·인증 배지는 지운다
  return {
    ...base,
    authorNickname: null,
    authorPhotoURL: null,
    authorSchoolId: null,
    authorSchoolName: null,
    authorWorkplaceVerified: false,
    authorWorkplaceUnverified: false,
    authorSchoolUnverified: false,
    authorInstagramVerified: false,
    authorParent: false,
    authorEmail: isAuthor ? post.authorEmail : '',
    authorUid: isAuthor ? post.authorUid : '',
  }
}

/** 익명 게시판 댓글 — 표시명·프로필을 숨김 */
export function sanitizeAnonymousCommunityComment(
  comment: CommunityComment,
  viewerUid?: string | null,
): CommunityComment {
  const isAuthor = isViewerAuthor(comment.authorUid, viewerUid)

  return {
    ...comment,
    authorNickname: null,
    authorPhotoURL: null,
    authorSchoolId: null,
    authorWorkplaceVerified: false,
    authorWorkplaceUnverified: false,
    authorSchoolUnverified: false,
    authorInstagramVerified: false,
    authorParent: false,
    authorEmail: isAuthor ? comment.authorEmail : '',
    authorUid: isAuthor ? comment.authorUid : '',
  }
}

/** 일반 게시판 댓글 — 작성자 이메일은 본인에게만 */
export function hideCommentAuthorEmail(
  comment: CommunityComment,
  viewerUid?: string | null,
): CommunityComment {
  return isViewerAuthor(comment.authorUid, viewerUid) ? comment : { ...comment, authorEmail: '' }
}

/**
 * 질문·자유 feed (owner 2026-12-10) response fields, added on top of the old ones (old app builds keep reading
 * authorNickname / showNickname): `author` = { nickname, avatarUrl } of a post that shows its author, null on
 * anonymous posts (everything written anonymously before the feed stays anonymous); `space` = the post's space.
 * Call after sanitizeAnonymousCommunityPost / finalizePost.
 */
export function withFeedAuthor<T extends CommunityPost>(
  post: T,
): T & { author?: { nickname: string; avatarUrl: string | null } | null; space?: CommunitySpace; showAuthor?: boolean } {
  // 피드 board only — 질문·자유 and the other boards answer exactly as before the feed
  if (!isFeedBoard(post.categoryId)) return post
  const anonymous = post.showNickname !== true
  const nickname = anonymous ? '' : post.authorNickname?.trim() || ''
  const author = nickname ? { nickname, avatarUrl: post.authorPhotoURL?.trim() || null } : null
  return { ...post, author, space: postCommunitySpace(post), showAuthor: post.showAuthor === true }
}

/**
 * 피드 comments (owner 2026-12-10): comments on board 'feed' store `showAuthor: true` and show the writer's nickname
 * + avatar. 질문·자유 ('anonymous') comments are always anonymous, as before. Other boards always show the commenter.
 */
export function commentShowsAuthor(
  comment: Pick<CommunityComment, 'showAuthor'>,
  categoryId: string | null | undefined,
): boolean {
  if (!categoryId || !isAnonymousBoard(categoryId)) return true
  return isFeedBoard(categoryId) && comment.showAuthor === true
}

/** Whether a post shows its writer (질문·자유 posts only when the nickname was made public). */
export function postShowsAuthor(post: Pick<CommunityPost, 'categoryId' | 'showNickname'> | null | undefined): boolean {
  if (!post) return false
  return !isAnonymousBoard(post.categoryId) || post.showNickname === true
}

/**
 * Response fields added on top of the old ones (old app builds keep reading authorNickname / authorPhotoURL):
 * `author` = { nickname, avatarUrl } or null for anonymous / deleted / hidden comments, and `isPostAuthor` when the
 * commenter wrote the post — only when both the post and the comment show their writer, so it never links an
 * anonymous post or comment to a nickname. `authorUid` must still be the real one (call before any uid masking
 * of shown comments; anonymous comments get no flag anyway).
 */
export function withCommentAuthor<T extends CommunityComment>(
  comment: T,
  {
    categoryId,
    post,
  }: {
    categoryId: string | null | undefined
    post: Pick<CommunityPost, 'categoryId' | 'showNickname' | 'authorUid'> | null | undefined
  },
): T & { author: { nickname: string; avatarUrl: string | null } | null; isPostAuthor?: boolean } {
  const shows = commentShowsAuthor(comment, categoryId) && comment.status === 'open'
  const nickname = shows ? comment.authorNickname?.trim() || '' : ''
  const author = nickname ? { nickname, avatarUrl: comment.authorPhotoURL?.trim() || null } : null
  const isPostAuthor = Boolean(
    author &&
      !comment.authorDeleted &&
      comment.authorUid &&
      post?.authorUid &&
      comment.authorUid === post.authorUid &&
      postShowsAuthor(post),
  )
  return { ...comment, author, ...(isPostAuthor ? { isPostAuthor: true } : {}) }
}
