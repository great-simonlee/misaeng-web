import { NextResponse } from 'next/server'

import { ApiMessageError, apiErrorMessage } from '@lib/i18n/apiError'
import { getRequestT } from '@lib/i18n/server'

import { resolveAuthenticatedUser } from '../../agent-auth/lib/authHelpers'
import { accountSuspendedResponse } from '@lib/supabase/profile.server'
import {
  isCommunityImageStorageConfigured,
  uploadCommunityImageToSupabase,
} from '@lib/supabase/communityImages.server'
import { uploadReviewProof } from '@lib/community/reviewProof.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * POST multipart { file } → { url } (public community image).
 * POST multipart { file, kind: 'proof' } (or ?kind=proof) → { ref } — a PRIVATE review proof screenshot
 *   (src/lib/community/reviewProof.ts): JPG / PNG, up to 10 MB, stored in the private bucket; the answer is an opaque
 *   reference for `proofRefs` on POST /api/community or PATCH /api/community/{id}, never a URL.
 */
export async function POST(request: Request) {
  const t = await getRequestT(request, 'api')
  let proofUpload = false
  try {
    if (!isCommunityImageStorageConfigured()) {
      return NextResponse.json(
        {
          error: t('common.supabaseNotConfiguredDetail'),
          code: 'STORAGE_UNAVAILABLE',
        },
        { status: 503 },
      )
    }

    const user = await resolveAuthenticatedUser()
    if (!user?.uid) {
      return NextResponse.json({ error: t('common.loginRequired') }, { status: 401 })
    }
    const suspended = await accountSuspendedResponse(user.uid, t)
    if (suspended) return suspended

    const formData = await request.formData()
    const file = formData.get('file')
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: t('upload.fileRequired') },
        { status: 400 },
      )
    }

    const kind = String(formData.get('kind') || new URL(request.url).searchParams.get('kind') || '').trim()
    if (kind === 'proof') {
      proofUpload = true
      const ref = await uploadReviewProof(user.uid, file)
      return NextResponse.json({ ref }, { headers: { 'Cache-Control': 'no-store' } })
    }

    const url = await uploadCommunityImageToSupabase({
      uid: user.uid,
      file,
    })

    return NextResponse.json({ url })
  } catch (error) {
    console.error('Community image upload error:', error)
    // Proof uploads: a wrong type / size is the client's fault (400); image uploads answer as before
    const badFile =
      proofUpload &&
      error instanceof ApiMessageError &&
      ['upload.imageTooLarge', 'upload.proofTypeUnsupported'].includes(error.key)
    return NextResponse.json(
      {
        error: apiErrorMessage(t, error, 'upload.imageUploadFailed'),
      },
      { status: badFile ? 400 : 500 },
    )
  }
}
