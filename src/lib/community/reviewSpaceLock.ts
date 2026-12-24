/*
 * Other-community reviews are Premium (owner 2026-12-15).
 *
 * Interview / job (면접·취업 후기, board 'job-review') and visa / status (CPT · OPT · H-1B · green card, board
 * 'status' + its legacy ids) reviews written by a member of ANOTHER community space are Premium-only:
 *   - the review's space = `authorSpace` stamped on the post when it was written, else the author's CURRENT space
 *     (analytics_user_space mirror; unknown → 'ko', like guests and posts from before the spaces);
 *   - the viewer's space = their community, except that a phone used by several accounts counts as one person: the
 *     community of the EARLIEST-created account seen on that phone (account_devices, supabase/account_devices.sql);
 *     guests → 'ko';
 *   - Global follows the same rule (Global members read Global reviews free);
 *   - the author always reads their own review; Premium members read everything.
 *   - the author's identity (nickname, photo, school, badges) and coffee chat stay inside their own community, for
 *     Premium members too (hiddenAuthorPatch); the async career question works across communities.
 * A locked review keeps only non-identifying facts (company, role, type, result, dates, counts) — no body, stage
 * notes, tips, nickname, photo, school or author id (lockedReviewPatch).
 *
 * Pure module (no imports at runtime) so node:test runs it: reviewSpaceLock.test.mjs.
 */

export const REVIEW_SPACES = ['ko', 'vi', 'cn', 'tw', 'ja', 'th', 'global'] as const
export type ReviewSpace = (typeof REVIEW_SPACES)[number]
export const DEFAULT_REVIEW_SPACE: ReviewSpace = 'ko'

/** `lockReason` of a review locked because it is from another community (the verification gate uses 'verification') */
export const PREMIUM_LOCK_REASON = 'premium'
/** 403 code of endpoints that refuse a locked review (comments) */
export const REVIEW_PREMIUM_REQUIRED_CODE = 'REVIEW_PREMIUM_REQUIRED'

export function parseReviewSpace(value: unknown): ReviewSpace | null {
  const raw = typeof value === 'string' ? value.trim().toLowerCase() : ''
  return (REVIEW_SPACES as readonly string[]).includes(raw) ? (raw as ReviewSpace) : null
}

const LEGACY_STATUS_BOARDS = ['status', 'cpt-opt', 'visa', 'green-card']

/** Boards whose reviews are space-locked: 면접·취업 후기 + 비자 (status, legacy ids included) */
export function isSpaceLockedReviewBoard(categoryId: unknown): boolean {
  return categoryId === 'job-review' || (typeof categoryId === 'string' && LEGACY_STATUS_BOARDS.includes(categoryId))
}

/** The community a review belongs to: stamped at writing time, else the author's current one, else ko. */
export function reviewAuthorSpace(
  post: { authorSpace?: unknown; authorUid?: string | null },
  authorSpaces: ReadonlyMap<string, string | null>,
): ReviewSpace {
  const stamped = parseReviewSpace(post.authorSpace)
  if (stamped) return stamped
  const uid = String(post.authorUid || '').trim()
  return (uid && parseReviewSpace(authorSpaces.get(uid))) || DEFAULT_REVIEW_SPACE
}

export type DevicePeer = { uid: string; createdAt: number | null; space: string | null }

/**
 * The viewer's community for free review access: their own one, or — when their phone was also used by other
 * accounts — the community of the earliest-created of those accounts (the viewer included). Accounts with an unknown
 * creation time never win over a known one; a peer that has not picked a community counts as 'ko'.
 */
export function effectiveReviewSpace(own: ReviewSpace, viewerUid: string | null, peers: DevicePeer[]): ReviewSpace {
  if (!viewerUid || peers.length === 0) return own
  let first: DevicePeer | null = null
  for (const peer of peers) {
    if (!peer.uid) continue
    if (!first) {
      first = peer
      continue
    }
    const a = peer.createdAt ?? Number.POSITIVE_INFINITY
    const b = first.createdAt ?? Number.POSITIVE_INFINITY
    if (a < b || (a === b && peer.uid < first.uid)) first = peer
  }
  if (!first || first.uid === viewerUid) return own
  return parseReviewSpace(first.space) ?? DEFAULT_REVIEW_SPACE
}

