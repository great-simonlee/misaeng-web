import { NextResponse } from 'next/server'

import { resolveAuthenticatedUser } from '../lib/authHelpers'
import { apiErrorMessage } from '@lib/i18n/apiError'
import { isRemovedLocale, parseAppLocale } from '@lib/i18n/locales'
import { getRequestT } from '@lib/i18n/server'
import {
  getNicknameValidationIssue,
  isProfileGender,
  isProfileOccupationType,
} from '@lib/constants/profile'
import {
  claimNickname,
  NicknameTakenError,
  releaseNickname,
  toNicknameKey,
} from '@lib/supabase/nicknameIndex.server'
import {
  getSupabaseProfile,
  isSupabaseProfileConfigured,
  upsertSupabaseProfile,
  accountSuspendedResponse,
  type SupabaseProfileRecord,
} from '@lib/supabase/profile.server'
import {
  isLocaleAllowedInSpace,
  nativeLocaleOfSpace,
  parseCommunitySpace,
  profileCommunitySpace,
  SPACE_LOCALES,
} from '@lib/community/space'
import {
  COMMUNITY_SPACE_COOLDOWN_CODE,
  planSpaceChange,
  SPACE_CHANGE_COOLDOWN_DAYS,
  spaceChangeFields,
  isSpaceCooldownExempt,
} from '@lib/community/spaceCooldown'
import { accountCreatedAt } from '@lib/auth/accountCreatedAt.server'
import { forgetAuthorSpaces } from '@lib/community/reviewSpaceLock.server'

type ProfilePatchBody = {
  nickname?: string
  mbti?: string | null
  photoURL?: string
  firstName?: string
  lastName?: string
  gender?: string | null
  occupationType?: string | null
  preferredLocale?: string | null
  /** ko | vi | cn | tw | ja (src/lib/community/space.ts) — validated together with preferredLocale */
  communitySpace?: string | null
}

function asTrimmedString(value: unknown): string {
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }
  return ''
}

