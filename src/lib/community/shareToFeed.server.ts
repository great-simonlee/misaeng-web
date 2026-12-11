import { after } from 'next/server'
import type { Locale } from '@lib/i18n/locales'
import type { getSupabaseProfile } from '@lib/supabase/profile.server'
import { isShareToFeedBoard, type ShareToFeedBoard } from '@lib/community/attachment'
import { findBlockedContent } from '@lib/community/contentFilter'
import { isHeldPost } from '@lib/community/heldPosts'
import { isModerationHidden } from '@lib/community/moderation'
import { profileCommunitySpace } from '@lib/community/space'
import { getStoredCommunityPost, patchStoredCommunityPost, saveStoredCommunityPost } from '@lib/supabase/community.server'
import { notifyNewBoardPost } from '@lib/push/boardAlerts.server'
import type { CommunityPost } from '@/types/nyc'

/*
 * "피드에도 공유" (owner 12-10). After a 맛집 후기 / 중고거래 / 면접·취업 후기 / 비자 후기 is written, the composer can ask
 * the server to also post it on the feed (board 'feed'): a short text + an attachment card `{ kind: 'post', id }` that
 * opens the original. POST /api/community takes `shareToFeed: { text? }`; POST /api/community/<id>/share-to-feed does
 * the same for an existing post (a retry).
 *
 * - Author = the original's author, shown by nickname (showAuthor) even when the original hid it — the composers warn.
 * - Space = the author's community space (none → skipped, "no_space"). Topic = by board (일상 / 중고·나눔 / 취업·인턴 /
 *   비자·신분).
 * - No points for the share post (onPostCreated is not called) and no second staff push; the feed new-post alert stays.
 * - Idempotent per original: the feed post id is derived from the original (`<id>_feed`) and stored on the original as
 *   `sharedFeedPostId`, so retries return the same feed post.
 * - Held originals (workplace verification pending) are never shared ("held").
 */

export const SHARE_TEXT_MAX = 200
const FEED_TITLE_MAX = 40

export type ShareSkippedReason = 'held' | 'no_space' | 'content_blocked' | 'not_shareable' | 'not_found' | 'failed'

export type ShareToFeedResult =
  | { shared: true; feedPostId: string; alreadyShared?: boolean }
  | { shared: false; shareSkippedReason: ShareSkippedReason }

/** The feed topic (stored in `location`) a share gets. */
const SHARE_TOPICS: Record<ShareToFeedBoard, string> = {
  food: '일상',
  marketplace: '중고·나눔',
  'job-review': '취업·인턴',
  status: '비자·신분',
  'cpt-opt': '비자·신분',
}

/** Default text when the composer sends none (the apps prefill the same wording, editable). */
const DEFAULT_TEXT: Record<ShareToFeedBoard, Record<Locale, string>> = {
  food: { ko: '맛집 후기 남겼어요 — {title}', en: 'I left a food review — {title}', vi: 'Mình vừa viết review quán ăn — {title}' },
  marketplace: { ko: '중고거래 올렸어요 — {title}', en: 'I posted on the marketplace — {title}', vi: 'Mình vừa đăng bán đồ — {title}' },
  'job-review': {
    ko: '면접 후기 남겼어요 — {title}',
    en: 'I shared an interview review — {title}',
    vi: 'Mình vừa viết review phỏng vấn — {title}',
  },
  status: { ko: '비자 후기 남겼어요 — {title}', en: 'I shared a visa review — {title}', vi: 'Mình vừa chia sẻ review visa — {title}' },
  'cpt-opt': { ko: '비자 후기 남겼어요 — {title}', en: 'I shared a visa review — {title}', vi: 'Mình vừa chia sẻ review visa — {title}' },
}

export function defaultShareText(board: ShareToFeedBoard, title: string, locale: Locale): string {
  const template = DEFAULT_TEXT[board][locale] ?? DEFAULT_TEXT[board].ko
  return template.replace('{title}', title.trim()).slice(0, SHARE_TEXT_MAX)
}

