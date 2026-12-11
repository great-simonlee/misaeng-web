import type { AttachmentView } from '@lib/community/attachment'
import { ANONYMOUS_TITLE_MAX } from '@lib/constants/anonymousTopics'
import type { CityId } from '@lib/constants/cities'
import type { PollView } from '@lib/community/poll'
import type { CommunityPost } from '@/types/nyc'

/**
 * 피드 (owner 12-10): the 질문·자유 board as one newest-first feed per community space. The server picks the space
 * from the signed-in member (guests → Korean space); response fields on top of CommunityPost: `author` (null on legacy
 * anonymous posts), `poll` (PollView), `attachment` (snapshot), `isQuestion` / `adoptedCommentId` / `adoptedAt`.
 */
export type FeedAuthor = { nickname: string; avatarUrl: string | null }

export type FeedPost = Omit<CommunityPost, 'poll' | 'attachment'> & {
  author?: FeedAuthor | null
  poll?: PollView | null
  attachment?: AttachmentView | null
}

export type FeedPage = { items: FeedPost[]; nextCursor: string | null; total: number }

export const FEED_PAGE_SIZE = 20
export { FEED_PHOTO_MAX } from '@lib/community/feedWeb'

/** One page of the feed (full posts: the list view would cut photos to one) */
export async function fetchFeedPage(
  city: CityId,
  cursor: string | null,
  signal?: AbortSignal,
): Promise<FeedPage> {
  const params = new URLSearchParams({ board: 'feed', city, limit: String(FEED_PAGE_SIZE) })
  if (cursor) params.set('cursor', cursor)
  const res = await fetch(`/api/community?${params.toString()}`, { cache: 'no-store', signal })
  if (!res.ok) throw new Error('feed page failed')
  const data = (await res.json().catch(() => null)) as {
    posts?: FeedPost[]
    nextCursor?: string | null
    total?: number
  } | null
  return {
    items: Array.isArray(data?.posts) ? data.posts : [],
    nextCursor: data?.nextCursor ?? null,
    total: typeof data?.total === 'number' ? data.total : 0,
  }
}

/** Error with the server's message and code (POLL_CLOSED, ADOPT_LOCKED, COMMUNITY_SPACE_REQUIRED, …) */
export class FeedRequestError extends Error {
  readonly status: number
  readonly code: string | null
  constructor(message: string, status: number, code: string | null) {
    super(message)
    this.name = 'FeedRequestError'
    this.status = status
    this.code = code
  }
}

async function send<T>(url: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = (await res.json().catch(() => null)) as (T & { error?: string; code?: string }) | null
  if (!res.ok || !data) {
    throw new FeedRequestError(data?.error || 'Request failed', res.status, data?.code ?? null)
  }
  return data
}

/** Sets / changes my vote (`[]` takes it back). Returns the poll as I now see it. */
export async function voteFeedPoll(postId: string, optionIds: string[]): Promise<PollView | null> {
  const url = `/api/community/${encodeURIComponent(postId)}/poll/vote`
  const data =
    optionIds.length > 0
      ? await send<{ poll: PollView | null }>(url, 'POST', { optionIds })
      : await send<{ poll: PollView | null }>(url, 'DELETE')
  return data.poll
}

export type Adoption = { adoptedCommentId: string | null; adoptedAt: number | null; undoUntil: number | null }

export function adoptFeedAnswer(postId: string, commentId: string): Promise<Adoption> {
  return send<Adoption>(`/api/community/${encodeURIComponent(postId)}/adopt`, 'POST', { commentId })
}

export function undoFeedAdoption(postId: string): Promise<Adoption> {
  return send<Adoption>(`/api/community/${encodeURIComponent(postId)}/adopt`, 'DELETE')
}

export type FeedPollInput = { options: string[]; multi: boolean; durationDays: 1 | 3 | 7 }

export type FeedCreateInput = {
  city: CityId
  text: string
  topic: string
  photos: string[]
  poll: FeedPollInput | null
  isQuestion: boolean
}

/** The first line, cut to the old title limit: the server still keeps a title for lists, search and pushes. */
export function feedTitleFromText(text: string): string {
  const line = text.split(/\r?\n/).find((item) => item.trim())?.trim() ?? ''
  const chars = Array.from(line)
  return chars.length > ANONYMOUS_TITLE_MAX ? `${chars.slice(0, ANONYMOUS_TITLE_MAX - 1).join('')}…` : line
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** Plain text → one <p> per line (blank lines kept as empty paragraphs), like the app's WriteText.html */
export function feedTextToHtml(text: string): string {
  return text
    .trim()
    .split(/\r?\n/)
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join('')
}

/** New feed post under the member's nickname (409 COMMUNITY_SPACE_REQUIRED when no space is picked yet) */
export async function createFeedPost(input: FeedCreateInput): Promise<FeedPost> {
  const text = input.text.trim()
  const body: Record<string, unknown> = {
    categoryId: 'feed',
    city: input.city,
    title: feedTitleFromText(text),
    contentHtml: feedTextToHtml(text),
    location: input.topic,
    detail: '',
    showNickname: true,
  }
  if (input.poll) {
    body.poll = input.poll
  } else {
    if (input.isQuestion) body.isQuestion = true
    if (input.photos.length > 0) {
      body.thumbnailUrl = input.photos[0]
      body.galleryPhotos = input.photos.map((imageUrl, index) => ({ id: `photo-${index + 1}`, imageUrl, caption: '' }))
    }
  }
  const data = await send<{ post: FeedPost }>('/api/community', 'POST', body)
  return data.post
}

/** Edit: text + topic (photos, poll, question and attachment stay as created) */
export async function updateFeedPost(id: string, input: { text: string; topic: string }): Promise<FeedPost> {
  const text = input.text.trim()
  const data = await send<{ post: FeedPost }>(`/api/community/${encodeURIComponent(id)}`, 'PATCH', {
    title: feedTitleFromText(text),
    contentHtml: feedTextToHtml(text),
    location: input.topic,
    detail: '',
  })
  return data.post
}

/** Photos of a feed post: the uploaded gallery (and cover), then any image in the body */
export function feedPhotos(post: Pick<CommunityPost, 'galleryPhotos' | 'thumbnailUrl' | 'contentHtml'>): string[] {
  const gallery = (post.galleryPhotos ?? []).map((photo) => photo.imageUrl)
  const inline = Array.from((post.contentHtml || '').matchAll(/<img[^>]+src="([^"]+)"/g)).map((match) => match[1])
  const seen = new Set<string>()
  return [...gallery, ...(gallery.length === 0 && post.thumbnailUrl ? [post.thumbnailUrl] : []), ...inline].filter(
    (url) => Boolean(url) && !seen.has(url) && Boolean(seen.add(url)),
  )
}

/** The post's text (description = plain summary; detail pages have the full body) */
export function feedPlainText(post: Pick<CommunityPost, 'description' | 'contentHtml'>): string {
  const fromHtml = post.contentHtml
    ? post.contentHtml
        .replace(/<\/(p|div|li|h\d)>/gi, '\n')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&amp;/g, '&')
    : ''
  return (fromHtml.trim() || post.description || '').trim()
}

/** The title shows above the text only when it isn't just the text's first words (feed posts have none of their own) */
export function feedTitle(post: Pick<CommunityPost, 'title'>, text: string): string | null {
  const title = (post.title || '').trim()
  if (!title) return null
  const prefix = title.endsWith('…') ? title.slice(0, -1) : title
  return text.startsWith(prefix) ? null : title
}