export async function PATCH(request: Request) {
  const t = await getRequestT(request, 'api')
  if (!isSupabaseProfileConfigured()) {
    return NextResponse.json(
      {
        error: t('common.supabaseNotConfiguredDetail'),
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

  const body = ((await request.json().catch(() => null)) || {}) as ProfilePatchBody
  const patch: Record<string, unknown> = { email: user.email }

  let previousNickname: string | null = null
  let nicknameChanged = false
  if (body.nickname !== undefined) {
    const nickname = asTrimmedString(body.nickname)
    const nicknameIssue = getNicknameValidationIssue(nickname)
    if (nicknameIssue) {
      return NextResponse.json(
        {
          error: t(`profile.nickname.${nicknameIssue.code}`, {
            min: 'min' in nicknameIssue ? nicknameIssue.min : undefined,
            max: 'max' in nicknameIssue ? nicknameIssue.max : undefined,
          }),
          code: 'NICKNAME_INVALID',
          reason: nicknameIssue.code,
        },
        { status: 400 },
      )
    }
    const existing = await getSupabaseProfile(user.uid)
    previousNickname = existing?.nickname?.trim() || null
    nicknameChanged =
      toNicknameKey(previousNickname) !== toNicknameKey(nickname)
    patch.nickname = nickname
  }
  if (body.mbti !== undefined) {
    const mbti = asTrimmedString(body.mbti).toUpperCase()
    patch.mbti = mbti || null
  }
  if (body.photoURL !== undefined) {
    const photoURL = asTrimmedString(body.photoURL)
    if (photoURL) patch.photoURL = photoURL
  }
  if (body.firstName !== undefined) {
    patch.firstName = asTrimmedString(body.firstName)
  }
  if (body.lastName !== undefined) {
    patch.lastName = asTrimmedString(body.lastName)
  }
  if (body.gender !== undefined) {
    const gender = asTrimmedString(body.gender).toLowerCase()
    if (gender && !isProfileGender(gender)) {
      return NextResponse.json(
        { error: t('profile.invalidGender') },
        { status: 400 },
      )
    }
    patch.gender = gender || null
  }
  if (body.occupationType !== undefined) {
    const occupationType = asTrimmedString(body.occupationType).toLowerCase()
    if (occupationType && !isProfileOccupationType(occupationType)) {
      return NextResponse.json(
        { error: t('profile.invalidOccupationType') },
        { status: 400 },
      )
    }
    patch.occupationType = occupationType || null
  }

  if (body.preferredLocale !== undefined) {
    const raw = asTrimmedString(body.preferredLocale)
    // en·ko·vi + the app-only zh-Hans·zh-Hant·ja (owner 12-11) and th (12-14). Other removed languages (id) from old apps clear
    // the preference instead of failing → the brand's default language
    const preferredLocale = parseAppLocale(raw)
    if (body.preferredLocale && !preferredLocale && !isRemovedLocale(raw)) {
      return NextResponse.json(
        { error: 'Unsupported language.' },
        { status: 400 },
      )
    }
    patch.preferredLocale = preferredLocale
  }

  // Community space + language (owner 2026-12-10/11): ko → ko|en, vi → vi|en, cn → zh-Hans|en, tw → zh-Hant|en,
  // ja → ja|en, th → th|en (12-14).
  // Sent together or separately.
  if (body.communitySpace !== undefined || (typeof patch.preferredLocale === 'string' && patch.preferredLocale)) {
    const current = await getSupabaseProfile(user.uid)
    let space = profileCommunitySpace(current)
    if (body.communitySpace !== undefined) {
      const picked = parseCommunitySpace(body.communitySpace)
      if (!picked) {
        return NextResponse.json(
          { error: 'Unsupported community. Choose ko, vi, cn, tw, ja, th or global.', code: 'COMMUNITY_SPACE_INVALID' },
          { status: 400 },
        )
      }
      // Cooldown (owner 12-15): one change every 30 days, one free change in the first 7 days after signup
      // (src/lib/community/spaceCooldown.ts). A first pick and the same community again always pass.
      const plan = planSpaceChange(
        {
          ...(current ?? {}),
          createdAt: current?.communitySpace ? await accountCreatedAt(user.uid) : null,
          exempt: isSpaceCooldownExempt(user.email),
        },
        picked,
      )
      if (!plan.ok) {
        const nextChangeAt = new Date(plan.nextChangeAt).toISOString()
        return NextResponse.json(
          {
            error: `You can change your community once every ${SPACE_CHANGE_COOLDOWN_DAYS} days. Next change: ${nextChangeAt.slice(0, 10)}.`,
            code: COMMUNITY_SPACE_COOLDOWN_CODE,
            nextChangeAt,
            cooldownDays: SPACE_CHANGE_COOLDOWN_DAYS,
          },
          { status: 409 },
        )
      }
      space = picked
      Object.assign(patch, plan.patch)
      if (current?.communitySpace !== picked) forgetAuthorSpaces()
    }
    if (space) {
      if (typeof patch.preferredLocale === 'string' && patch.preferredLocale) {
        if (!isLocaleAllowedInSpace(space, patch.preferredLocale)) {
          return NextResponse.json(
            {
              error: `This language is not available in this community. Allowed: ${SPACE_LOCALES[space].join(', ')}.`,
              code: 'LOCALE_NOT_ALLOWED_IN_SPACE',
              allowedLocales: SPACE_LOCALES[space],
            },
            { status: 400 },
          )
        }
      } else if (body.preferredLocale === undefined && body.communitySpace !== undefined) {
        // Only the space changed: keep the language when the new space allows it (en is allowed everywhere),
        // otherwise switch to the space's own language (cn → zh-Hans)
        const currentLocale = parseAppLocale(current?.preferredLocale ?? '')
        if (!isLocaleAllowedInSpace(space, currentLocale)) patch.preferredLocale = nativeLocaleOfSpace(space)
      }
    }
  }

  if (nicknameChanged && typeof patch.nickname === 'string') {
    try {
      await claimNickname(user.uid, patch.nickname)
    } catch (error) {
      if (error instanceof NicknameTakenError) {
        return NextResponse.json(
          { error: t(error.key), code: 'NICKNAME_TAKEN' },
          { status: 409 },
        )
      }
      return NextResponse.json(
        {
          error: apiErrorMessage(t, error, 'profile.nicknameCheckFailed'),
        },
        { status: 500 },
      )
    }
  }

  try {
    // 포인트: 필수 항목이 처음 다 채워지면 프로필 보너스 (전환 후에만 의미가 있어 그 전에는 읽지도 않는다)
    const points = await import('@lib/points/facade.server')
    const pointsActive = await points.isPointsLedgerActive().catch(() => false)
    const before = pointsActive ? await getSupabaseProfile(user.uid).catch(() => null) : null
    const profile = await upsertSupabaseProfile(user.uid, patch)
    if (pointsActive) {
      const { isProfileCompleteForPoints } = await import('@lib/points/account.server')
      if (!isProfileCompleteForPoints(before) && isProfileCompleteForPoints(profile)) {
        await points.onProfileCompleted(user.uid)
      }
    }
    if (nicknameChanged && previousNickname) {
      await releaseNickname(user.uid, previousNickname).catch((error) => {
        console.error('Nickname release error:', error)
      })
    }
    return NextResponse.json({ ok: true, profile: await withSpaceFields(profile) })
  } catch (error) {
    if (nicknameChanged && typeof patch.nickname === 'string') {
      await releaseNickname(user.uid, patch.nickname).catch(() => {})
    }
    return NextResponse.json(
      {
        error: apiErrorMessage(t, error, 'profile.saveFailed'),
      },
      { status: 500 },
    )
  }
}

export async function GET(request: Request) {
  const user = await resolveAuthenticatedUser()
  if (!user?.uid) {
    const t = await getRequestT(request, 'api')
    return NextResponse.json({ error: t('common.loginRequired') }, { status: 401 })
  }

  const profile = await getSupabaseProfile(user.uid)
  return NextResponse.json({ ok: true, profile: profile ? await withSpaceFields(profile) : null })
}

/**
 * communitySpace / preferredLocale are always present (null when not set) so the app can tell "not picked yet";
 * communitySpaceNextChangeAt (ISO, null = can change now) / communitySpaceFreeChange for the community picker.
 */
async function withSpaceFields(profile: SupabaseProfileRecord) {
  const createdAt = profile.communitySpace ? await accountCreatedAt(profile.uid) : null
  return {
    ...profile,
    communitySpace: profileCommunitySpace(profile),
    preferredLocale: profile.preferredLocale ?? null,
    ...spaceChangeFields({ ...profile, createdAt, exempt: isSpaceCooldownExempt(profile.email) }),
  }
}
