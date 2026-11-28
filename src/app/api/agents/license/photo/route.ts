import { NextResponse } from 'next/server'

import { clearAgentProfilePhoto, setAgentProfilePhoto } from '@lib/agents/agentLicense.server'

import { errorResponse, loginRequired, notMisaeng, signedInUid } from '@lib/agents/http.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * The approved agent's public profile photo (shown on their listings; owner 11-28). Multipart `file` = JPEG the app
 * already shrank (≤1024 px square, ≤3 MB) → { profilePhotoUrl }. 403 NOT_AGENT unless approved and unexpired;
 * 400 PHOTO_REQUIRED / FILE_TYPE, 413 FILE_TOO_LARGE, 503 SETUP_REQUIRED before supabase/agent_profile_photo.sql.
 */
export async function POST(request: Request) {
  const blocked = notMisaeng()
  if (blocked) return blocked
  try {
    const uid = await signedInUid()
    if (!uid) return loginRequired()
    const form = await request.formData().catch(() => null)
    const file = form?.get('file')
    return NextResponse.json(await setAgentProfilePhoto(uid, file instanceof File ? file : null))
  } catch (error) {
    return errorResponse(error, 'agent profile photo')
  }
}

/** Removes the profile photo → { profilePhotoUrl: null }. */
export async function DELETE() {
  const blocked = notMisaeng()
  if (blocked) return blocked
  try {
    const uid = await signedInUid()
    if (!uid) return loginRequired()
    return NextResponse.json(await clearAgentProfilePhoto(uid))
  } catch (error) {
    return errorResponse(error, 'agent profile photo delete')
  }
}
