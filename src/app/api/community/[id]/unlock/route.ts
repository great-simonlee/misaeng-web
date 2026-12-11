import { resolveAuthenticatedUser } from '../../../agent-auth/lib/authHelpers'
import { getRequestT } from '@lib/i18n/server'
import { pointsErrorResponse, pointsJson } from '@lib/points/http.server'
import { isLockableBoard } from '@lib/points/unlock.server'
import { getStoredCommunityPost, isCommunityStorageConfigured } from '@lib/supabase/community.server'
import {
  getMemberVerification,
  isVerificationGateOn,
  verificationRequiredBody,
} from '@lib/verification/memberGate.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface RouteContext {
  params: Promise<{ id: string }>
}

/**
 * "Open a locked review" — kept for app builds before the verification gate. Owner 2026-12-11: reading reviews never
 * costs points any more (no spend.review_unlock, nothing is charged or recorded). Reading interview / job and visa
 * reviews needs a verified member instead (src/lib/verification/memberGate.server.ts):
 *   gate off, or a verified member, or the author → 200 { unlocked: true, method: 'not_required', charged: 0, already: false }
 *   gate on and not verified → 403 { code: 'VERIFICATION_REQUIRED', verificationRequired: true, pending, error }
 */
export async function POST(request: Request, context: RouteContext) {
  const t = await getRequestT(request, 'api')
  try {
    const user = await resolveAuthenticatedUser()
    if (!user?.uid) return pointsJson({ error: t('common.loginRequired') }, 401)
    const { id } = await context.params
    const notRequired = { unlocked: true, method: 'not_required', charged: 0, already: false, engine: null }

    if (id.startsWith('mock-') || !isCommunityStorageConfigured()) return pointsJson(notRequired)
    const post = await getStoredCommunityPost(id)
    if (!post || post.status !== 'open') return pointsJson({ error: t('common.postNotFound') }, 404)
    if (!isLockableBoard(post.categoryId) || post.authorUid === user.uid) return pointsJson(notRequired)
    if (!(await isVerificationGateOn())) return pointsJson(notRequired)

    const state = await getMemberVerification(user.uid, { email: user.email })
    if (state.verified) return pointsJson(notRequired)
    const body = verificationRequiredBody(t, { pending: state.pending })
    return pointsJson({ ...body, error: state.pending ? body.error : t('common.reviewVerificationRequired') }, 403)
  } catch (error) {
    return pointsErrorResponse(t, error)
  }
}
