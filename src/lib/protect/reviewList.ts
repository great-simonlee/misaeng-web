import { isGatedReviewBoard } from '@lib/community/reviewAccess'

import { demoteStaleReviews, EXCERPT_BOARDS, reviewFreshness, toExcerptListPost, type ShapablePost } from './reviewShape'

/**
 * Route helpers for review data protection (owner 2026-12-15) — see reviewShape.ts for the rules.
 * Used by GET /api/community (list), GET /api/community/{id} (freshness only) and /api/companies/{slug}/reviews.
 */

/** Boards whose list requests always come back paged + as excerpts (old apps without ?limit= included). */
export function isForcedPagedBoard(board: string | null | undefined): boolean {
  return !board || isGatedReviewBoard(board)
}

/** `freshness: { year, stale }` on interview / visa reviews (other posts unchanged). */
export function withReviewFreshness<T extends ShapablePost>(post: T, now = Date.now()): T {
  if (!isGatedReviewBoard(post.categoryId)) return post
  const { year, stale } = reviewFreshness(post, now)
  return { ...post, freshness: { year, stale } }
}

/** A list item: excerpt on protected boards (reviews, visa, 맛집, 중고거래) + freshness on reviews. */
export function protectListItem<T extends ShapablePost>(post: T, now = Date.now()): T {
  const shaped = EXCERPT_BOARDS.has(post.categoryId) || isGatedReviewBoard(post.categoryId) ? toExcerptListPost(post) : post
  return withReviewFreshness(shaped, now)
}

/** Stale reviews after fresh ones — only on review boards and only for the default / popular orders. */
export function rankReviewsByFreshness<T extends ShapablePost>(
  posts: T[],
  board: string | null | undefined,
  sort: string | null | undefined,
): T[] {
  if (!board || !isGatedReviewBoard(board)) return posts
  if (sort === 'newest' || sort === 'oldest') return posts
  return demoteStaleReviews(posts)
}
