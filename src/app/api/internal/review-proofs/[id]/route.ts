import { NextResponse } from 'next/server'

import { getStoredReviewProof, patchStoredCommunityPost } from '@lib/supabase/community.server'
import { isVerificationInternalRequest, reviewerEmailFrom } from '@lib/verification/internalAuth.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface RouteContext {
  params: Promise<{ id: string }>
}

/**
 * POST /api/internal/review-proofs/{postId}  { action: 'approve' | 'reject', reviewerEmail, note? }
 * (ellieo-erp Review proofs, header x-internal-secret = INTERNAL_VERIFICATION_SECRET) → { postId, status }
 * Approve → proof.status 'verified' (the post's public proofVerified becomes true); reject → 'rejected' (optional note,
 * kept for the team only). Only a pending proof can be decided (409 otherwise, e.g. the author replaced it meanwhile).
 */
export async function POST(request: Request, context: RouteContext) {
  if (!isVerificationInternalRequest(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await context.params
  const postId = String(id || '').trim()
  const body = ((await request.json().catch(() => null)) || {}) as Record<string, unknown>
  const action = body.action === 'approve' ? 'approve' : body.action === 'reject' ? 'reject' : null
  const reviewerEmail = reviewerEmailFrom(body.reviewerEmail)
  const note = String(body.note ?? '').replace(/\s+/g, ' ').trim().slice(0, 500)
  // The ERP lists proofs with their submittedAt: a decision on an older proof than the stored one is refused
  const submittedAt = Number(body.submittedAt) || 0
  if (!postId || !action || !reviewerEmail) {
    return NextResponse.json({ error: 'postId, action (approve | reject) and reviewerEmail are required.' }, { status: 400 })
  }
  try {
    const proof = await getStoredReviewProof(postId)
    if (!proof) return NextResponse.json({ error: 'This post has no proof.' }, { status: 404 })
    if (proof.status !== 'pending' || (submittedAt && submittedAt !== proof.submittedAt)) {
      return NextResponse.json(
        { error: 'This proof was already decided or replaced. Reload the list.', status: proof.status },
        { status: 409 },
      )
    }
    const status = action === 'approve' ? 'verified' : 'rejected'
    const ok = await patchStoredCommunityPost(postId, {
      proof: {
        ...proof,
        status,
        decidedAt: Date.now(),
        decidedBy: reviewerEmail,
        ...(action === 'reject' && note ? { note } : { note: undefined }),
      },
    })
    if (!ok) return NextResponse.json({ error: 'Failed to save the decision.' }, { status: 500 })
    return NextResponse.json({ postId, status })
  } catch (error) {
    console.error('Review proof decision error:', error)
    return NextResponse.json({ error: 'Failed to save the decision.' }, { status: 500 })
  }
}
