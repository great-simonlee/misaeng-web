import { NextResponse } from 'next/server'

import { BRAND_CONFIG } from '@lib/brand'
import { countHeldPosts } from '@lib/community/heldPosts.server'
import {
  canActAsMember,
  canComment,
  canWritePosts,
  HELD_POST_LIMIT,
  isParentAccount,
  isProfessionalAccount,
  isSchoolUnverifiedStudent,
  isStudentAccount,
  isWorkplaceUnverifiedProfessional,
  isWriteHeldForApproval,
  PARENT_WRITE_BOARD,
} from '@lib/community/schoolGate'
import { isMisaengEmail } from '@lib/constants/nyc'
import { getParentInviteSummary, getParentLink } from '@lib/parents/parentInvites.server'
import { getPointsConfig, ruleAmount } from '@lib/points/config.server'
import { quizEligibility } from '@lib/quiz/onboardingQuiz.server'
import { getVerifiedSchool, resolveSchoolFromEmail } from '@lib/constants/schools'
import { getSchoolRegistry } from '@lib/supabase/schoolRegistry.server'
import { isPhoneSmsEnabled } from '@lib/constants/verificationSafety'
import { getRequestT } from '@lib/i18n/server'
import { getLatestSupabaseAvatarUrl, isSupabaseStorageConfigured } from '@lib/supabase/avatar.server'
import { getSupabaseProfile } from '@lib/supabase/profile.server'
import { profileCommunitySpace } from '@lib/community/space'
import { isSpaceCooldownExempt, spaceChangeFields } from '@lib/community/spaceCooldown'
import { accountCreatedAt } from '@lib/auth/accountCreatedAt.server'
import { getSupabaseAvatarBucket } from '@lib/supabase/server'
import { instagramStateFromProfile } from '@lib/verification/instagram'
import { listVerifiedSchools, MAX_VERIFIED_SCHOOLS } from '@lib/verification/verifiedSchools'
import { deleteMisaengAccount } from '@lib/account/deleteAccount.server'
import { verificationGateState } from '@lib/verification/memberGate.server'
import { resolveAuthenticatedSession, resolveAuthenticatedUser } from '../../agent-auth/lib/authHelpers'
import { clearEllieoSession, getRequestBearerToken } from '../../agent-auth/lib/ellieoServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
// account deletion walks the user's posts and files
export const maxDuration = 60

/**
 * Everything the app's My page shows, already resolved (school names, affiliation, completeness),
 * so the app does not copy the web's rules. Same data as GET /api/agent-auth/session + the stored profile.
 */
