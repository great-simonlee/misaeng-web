import type { CommunityPost } from '@/types/nyc'

/*
 * 피드 필터 (owner 12-10): GET /api/community?board=feed&limit=…
 *   topic=<저장된 한국어 주제>        한 주제 (주제 태그를 눌러 연 화면)
 *   topics=a,b                       여러 주제 (필터 시트) — topic 과 같이 오면 둘 다 만족해야 한다
 *   type=poll|question|unresolved|photo|attachment   (쉼표로 여러 개 = 모두 만족)
 *   sort=popular                     최근 7일 글을 댓글+추천+투표 수로, 그다음 예전 글은 최신순
 * 공간(space) 필터와 차단·신고 숨김은 그대로 먼저 적용된다. 페이지는 pageAfter 커서 그대로.
 */

export const FEED_TYPE_FILTERS = ['poll', 'question', 'unresolved', 'photo', 'attachment'] as const
export type FeedTypeFilter = (typeof FEED_TYPE_FILTERS)[number]

export type FeedFilters = {
  topic?: string
  topics: string[]
  types: FeedTypeFilter[]
  sort: 'newest' | 'popular'
}

const POPULAR_WINDOW_MS = 7 * 24 * 60 * 60 * 1000

export function readFeedFilters(params: URLSearchParams): FeedFilters {
  const list = (key: string) =>
    (params.get(key) || '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean)
      .slice(0, 20)
  const topic = params.get('topic')?.trim() || undefined
  const types = list('type').filter((value): value is FeedTypeFilter =>
    (FEED_TYPE_FILTERS as readonly string[]).includes(value),
  )
  return {
    topic,
    topics: [...new Set(list('topics'))],
    types: [...new Set(types)],
    sort: params.get('sort') === 'popular' ? 'popular' : 'newest',
  }
}

/** 피드 사진: thumbnailUrl (첫 사진) 또는 본문 <img> (앱 CommunityPost.feedPhotos 와 같은 규칙) */
function hasPhotos(post: CommunityPost): boolean {
  return Boolean(post.thumbnailUrl) || /<img[^>]+src="[^"]+"/i.test(String(post.contentHtml || ''))
}

export function matchesFeedFilters(post: CommunityPost, filters: FeedFilters): boolean {
  const topic = String(post.location || '').trim()
  if (filters.topic && topic !== filters.topic) return false
  if (filters.topics.length && !filters.topics.includes(topic)) return false
  for (const type of filters.types) {
    if (type === 'poll' && !post.poll) return false
    if (type === 'question' && !post.isQuestion) return false
    if (type === 'unresolved' && !(post.isQuestion && !post.adoptedCommentId)) return false
    if (type === 'photo' && !hasPhotos(post)) return false
    if (type === 'attachment' && !post.attachment) return false
  }
  return true
}

/** Written in the last 7 days (the only posts 인기순 scores; older ones follow newest first). */
export function isInFeedPopularWindow(post: Pick<CommunityPost, 'createdAt'>, now = Date.now()): boolean {
  return (post.createdAt || 0) >= now - POPULAR_WINDOW_MS
}

/**
 * 인기순: 최근 7일 안에 쓴 글은 (댓글 + 추천 + 투표한 사람) 많은 순, 같으면 최신 글 먼저.
 * 7일보다 오래된 글은 그 뒤에 최신순. posts 는 counts 가 채워져 있어야 한다 (enrichStoredCommunityPostCounts).
 */
export function sortFeedPopular<T extends CommunityPost>(
  posts: T[],
  voters: Map<string, number>,
  now = Date.now(),
): T[] {
  const since = now - POPULAR_WINDOW_MS
  const score = (post: T) =>
    (post.createdAt || 0) >= since
      ? (post.commentCount || 0) + (post.recommendCount || 0) + (voters.get(post.id) || 0)
      : -1
  return [...posts].sort((a, b) => score(b) - score(a) || (b.createdAt || 0) - (a.createdAt || 0) || (a.id < b.id ? -1 : 1))
}
