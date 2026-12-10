import { sanitizeGuestAuthorForViewer } from '@lib/community/guest'
import { isAnonymousBoard } from '@lib/constants/nyc'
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
): T & { author: { nickname: string; avatarUrl: string | null } | null; space?: CommunitySpace; showAuthor?: boolean } {
  const anonymous = isAnonymousBoard(post.categoryId) && post.showNickname !== true
  const nickname = anonymous ? '' : post.authorNickname?.trim() || ''
  const author = nickname ? { nickname, avatarUrl: post.authorPhotoURL?.trim() || null } : null
  if (!isAnonymousBoard(post.categoryId)) return { ...post, author }
  return { ...post, author, space: postCommunitySpace(post), showAuthor: post.showAuthor === true }
}