export async function GET(request: Request) {
  const t = await getRequestT(request, 'api')
  const user = await resolveAuthenticatedUser()
  if (!user?.uid) return NextResponse.json({ error: t('common.loginRequired') }, { status: 401 })

  // ERP 학교 목록을 불러 둔다 (아래 getVerifiedSchool·resolveSchoolFromEmail이 ERP에서 더한 학교도 찾게)
  const [profile] = await Promise.all([getSupabaseProfile(user.uid).catch(() => null), getSchoolRegistry()])
  let photoURL = profile?.photoURL ?? user.photoURL ?? null
  if (isSupabaseStorageConfigured()) {
    const latest = await getLatestSupabaseAvatarUrl({ uid: user.uid, bucket: getSupabaseAvatarBucket() }).catch(
      () => null,
    )
    photoURL = latest ?? photoURL
  }

  const schoolVerified = Boolean(profile?.schoolEmailVerified)
  const school = schoolVerified
    ? getVerifiedSchool(profile?.verifiedSchoolId) ??
      (profile?.schoolEmail ? resolveSchoolFromEmail(profile.schoolEmail) : null)
    : null
  const schoolName = schoolVerified ? profile?.verifiedSchoolName?.trim() || school?.fullName || null : null
  const workplaceStatus = profile?.workplaceStatus ?? 'none'
  const company = profile?.workplaceCompanyName?.trim() || null

  // 1.0.7: 학부모 계정, 글쓰기 게이트(보류 글), 학부모 초대, 퀴즈 — 앱이 규칙을 따로 만들지 않게 계산해서 내려준다
  const isParent = isParentAccount(profile)
  const heldPosts =
    workplaceStatus === 'pending' || workplaceStatus === 'rejected'
      ? await countHeldPosts(user.uid).catch(() => 0)
      : 0
  const origin = process.env.NODE_ENV === 'production' ? BRAND_CONFIG.siteUrl : new URL(request.url).origin
  const [parentLink, parentInvite, pointsConfig] = await Promise.all([
    isParent ? getParentLink(user.uid).catch(() => null) : Promise.resolve(null),
    // 테이블이 없거나(SQL 전) 실패하면 null — 앱은 카드를 숨긴다
    isParent ? Promise.resolve(null) : getParentInviteSummary(user.uid, origin).catch(() => null),
    getPointsConfig().catch(() => null),
  ])
  const quiz = quizEligibility(profile)
  // 인증 게이트 (owner 12-11, src/lib/verification/memberGate.server.ts): the app gates every action on these
  const gate = await verificationGateState(user.uid, { email: user.email, profile }).catch(() => ({
    verificationGate: false,
    verified: false,
    canAct: false,
    verificationPending: false,
    verifiedVia: null,
  }))
  const gated = gate.verificationGate

  const nameParts = (user.displayName ?? '').trim().split(/\s+/).filter(Boolean)
  const firstName = profile?.firstName?.trim() || ''
  const profileComplete = Boolean(
    profile?.nickname?.trim() &&
      firstName &&
      profile?.mbti?.trim() &&
      profile?.gender?.trim() &&
      profile?.occupationType?.trim(),
  )

  return NextResponse.json(
    {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName ?? null,
      photoURL,
      isTeam: isMisaengEmail(user.email),
      nickname: profile?.nickname?.trim() || null,
      firstName: firstName || nameParts[0] || '',
      lastName: profile?.lastName?.trim() || nameParts.slice(1).join(' '),
      mbti: profile?.mbti?.trim().toUpperCase() || null,
      gender: profile?.gender || null,
      occupationType: profile?.occupationType || null,
      profileComplete,
      suspended: profile?.status === 'suspended',
      /** 'ko' | 'vi' | 'cn' | 'tw' | 'ja' | 'th' | 'global', null until the member picks a community after signup (src/lib/community/space.ts) */
      communitySpace: profileCommunitySpace(profile),
      // Community change cooldown (owner 12-15): next allowed change (ISO, null = now), free first-week change
      ...spaceChangeFields({
        ...(profile ?? {}),
        createdAt: profile?.communitySpace ? await accountCreatedAt(user.uid) : null,
        exempt: isSpaceCooldownExempt(user.email),
      }),
      /** 'ko' | 'en' | 'vi' or null (brand default) */
      preferredLocale: profile?.preferredLocale ?? null,
      // Shown under the name: approved company first, then the verified school.
      affiliation: (workplaceStatus === 'approved' && company) || schoolName,
      school: {
        verified: schoolVerified,
        email: profile?.schoolEmail ?? null,
        id: school?.id ?? profile?.verifiedSchoolId ?? null,
        shortName: school?.shortName ?? null,
        name: schoolName,
      },
      workplace: {
        status: workplaceStatus,
        email: profile?.workEmail ?? null,
        companyName: company,
        rejectReason: profile?.workplaceRejectReason ?? null,
        /** 'current' | 'former' (null on requests before 1.0.7 = current) */
        kind: profile?.workplaceKind ?? (workplaceStatus === 'none' ? null : 'current'),
        /** 'email' | 'documents' */
        method: profile?.workplaceMethod ?? (profile?.workEmail ? 'email' : null),
        /** posts written while pending, waiting for approval (deleted 30 days after a rejection) */
        heldPosts,
      },
      /** 'member' | 'parent' */
      accountType: isParent ? 'parent' : 'member',
      /** parent accounts: the student who invited them */
      parent: parentLink,
      // What the account may do now (same rules as the server gates in src/lib/community/writeGateRules.ts)
      // Gate on: every action below needs `canAct` = verified or a 직장인 account (no held posts any more)
      writeGate: {
        canWrite: gated ? gate.canAct : canWritePosts(profile),
        /** new posts are held until the workplace approval (only the author sees them) */
        held: gated ? false : isWriteHeldForApproval(profile),
        heldLimit: HELD_POST_LIMIT,
        canComment: gated ? gate.canAct : canComment(profile),
        /** parents: only this board (질문·자유) */
        onlyBoard: isParent ? PARENT_WRITE_BOARD : null,
        canSell: (gated ? gate.canAct : canWritePosts(profile)) && !isParent,
        canCoffeeChat: !isParent && (gated ? gate.canAct : canActAsMember(profile)),
        canAskCareerQuestions: !isParent && (gated ? gate.canAct : canActAsMember(profile)),
      },
      /**
       * Verification gate (owner 12-11). verificationGate false = off (the app behaves as before). On: only `verified`
       * members may post, comment, like, save, share, vote, message, … (reading / searching / reporting stay open) and
       * read interview / visa review bodies. verified = school verified, workplace approved, parent linked to a child,
       * licensed agent approved (or the App Store review account). verificationPending = a workplace or agent license
       * verification is waiting for approval.
       */
      verificationGate: gated,
      verified: gate.verified,
      /**
       * Owner 12-24: 직장인 accounts act without workplace verification. The app's gate uses this (missing on older
       * servers → `verified`). Reading locked reviews and posting alerts still need `verified`.
       */
      canAct: gate.canAct,
      verificationPending: gate.verificationPending,
      /** 직장인 account (occupationType 'professional') — My page shows the 직장 인증 state with a CTA */
      professional: isProfessionalAccount(profile),
      /** 학생 account (occupationType 'student') — My page shows the 학교 인증 state with a CTA (12-24) */
      student: isStudentAccount(profile),
      // Badges shown on the user's own posts: school name, 직장인 인증 (no company), 학부모, 직장 미인증 (12-24)
      badges: {
        schoolName: schoolName,
        workplace: workplaceStatus === 'approved',
        workplaceUnverified: isWorkplaceUnverifiedProfessional(profile),
        schoolUnverified: isSchoolUnverifiedStudent(profile),
        parent: isParent,
      },
      /** null for parents or before supabase/release_1_0_7.sql ran */
      parentInvite,
      onboardingQuiz: {
        eligible: quiz.eligible,
        reason: quiz.reason,
        completed: Boolean(profile?.onboardingQuizCompletedAt),
        rewardPoints: pointsConfig ? ruleAmount(pointsConfig, 'earn.onboarding_quiz') : 10,
      },
      // All verified schools (max 3), the main one (used for badges) first.
      schools: listVerifiedSchools(profile).map((entry, index) => ({
        email: entry.email,
        id: entry.id,
        shortName: getVerifiedSchool(entry.id)?.shortName ?? null,
        name: entry.name,
        primary: index === 0,
      })),
      maxSchools: MAX_VERIFIED_SCHOOLS,
      instagram: instagramStateFromProfile(profile),
      // Stays true while a request for another account is in review (the earlier approval still counts).
      instagramVerified: Boolean(profile?.instagramVerified),
      // Phone verification is hidden until it's built (Twilio); older app builds still read this.
      phone: {
        verified: Boolean(profile?.phoneVerified),
        number: profile?.phone ?? user.phoneNumber ?? null,
        smsEnabled: isPhoneSmsEnabled(),
      },
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}

/**
 * Delete my account (App Store guideline 5.1.1(v)). App: Bearer token · web: cookie session.
 * DELETE, optional JSON { reason?: string, authorizationCode?: string (fresh Sign in with Apple code, optional) }
 * → 200 { ok: true } · 401 { error, code: 'auth.loginRequired' } when not signed in · 500 { error, code: 'ACCOUNT_DELETE_FAILED' }.
 * Idempotent: calling it again for an already deleted account re-runs the cleanup and answers 200.
 * The web session cookies are cleared; the app clears its Keychain session itself.
 * What is deleted / anonymized: src/lib/account/deleteAccount.server.ts
 */
export async function DELETE(request: Request) {
  const t = await getRequestT(request, 'api')
  const session = await resolveAuthenticatedSession({ allowDeleted: true })
  // Never act on the server's own APP_CONNECT_API_KEY fallback token (no cookie, no Bearer)
  const serverKey = (process.env.APP_CONNECT_API_KEY || '').trim()
  if (!session?.user?.uid || (serverKey && session.accessToken === serverKey && !(await getRequestBearerToken()))) {
    return NextResponse.json({ error: t('common.loginRequired'), code: 'auth.loginRequired' }, { status: 401 })
  }

  const body = ((await request.json().catch(() => null)) || {}) as { reason?: unknown; authorizationCode?: unknown }
  const reason = typeof body.reason === 'string' ? body.reason : null
  const authorizationCode = typeof body.authorizationCode === 'string' ? body.authorizationCode.trim() || null : null

  try {
    await deleteMisaengAccount({
      uid: session.user.uid,
      reason,
      accessToken: session.accessToken,
      appleAuthorizationCode: authorizationCode,
    })
  } catch (error) {
    console.error('Account deletion error:', error)
    return NextResponse.json({ error: t('account.deleteFailed'), code: 'ACCOUNT_DELETE_FAILED' }, { status: 500 })
  }

  // web: sign out right away (the app forgets its own tokens)
  await clearEllieoSession().catch(() => undefined)
  const { clearMisaengSession } = await import('@lib/auth/session.server')
  await clearMisaengSession().catch(() => undefined)
  return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
}
