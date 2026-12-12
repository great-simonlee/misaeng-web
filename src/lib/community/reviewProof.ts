import { isStatusCommunityBoard } from '@lib/constants/nyc'

/*
 * Review proof (owner 2026-12-12). On 면접·취업 후기 ('job-review') and the visa / status review boards a writer MAY
 * attach up to 4 screenshots that back the review up (offer / acceptance email, interview invite, visa approval …).
 * Optional: the post goes up right away as before. The screenshots are PRIVATE — stored in the private Storage
 * bucket `verification-private` (supabase/verification.sql) under review-proofs/<uploader uid>/<ref>, seen only by the
 * Misaeng team in the ERP (Review proofs) through short-lived signed URLs.
 *
 * Stored on the post JSON (admin-only key, never in a public / app read):
 *   proof: { refs: string[], uploaderUid, status: 'pending' | 'verified' | 'rejected', submittedAt (ms),
 *            decidedAt?, decidedBy?, note? }
 * Reads: everyone gets `proofVerified` (true only after approval); the author alone gets `proofStatus`.
 */

export const REVIEW_PROOF_MAX = 4
export const REVIEW_PROOF_MAX_BYTES = 10 * 1024 * 1024
export const REVIEW_PROOF_PREFIX = 'review-proofs'

export const REVIEW_PROOF_STATUSES = ['pending', 'verified', 'rejected'] as const
export type ReviewProofStatus = (typeof REVIEW_PROOF_STATUSES)[number]

export type StoredReviewProof = {
  refs: string[]
  uploaderUid: string
  status: ReviewProofStatus
  submittedAt: number
  decidedAt?: number
  decidedBy?: string
  note?: string
}

/** The boards where a review may carry proof. */
export function isReviewProofBoard(categoryId: string | null | undefined): boolean {
  const id = String(categoryId || '')
  return id === 'job-review' || isStatusCommunityBoard(id)
}

/** An opaque proof reference handed out by POST /api/community/upload (kind=proof). */
export function isReviewProofRef(value: unknown): value is string {
  return typeof value === 'string' && /^rp_[0-9a-f]{32}\.(jpg|png)$/.test(value)
}

export function isReviewProofStatus(value: unknown): value is ReviewProofStatus {
  return typeof value === 'string' && (REVIEW_PROOF_STATUSES as readonly string[]).includes(value)
}

/** The `proof` object of a stored post JSON, or null when there is none (or it is malformed). */
export function normalizeStoredReviewProof(raw: unknown): StoredReviewProof | null {
  if (!raw || typeof raw !== 'object') return null
  const data = raw as Record<string, unknown>
  const refs = Array.isArray(data.refs) ? data.refs.filter(isReviewProofRef).slice(0, REVIEW_PROOF_MAX) : []
  const uploaderUid = typeof data.uploaderUid === 'string' ? data.uploaderUid.trim() : ''
  if (!refs.length || !uploaderUid || !isReviewProofStatus(data.status)) return null
  return {
    refs,
    uploaderUid,
    status: data.status,
    submittedAt: Number(data.submittedAt) || 0,
    ...(Number(data.decidedAt) > 0 ? { decidedAt: Number(data.decidedAt) } : {}),
    ...(typeof data.decidedBy === 'string' && data.decidedBy ? { decidedBy: data.decidedBy } : {}),
    ...(typeof data.note === 'string' && data.note ? { note: data.note } : {}),
  }
}

export function reviewProofStoragePath(uploaderUid: string, ref: string) {
  return `${REVIEW_PROOF_PREFIX}/${uploaderUid}/${ref}`
}
