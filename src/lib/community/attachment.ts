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

export const ATTACHMENT_KINDS = ['housing', 'job', 'food', 'company'] as const
export type AttachmentKind = (typeof ATTACHMENT_KINDS)[number]

export const ATTACHMENT_INVALID_CODE = 'ATTACHMENT_INVALID'

export type StoredAttachment = { kind: AttachmentKind; id: string }

export type AttachmentView =
  | {
      kind: AttachmentKind
      id: string
      title: string
      subtitle: string
      imageUrl: string | null
      /** misaeng://housing/<id> · misaeng://posting/<id> · misaeng://food/<id> · misaeng://company/<slug> */
      deepLink: string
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

/** Where the apps open the item (same links as share links / pushes). */
export function attachmentDeepLink(kind: AttachmentKind, id: string): string {
  const host = kind === 'job' ? 'posting' : kind
  return `misaeng://${host}/${encodeURIComponent(id)}`
}