export type ReviewSpaceViewer = {
  uid: string | null
  /** effectiveReviewSpace of the viewer (guests → ko) */
  space: ReviewSpace
  premium: boolean
  /** author uid → their current community (null = not picked) */
  authorSpaces: ReadonlyMap<string, string | null>
}

/** Another community's review for this viewer (Premium or not), and the viewer is not its author */
export function isOtherCommunityReview(
  post: { categoryId: string; authorUid?: string | null; authorSpace?: unknown },
  viewer: ReviewSpaceViewer | null | undefined,
): boolean {
  if (!viewer) return false
  if (!isSpaceLockedReviewBoard(post.categoryId)) return false
  if (viewer.uid && post.authorUid && viewer.uid === post.authorUid) return false
  return reviewAuthorSpace(post, viewer.authorSpaces) !== viewer.space
}

/** Is this review locked for this viewer (other community, not Premium, not the author) */
export function isReviewSpaceLocked(
  post: { categoryId: string; authorUid?: string | null; authorSpace?: unknown },
  viewer: ReviewSpaceViewer | null | undefined,
): boolean {
  if (!viewer || viewer.premium) return false
  return isOtherCommunityReview(post, viewer)
}

/**
 * The author of another community's review, for everyone incl. Premium (owner 2026-12-15): no nickname, photo,
 * school, badges or author id, and no coffee chat — those stay inside the author's own community. The async career
 * question (선배에게 묻기, jobReviewQuestionsOpen) stays: it goes by post id, so the author is never revealed.
 */
export function hiddenAuthorPatch() {
  return {
    authorUid: '',
    authorEmail: '',
    authorNickname: null,
    authorNicknameTemporary: undefined,
    authorPhotoURL: null,
    authorSchoolId: null,
    authorSchoolName: null,
    authorWorkplaceVerified: false,
    authorWorkplaceUnverified: false,
    authorSchoolUnverified: false,
    authorInstagramVerified: false,
    authorParent: false,
    authorDeleted: undefined,
    anonBadgeKind: null,
    guestAuthor: null,
    proxyAuthor: null,
    authorSpace: undefined,
    // the author's own feed post of this review ("피드에도 공유") shows their nickname
    sharedFeedPostId: null,
    jobReviewCoffeeChatOpen: false,
    authorHidden: true,
  }
}

/** A short result word ("Offer", "Reject", "합격") is a fact; longer outcome text is review content. */
const SHORT_OUTCOME_MAX = 20
const shortOutcome = (value: unknown) => {
  const text = typeof value === 'string' ? value.trim() : ''
  return text.length <= SHORT_OUTCOME_MAX ? text : ''
}

type TimelineRow = { id?: unknown; date?: unknown; outcome?: unknown }

/**
 * The fields a locked review is sent with: the body, every stage note and tips emptied (stage dates kept for the
 * period / step count, a short final result kept), and nothing about the author. Applied after localization.
 */
export function lockedReviewPatch(post: {
  jobReviewTimeline?: TimelineRow[] | null
  cptOptTimeline?: TimelineRow[] | null
}) {
  return {
    contentHtml: '',
    description: '',
    jobReviewTips: null,
    cptOptTips: null,
    jobReviewTimeline: (post.jobReviewTimeline || []).map((step) => ({
      id: String(step.id ?? ''),
      date: String(step.date ?? ''),
      stageLabel: '',
      platform: '',
      documentsSubmitted: '',
      interviewRound: '',
      stageReviewHtml: '',
      outcome: shortOutcome(step.outcome),
    })),
    cptOptTimeline: (post.cptOptTimeline || []).map((step) => ({
      id: String(step.id ?? ''),
      date: String(step.date ?? ''),
      stageLabel: '',
      prepared: '',
      submitted: '',
      resultReceived: '',
      nextStep: '',
      stageReviewHtml: '',
    })),
    // the author: nothing that points at them
    ...hiddenAuthorPatch(),
    thumbnailUrl: null,
    // no way to reach the author (선배에게 묻기 / 커피챗) from a locked review
    jobReviewQuestionsOpen: false,
    jobReviewCoffeeChatOpen: false,
    jobReviewMentorConsent: null,
    bodyLocked: true,
    lockReason: PREMIUM_LOCK_REASON,
    premiumLocked: true,
  }
}
