/*
 * Feed content attachments (owner 2026-12-10). A 질문·자유 feed post can carry one Misaeng item — a housing listing,
 * a job posting, a 맛집 post or a company — shared from its detail screen (sprout "피드에 공유") or tagged from the
 * composer (Misaeng-logo button → "미생에서 첨부").
 *
 * Stored on the post JSON as `attachment: { kind, id }` (company id = its slug, 맛집 id = the food post id) and fixed
 * once created (PATCH keeps it). One per post, never together with photos or a poll.
 *
 * Read shape (AttachmentView): a snapshot expanded on every read (attachment.server.ts), so the card always shows the
 * item as it is now: `{ kind, id, title, subtitle, imageUrl, deepLink }`, or `{ kind, id, missing: true }` when the
 * item is gone (closed, removed, hidden) — the apps then show a muted "더 이상 볼 수 없는 항목이에요" card.
 */

export const ATTACHMENT_KINDS = ['housing', 'job', 'food', 'company', 'post'] as const
export type AttachmentKind = (typeof ATTACHMENT_KINDS)[number]

/** Kinds the composer's "미생에서 첨부" sheet searches (`post` is only made by "피드에도 공유", server side). */
export const PICKABLE_ATTACHMENT_KINDS = ['housing', 'job', 'food', 'company'] as const

/**
 * "피드에도 공유" (owner 12-10): after a 맛집 후기 / 중고거래 / 면접·취업 후기 / 비자 후기 is written, the server can post a
 * feed post with `attachment: { kind: 'post', id: <that post> }` (src/lib/community/shareToFeed.server.ts).
 */
export const SHARE_TO_FEED_BOARDS = ['food', 'marketplace', 'job-review', 'status', 'cpt-opt'] as const
export type ShareToFeedBoard = (typeof SHARE_TO_FEED_BOARDS)[number]

export function isShareToFeedBoard(value: unknown): value is ShareToFeedBoard {
  return typeof value === 'string' && (SHARE_TO_FEED_BOARDS as readonly string[]).includes(value)
}

export const ATTACHMENT_INVALID_CODE = 'ATTACHMENT_INVALID'

export type StoredAttachment = { kind: AttachmentKind; id: string }

export type AttachmentView =
  | {
      kind: AttachmentKind
      id: string
      title: string
      subtitle: string
      imageUrl: string | null
      /**
       * misaeng://housing/<id> · misaeng://posting/<id> · misaeng://food/<id> · misaeng://company/<slug>;
       * kind post: misaeng://food/<id> · misaeng://market/<id> · misaeng://review/<id> · misaeng://visa/<id>
       */
      deepLink: string
      /** kind post only: the original post's board (food / marketplace / job-review / status / cpt-opt) */
      board?: ShareToFeedBoard
      /** kind post only: the card's small label, localized ("미생 맛집 후기", "미생 중고거래" …) */
      label?: string
    }
  | { kind: AttachmentKind; id: string; missing: true }

export function isAttachmentKind(value: unknown): value is AttachmentKind {
  return typeof value === 'string' && (ATTACHMENT_KINDS as readonly string[]).includes(value)
}

const ID_PATTERN = /^[A-Za-z0-9_.:-]{1,120}$/

/** `{ kind, id }` from a request body or the stored post (anything malformed → null). */
export function normalizeStoredAttachment(raw: unknown): StoredAttachment | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const data = raw as Record<string, unknown>
  if (!isAttachmentKind(data.kind)) return null
  const id = String(data.id ?? '').trim()
  if (!ID_PATTERN.test(id)) return null
  return { kind: data.kind, id: data.kind === 'company' ? id.toLowerCase() : id }
}

const POST_LINK_HOST: Record<ShareToFeedBoard, string> = {
  food: 'food',
  marketplace: 'market',
  'job-review': 'review',
  status: 'visa',
  'cpt-opt': 'visa',
}

/** Where the apps open the item (same links as share links / pushes). Kind post needs the original's board. */
export function attachmentDeepLink(kind: AttachmentKind, id: string, board?: ShareToFeedBoard): string {
  const host = kind === 'job' ? 'posting' : kind === 'post' ? POST_LINK_HOST[board ?? 'food'] : kind
  return `misaeng://${host}/${encodeURIComponent(id)}`
}
