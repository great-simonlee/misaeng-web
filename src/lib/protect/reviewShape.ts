/**
 * Review data protection — list shaping and freshness (owner 2026-12-15). Pure functions, no aliases (unit tested).
 *
 * Excerpts only in lists: no list endpoint returns whole review bodies. A list item of a protected board keeps what the
 * cards show (title, company, role, outcome, step dates / count, a short excerpt) — the full body, every step's text,
 * tips and the original-language segments come only from the detail endpoint (GET /api/community/{id}), which is
 * rate limited per member and IP (readGuard).
 *
 * Freshness: a review's year is the year of its latest dated step (the interview / application period), else the year
 * it was written. Older than two years → `freshness.stale` ("오래된 후기 (2023)") and listed after the fresh ones
 * in the default / popular orders. An explicit newest / oldest sort stays purely by date.
 */

export const LIST_EXCERPT_CHARS = 200
export const STALE_AFTER_MS = 2 * 365.25 * 24 * 60 * 60 * 1000

/** Boards whose list items are cut to excerpts (reviews, visa / status, 맛집, 중고거래). */
export const EXCERPT_BOARDS = new Set(['job-review', 'status', 'food', 'marketplace'])

type TimelineLike = { date?: string | null; stageReviewHtml?: string | null }

export type ShapablePost = {
  categoryId: string
  createdAt: number
  description?: string | null
  contentHtml?: string | null
  jobReviewTips?: string | null
  cptOptTips?: string | null
  jobReviewTimeline?: TimelineLike[] | null
  cptOptTimeline?: TimelineLike[] | null
  menuItems?: unknown[] | null
  galleryPhotos?: unknown[] | null
  i18n?: { original?: unknown } | null
  translations?: unknown
}

export type ReviewFreshness = { year: number; stale: boolean; latestAt: number }

function cut(text: string | null | undefined, max = LIST_EXCERPT_CHARS): string {
  const value = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (value.length <= max) return value
  return `${value.slice(0, max).trimEnd()}…`
}

const ISO = /^(\d{4})-(\d{1,2})-(\d{1,2})/

function dateMs(value: string | null | undefined): number | null {
  const match = ISO.exec(String(value ?? '').trim())
  if (!match) return null
  const ms = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  return Number.isFinite(ms) ? ms : null
}

/** Latest dated step of a review (interview / application period end), or null without dates. */
export function latestReviewDate(post: Pick<ShapablePost, 'jobReviewTimeline' | 'cptOptTimeline'>): number | null {
  let latest: number | null = null
  for (const entry of [...(post.jobReviewTimeline ?? []), ...(post.cptOptTimeline ?? [])]) {
    const ms = dateMs(entry?.date ?? null)
    if (ms != null && (latest == null || ms > latest)) latest = ms
  }
  return latest
}

export function reviewFreshness(
  post: Pick<ShapablePost, 'createdAt' | 'jobReviewTimeline' | 'cptOptTimeline'>,
  now = Date.now(),
): ReviewFreshness {
  const latestAt = latestReviewDate(post) ?? (Number(post.createdAt) || now)
  return { year: new Date(latestAt).getUTCFullYear(), stale: now - latestAt > STALE_AFTER_MS, latestAt }
}

/** Fresh reviews first, stale ones after — each group keeps its order (stable). */
export function demoteStaleReviews<T extends Pick<ShapablePost, 'createdAt' | 'jobReviewTimeline' | 'cptOptTimeline'>>(
  posts: T[],
  now = Date.now(),
): T[] {
  const fresh: T[] = []
  const stale: T[] = []
  for (const post of posts) (reviewFreshness(post, now).stale ? stale : fresh).push(post)
  return stale.length && fresh.length ? [...fresh, ...stale] : posts
}

/**
 * A list item without the review body: excerpt (≤ 200 chars), no body HTML, no tips, no step texts (dates, stage
 * labels, outcomes stay for the card), one menu item / photo, no original-language segments, no stored translations.
 */
export function toExcerptListPost<T extends ShapablePost>(post: T): T {
  const { translations: _translations, ...rest } = post as T & { translations?: unknown }
  void _translations
  return {
    ...rest,
    description: cut(post.description),
    contentHtml: '',
    jobReviewTips: post.jobReviewTips ? '' : post.jobReviewTips,
    cptOptTips: post.cptOptTips ? '' : post.cptOptTips,
    jobReviewTimeline: (post.jobReviewTimeline ?? []).map((step) => ({ ...step, stageReviewHtml: '' })),
    cptOptTimeline: (post.cptOptTimeline ?? []).map((step) => ({
      ...step,
      stageReviewHtml: '',
      prepared: '',
      submitted: '',
      resultReceived: '',
      nextStep: '',
    })),
    menuItems: (post.menuItems ?? []).slice(0, 1),
    galleryPhotos: (post.galleryPhotos ?? []).slice(0, 1),
    ...(post.i18n ? { i18n: { ...post.i18n, original: undefined } } : {}),
  } as unknown as T
}

/** Company reviews API `body`: the same excerpt cut (the review screen loads the full post by id). */
export function toExcerptReviewBody(body: Record<string, unknown> | null): Record<string, unknown> | null {
  if (!body) return body
  const timeline = (key: string) =>
    Array.isArray(body[key]) ? (body[key] as TimelineLike[]).map((step) => ({ ...step, stageReviewHtml: '' })) : body[key]
  return {
    ...body,
    contentHtml: '',
    description: cut(body.description as string | null),
    jobReviewTips: body.jobReviewTips ? '' : body.jobReviewTips,
    cptOptTips: body.cptOptTips ? '' : body.cptOptTips,
    jobReviewTimeline: timeline('jobReviewTimeline'),
    cptOptTimeline: timeline('cptOptTimeline'),
  }
}
