/**
 * Community spaces (owner 2026-12-10): the 질문·자유 feed is split per space and the spaces never see each other's
 * posts. Spaces are country communities (owner 2026-12-11): a member picks one after signup and the app switches to
 * its own language (English stays available).
 *
 *   ko (Korea)   → UI ko | en
 *   vi (Vietnam) → UI vi | en
 *   cn (China)   → UI zh-Hans | en (app only; the website has no Chinese UI)
 *   tw (Taiwan)  → UI zh-Hant | en (app only)
 *   ja (Japan)   → UI ja | en (app only; the website has no Japanese UI)
 *   th (Thailand) → UI th | en (owner 2026-12-14, app only; the website has no Thai UI)
 *   global       → UI en (owner 2026-12-12: every other country, one English community)
 *
 * Stored on the profile JSON as `communitySpace` (Storage {uid}/profile.json — profiles are not a SQL table) and on
 * 질문·자유 posts as `space`. Posts written before the split have no `space`: they are Korean-space posts.
 * Only the 피드 board (categoryId 'feed') is split; 질문·자유 ('anonymous') and the other boards stay shared.
 */
import { isFeedBoard } from '@lib/constants/nyc'
import type { AppLocale } from '@lib/i18n/locales'

export const COMMUNITY_SPACES = ['ko', 'vi', 'cn', 'tw', 'ja', 'th', 'global'] as const
export type CommunitySpace = (typeof COMMUNITY_SPACES)[number]

/** The space guests and posts from before the split belong to */
export const DEFAULT_COMMUNITY_SPACE: CommunitySpace = 'ko'

/** UI languages allowed in each space, native first (zh-Hans / zh-Hant / ja / th exist in the app only) */
export const SPACE_LOCALES: Record<CommunitySpace, readonly AppLocale[]> = {
  ko: ['ko', 'en'],
  vi: ['vi', 'en'],
  cn: ['zh-Hans', 'en'],
  tw: ['zh-Hant', 'en'],
  ja: ['ja', 'en'],
  th: ['th', 'en'],
  global: ['en'],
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

/** The language to switch to when the current one is not allowed in the space (ko → ko, vi → vi, cn → zh-Hans, tw → zh-Hant, ja → ja, th → th) */
export function nativeLocaleOfSpace(space: CommunitySpace): AppLocale {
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

/** Is this board split per space (only the 피드 'feed') */
export function isSpaceScopedBoard(boardId: string | null | undefined): boolean {
  return isFeedBoard(boardId)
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
