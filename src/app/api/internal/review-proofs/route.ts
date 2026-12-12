import { NextResponse } from 'next/server'

import { isReviewProofStatus } from '@lib/community/reviewProof'
import { signReviewProof } from '@lib/community/reviewProof.server'
import { isCommunityStorageConfigured, listStoredPostsWithProof } from '@lib/supabase/community.server'
import { isVerificationInternalRequest } from '@lib/verification/internalAuth.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Signed URLs for the proof images live this long (seconds). */
const EXPIRES_IN = 300
const MAX_ITEMS = 100

/**
 * GET /api/internal/review-proofs?status=pending  (ellieo-erp Review proofs, header x-internal-secret =
 * INTERNAL_VERIFICATION_SECRET) → { items: [...], expiresIn }
 * Posts on 면접·취업 / 비자 후기 whose author attached proof screenshots (src/lib/community/reviewProof.ts), newest
 * proof first, each with short-lived signed URLs of the screenshots. status: pending (default) | verified | rejected.
 */
export async function GET(request: Request) {
  if (!isVerificationInternalRequest(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!isCommunityStorageConfigured()) return NextResponse.json({ error: 'Supabase is not configured.' }, { status: 503 })
  const requested = new URL(request.url).searchParams.get('status')
  const status = isReviewProofStatus(requested) ? requested : 'pending'
  try {
    const rows = (await listStoredPostsWithProof(status)).slice(0, MAX_ITEMS)
    const items = await Promise.all(
      rows.map(async ({ post, proof }) => ({
        postId: post.id,
        categoryId: post.categoryId,
        title: post.title,
        company: post.categoryId === 'job-review' ? post.location || null : null,
        authorUid: post.authorUid || null,
        authorNickname: post.authorNickname ?? null,
        createdAt: post.createdAt,
        postStatus: post.status,
        /** path on misaeng.com (the ERP prefixes its MISAENG_WEB_URL) */
        postPath: `/${post.city || 'nyc'}/${post.categoryId}/${encodeURIComponent(post.id)}`,
        proof: {
          status: proof.status,
          submittedAt: proof.submittedAt,
          decidedAt: proof.decidedAt ?? null,
          decidedBy: proof.decidedBy ?? null,
          note: proof.note ?? null,
          images: await signReviewProof(proof, EXPIRES_IN),
        },
      })),
    )
    return NextResponse.json({ items, expiresIn: EXPIRES_IN }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('Review proofs list error:', error)
    return NextResponse.json({ error: 'Failed to load review proofs.' }, { status: 500 })
  }
}