/** `shareToFeed` from a request body: `undefined` = not asked; `{ text }` (text may be empty → default). */
export function parseShareToFeedInput(raw: unknown): { text: string } | undefined {
  if (raw == null || raw === false) return undefined
  if (raw === true) return { text: '' }
  if (typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const text = (raw as Record<string, unknown>).text
  return { text: typeof text === 'string' ? text : '' }
}

/** The id of the feed post made for an original (one per original). */
export function shareFeedPostId(originalId: string): string {
  return `${originalId}_feed`
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function textToHtml(text: string): string {
  return text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join('')
}

function titleFromText(text: string): string {
  const line = text.split(/\n/)[0]?.trim() ?? ''
  return line.length > FEED_TITLE_MAX ? `${line.slice(0, FEED_TITLE_MAX - 1)}…` : line
}

/**
 * Posts `original` on the feed for its author (see the top of this file). `profile` = the author's profile (space,
 * nickname, photo); `locale` = the writing screen's language (default text + sourceLocale).
 */
export async function shareCommunityPostToFeed(input: {
  original: CommunityPost
  profile: Awaited<ReturnType<typeof getSupabaseProfile>> | null | undefined
  text: string
  locale: Locale
}): Promise<ShareToFeedResult> {
  const { original, profile, locale } = input
  if (!isShareToFeedBoard(original.categoryId)) return { shared: false, shareSkippedReason: 'not_shareable' }
  if (isHeldPost(original)) return { shared: false, shareSkippedReason: 'held' }
  // A hidden original (reports / ERP) would only show a "missing" card on the feed
  if (original.status !== 'open' || isModerationHidden(original)) return { shared: false, shareSkippedReason: 'not_shareable' }

  const feedPostId = shareFeedPostId(original.id)
  // Idempotent: already shared (stored on the original, or the derived post exists from an interrupted run)
  const existing = await getStoredCommunityPost(original.sharedFeedPostId || feedPostId).catch(() => null)
  if (existing && existing.categoryId === 'feed') {
    if (original.sharedFeedPostId !== existing.id) {
      await patchStoredCommunityPost(original.id, { sharedFeedPostId: existing.id }).catch(() => false)
    }
    return { shared: true, feedPostId: existing.id, alreadyShared: true }
  }

  const space = profileCommunitySpace(profile)
  if (!space) return { shared: false, shareSkippedReason: 'no_space' }

  const board = original.categoryId
  const label = original.title || original.placeName || original.location || ''
  const text = (input.text.trim() || defaultShareText(board, label, locale)).slice(0, SHARE_TEXT_MAX).trim()
  if (!text || findBlockedContent(text)) return { shared: false, shareSkippedReason: 'content_blocked' }

  const now = Date.now()
  const nickname = (typeof profile?.nickname === 'string' && profile.nickname.trim()) || original.authorNickname || null
  const photo = (typeof profile?.photoURL === 'string' && profile.photoURL.trim()) || null
  const schoolId = (typeof profile?.verifiedSchoolId === 'string' && profile.verifiedSchoolId.trim()) || null
  const schoolName = (typeof profile?.verifiedSchoolName === 'string' && profile.verifiedSchoolName.trim()) || null
  const contentHtml = textToHtml(text)
  const post: CommunityPost = {
    id: feedPostId,
    showNickname: true,
    showAuthor: true,
    space,
    attachment: { kind: 'post', id: original.id },
    isQuestion: false,
    adoptedCommentId: null,
    adoptedAt: null,
    sharedFromPostId: original.id,
    sourceLocale: locale,
    categoryId: 'feed',
    city: null,
    title: titleFromText(text),
    contentHtml,
    description: text.slice(0, 240),
    location: SHARE_TOPICS[board],
    detail: '',
    authorUid: original.authorUid,
    authorEmail: original.authorEmail,
    authorNickname: nickname,
    authorPhotoURL: photo,
    authorSchoolId: schoolId,
    authorSchoolName: schoolName,
    createdAt: now,
    updatedAt: now,
    status: 'open',
    viewCount: 0,
    recommendCount: 0,
    commentCount: 0,
    beenThereCount: 0,
    thumbnailUrl: null,
    partySize: null,
    totalSpend: null,
    tipIncluded: null,
    waitMinutes: null,
    foodCategory: null,
    foodCategories: [],
    menuItems: [],
    galleryPhotos: [],
    placeId: null,
    placeName: null,
    latitude: null,
    longitude: null,
    cptOptType: null,
    cptOptTimeline: [],
    cptOptTips: null,
    jobReviewType: null,
    jobReviewTimeline: [],
    jobReviewTips: null,
    jobReviewIndustry: null,
    jobReviewOutcome: null,
    jobReviewQuestionsOpen: null,
    jobReviewCoffeeChatOpen: null,
    jobReviewMentorConsent: null,
    companyId: null,
    roommateLookingFor: null,
    roommateBudgetMax: null,
    roommateMoveInDate: null,
    roommateMoveOutDate: null,
    guestAuthor: null,
  }
  try {
    const saved = await saveStoredCommunityPost(post)
    await patchStoredCommunityPost(original.id, { sharedFeedPostId: saved.id })
    // The feed new-post alert (Super Admin only today). No points, no second staff push (the original sent one).
    after(() => notifyNewBoardPost(saved))
    return { shared: true, feedPostId: saved.id }
  } catch (error) {
    console.error('Share-to-feed create error:', error)
    return { shared: false, shareSkippedReason: 'failed' }
  }
}
