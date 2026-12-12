import { randomBytes } from 'node:crypto'

import { ApiMessageError } from '@lib/i18n/apiError'
import {
  VERIFICATION_BUCKET,
  createVerificationSignedUrl,
  deleteVerificationObject,
  uploadVerificationObject,
} from '@lib/supabase/reviewVerification.server'

import {
  REVIEW_PROOF_MAX,
  REVIEW_PROOF_MAX_BYTES,
  isReviewProofRef,
  reviewProofStoragePath,
  type StoredReviewProof,
} from './reviewProof'

/*
 * Review proof files (src/lib/community/reviewProof.ts): private bucket `verification-private`, service role only.
 * Only JPEG / PNG (what the bucket accepts); the type is checked from the file's first bytes, not its name.
 */

function sniffImage(bytes: Buffer): { ext: 'jpg' | 'png'; mimeType: 'image/jpeg' | 'image/png' } | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ext: 'jpg', mimeType: 'image/jpeg' }
  }
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  if (bytes.length >= png.length && png.every((b, i) => bytes[i] === b)) return { ext: 'png', mimeType: 'image/png' }
  return null
}

/** Stores one proof screenshot for `uid` and returns its opaque reference (never a URL). */
export async function uploadReviewProof(uid: string, file: File): Promise<string> {
  if (file.size > REVIEW_PROOF_MAX_BYTES) {
    throw new ApiMessageError('Proof image exceeds 10MB', 'upload.imageTooLarge', { max: '10MB' })
  }
  const bytes = Buffer.from(await file.arrayBuffer())
  const type = sniffImage(bytes)
  if (!type) throw new ApiMessageError('Proof must be a JPG or PNG image', 'upload.proofTypeUnsupported')
  const ref = `rp_${randomBytes(16).toString('hex')}.${type.ext}`
  try {
    await uploadVerificationObject(reviewProofStoragePath(uid, ref), bytes, type.mimeType)
  } catch (error) {
    console.error('Review proof upload error:', error)
    throw new ApiMessageError('Proof upload failed', 'upload.imageUploadFailed')
  }
  return ref
}

function storageConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '')
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  return url && key ? { url, key } : null
}

/** True when the object exists (a network error counts as "exists" so a hiccup never blocks a post). */
async function proofObjectExists(path: string): Promise<boolean> {
  const c = storageConfig()
  if (!c) return false
  const objectPath = path.split('/').map(encodeURIComponent).join('/')
  const res = await fetch(`${c.url}/storage/v1/object/${VERIFICATION_BUCKET}/${objectPath}`, {
    method: 'GET',
    headers: { apikey: c.key, Authorization: `Bearer ${c.key}`, Range: 'bytes=0-0' },
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  }).catch(() => null)
  if (!res) return true
  await res.body?.cancel().catch(() => undefined)
  return res.ok || res.status === 206
}

export type ProofRefsInput =
  | { kind: 'absent' }
  | { kind: 'ok'; refs: string[] }
  | { kind: 'error'; key: string; params?: Record<string, string | number> }

/**
 * `proofRefs` from a create / edit body. Absent (or null) → 'absent'. Every ref must be one this user uploaded
 * (review-proofs/<uid>/<ref> exists); duplicates are dropped; at most REVIEW_PROOF_MAX.
 */
export async function parseProofRefsInput(raw: unknown, uid: string): Promise<ProofRefsInput> {
  if (raw === undefined || raw === null) return { kind: 'absent' }
  if (!Array.isArray(raw)) return { kind: 'error', key: 'community.proof.invalid' }
  const refs = [...new Set(raw)]
  if (refs.length > REVIEW_PROOF_MAX) {
    return { kind: 'error', key: 'community.proof.tooMany', params: { max: REVIEW_PROOF_MAX } }
  }
  if (!refs.every(isReviewProofRef)) return { kind: 'error', key: 'community.proof.invalid' }
  const exists = await Promise.all(refs.map((ref) => proofObjectExists(reviewProofStoragePath(uid, ref))))
  if (exists.some((ok) => !ok)) return { kind: 'error', key: 'community.proof.invalid' }
  return { kind: 'ok', refs }
}

/**
 * The `proof` to store after a create / edit. Same refs as before → unchanged (a decision stays); new refs → a new
 * pending proof; an empty list → no proof. Refs no longer used are deleted from Storage (best effort, after save).
 */
export function nextStoredProof(
  existing: StoredReviewProof | null,
  refs: string[],
  uid: string,
  now = Date.now(),
): { proof: StoredReviewProof | undefined; removedPaths: string[] } {
  const same =
    existing &&
    existing.uploaderUid === uid &&
    existing.refs.length === refs.length &&
    existing.refs.every((ref, i) => ref === refs[i])
  const proof = same
    ? existing
    : refs.length
      ? { refs, uploaderUid: uid, status: 'pending' as const, submittedAt: now }
      : undefined
  const keep = new Set(proof && proof.uploaderUid === existing?.uploaderUid ? proof.refs : [])
  const removedPaths = existing
    ? existing.refs.filter((ref) => !keep.has(ref)).map((ref) => reviewProofStoragePath(existing.uploaderUid, ref))
    : []
  return { proof: proof ?? undefined, removedPaths }
}

export async function deleteReviewProofFiles(paths: string[]) {
  await Promise.all(
    paths.map((path) => deleteVerificationObject(path).catch((error) => console.error('Review proof delete error:', error))),
  )
}

/** Short-lived signed URLs for the ERP reviewer (never handed to members). */
export async function signReviewProof(proof: StoredReviewProof, expiresIn = 300) {
  return Promise.all(
    proof.refs.map(async (ref) => ({
      ref,
      url: await createVerificationSignedUrl(reviewProofStoragePath(proof.uploaderUid, ref), expiresIn).catch(
        () => null,
      ),
    })),
  )
}
