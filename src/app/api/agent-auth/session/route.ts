import { NextResponse } from 'next/server'

import { resolveAuthenticatedUser } from '../lib/authHelpers'
import {
  ellieoUpstreamFetch,
  getEllieoAccessToken,
  getEllieoBaseUrl,
  clearEllieoSession,
} from '../lib/ellieoServer'
import {
  getLatestSupabaseAvatarUrl,
  isSupabaseStorageConfigured,
} from '@lib/supabase/avatar.server'
import { getSupabaseAvatarBucket } from '@lib/supabase/server'
import { getSupabaseProfile } from '@lib/supabase/profile.server'
import { profileCommunitySpace } from '@lib/community/space'
import { isSupabaseAuthMode } from '@lib/auth/accounts.server'
import { clearMisaengSession, MISAENG_ACCESS_COOKIE } from '@lib/auth/session.server'
import { signOut } from '@lib/auth/supabaseAuth.server'
import { cookies } from 'next/headers'

export async function GET() {
  const baseUrl = getEllieoBaseUrl()

  if (!baseUrl && !isSupabaseAuthMode()) {
    return NextResponse.json({
      configured: false,
      connected: false,
      user: null,
    })
  }

  // Ellieo가 확인한 토큰만 로그인으로 본다 (만료 시 리프레시 토큰으로 갱신)
  const user = await resolveAuthenticatedUser()
  if (!user) {
    return NextResponse.json({
      configured: true,
      connected: false,
      user: null,
    })
  }

  let photoURL = user.photoURL ?? null
  let storedProfile: Awaited<ReturnType<typeof getSupabaseProfile>> = null

  if (isSupabaseStorageConfigured()) {
    storedProfile = await getSupabaseProfile(user.uid).catch(() => null)

    const supabasePhoto = await getLatestSupabaseAvatarUrl({
      uid: user.uid,
      bucket: getSupabaseAvatarBucket(),
    }).catch(() => null)

    photoURL =
      supabasePhoto ?? storedProfile?.photoURL ?? user.photoURL ?? null
  }

  const enrichedUser = photoURL ? { ...user, photoURL } : user

  return NextResponse.json({
    configured: true,
    connected: true,
    user: enrichedUser,
    profile: storedProfile
      ? {
          ...storedProfile,
          communitySpace: profileCommunitySpace(storedProfile),
          preferredLocale: storedProfile.preferredLocale ?? null,
        }
      : null,
    ...(photoURL ? { avatarURL: photoURL } : {}),
  })
}

export async function DELETE() {
  if (isSupabaseAuthMode()) {
    const access = (await cookies()).get(MISAENG_ACCESS_COOKIE)?.value?.trim()
    if (access) await signOut(access)
    await clearMisaengSession()
    await clearEllieoSession()
    return NextResponse.json({ connected: false })
  }
  const accessToken = await getEllieoAccessToken()
  if (accessToken) {
    await ellieoUpstreamFetch('auth/logout', {
      method: 'POST',
      body: {},
    }).catch(() => null)
  }

  await clearEllieoSession()

  return NextResponse.json({
    connected: false,
  })
}
