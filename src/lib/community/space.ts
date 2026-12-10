/**
 * Community spaces (owner 2026-12-10): the 질문·자유 feed is split per space and the spaces never see each other's
 * posts. A member picks a space after signup, then a UI language allowed in that space.
 *
 *   ko (Korean)     → UI ko | en
 *   vi (Vietnamese) → UI vi | en
 *   ja (Japanese)   → UI en only (no Japanese UI yet)
 *
 * Stored on the profile JSON as `communitySpace` (Storage {uid}/profile.json — profiles are not a SQL table) and on
 * 질문·자유 posts as `space`. Posts written before the split have no `space`: they are Korean-space posts.
 * Only the 질문·자유 board (categoryId 'anonymous') is split; the other boards stay shared.
 */
import { isAnonymousBoard } from '@lib/constants/nyc'
import type { Locale } from '@lib/i18n/locales'

export const COMMUNITY_SPACES = ['ko', 'vi', 'ja'] as const
export type CommunitySpace = (typeof COMMUNITY_SPACES)[number]

/** The space guests and posts from before the split belong to */
export const DEFAULT_COMMUNITY_SPACE: CommunitySpace = 'ko'

/** UI languages allowed in each space, native first */
export const SPACE_LOCALES: Record<CommunitySpace, readonly Locale[]> = {
  ko: ['ko', 'en'],
  vi: ['vi', 'en'],
  ja: ['en'],
}

/** 409 code of POST /api/community when the member has not picked a space yet */
export const COMMUNITY_SPACE_REQUIRED_CODE = 'COMMUNITY_SPACE_REQUIRED'

export function isCommunitySpace(value: unknown): value is CommunitySpace {
  return typeof value === 'string' && (COMMUNITY_SPACES as readonly string[]).includes(value)
}

export function parseCommunitySpace(value: unknown): CommunitySpace | null {
  const raw = typeof value === 'string' ? value.trim().toLowerCase() : ''
  return isCommunitySpace(raw) ? raw : null
}

export function isLocaleAllowedInSpace(space: CommunitySpace, locale: string | null | undefined): boolean {
  return Boolean(locale) && (SPACE_LOCALES[space] as readonly string[]).includes(String(locale))
}

/** The language to switch to when the current one is not allowed in the space (ko → ko, vi → vi, ja → en) */
export function nativeLocaleOfSpace(space: CommunitySpace): Locale {
  return SPACE_LOCALES[space][0]
}

/** The member's picked space, or null when they have not picked one yet (brand-new account) */
export function profileCommunitySpace(profile: { communitySpace?: string | null } | null | undefined): CommunitySpace | null {
  return parseCommunitySpace(profile?.communitySpace)
}

/** The feed a viewer sees: their space, guests and members who have not picked one see the Korean space */
export function viewerCommunitySpace(profile: { communitySpace?: string | null } | null | undefined): CommunitySpace {
  return profileCommunitySpace(profile) ?? DEFAULT_COMMUNITY_SPACE
}

/** Is this board split per space (only 질문·자유) */
export function isSpaceScopedBoard(boardId: string | null | undefined): boolean {
  return Boolean(boardId) && isAnonymousBoard(String(boardId))
}

/** A post's space (posts from before the split → ko) */
export function postCommunitySpace(post: { space?: string | null }): CommunitySpace {
  return parseCommunitySpace(post.space) ?? DEFAULT_COMMUNITY_SPACE
}

/**
 * Can the viewer see this post: boards other than 질문·자유 are shared; 질문·자유 posts only in their own space.
 * The author always sees their own post (e.g. after moving to another space, to edit or delete it).
 */
export function isPostVisibleInSpace(
  post: { categoryId: string; space?: string | null; authorUid?: string | null },
  viewer: { uid?: string | null; space: CommunitySpace },
): boolean {
  if (!isSpaceScopedBoard(post.categoryId)) return true
  if (viewer.uid && post.authorUid && viewer.uid === post.authorUid) return true
  return postCommunitySpace(post) === viewer.space
}
