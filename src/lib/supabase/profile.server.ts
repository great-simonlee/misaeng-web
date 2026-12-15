import type { ConsentUiLanguage } from '@lib/consent/types'
import type { InstagramVerificationStatus } from '@lib/verification/instagram'
import type { VerifiedSchoolEntry } from '@lib/verification/verifiedSchools'
import {
  assertSupabaseReachable,
  isSupabaseStorageConfigured,
} from '@lib/supabase/avatar.server'
import { getSupabaseAvatarBucket } from '@lib/supabase/server'
import { invalidateListProfile } from '@lib/supabase/listCache.server'
import { syncUserSpaceSoon } from '@lib/analytics/userSpace.server'
import { NextResponse } from 'next/server'

import { ApiMessageError } from '@lib/i18n/apiError'
import type { Translate } from '@lib/i18n/translate'

import {
  ACCOUNT_SUSPENDED_CODE,
  isAccountSuspended,
} from '@lib/community/schoolGate'

export type SupabaseProfileRecord = {
  uid: string
  email?: string | null
  nickname?: string | null
  firstName?: string | null
  lastName?: string | null
  mbti?: string | null
  photoURL?: string | null
  gender?: string | null
  occupationType?: string | null
  schoolEmail?: string | null
  schoolEmailVerified?: boolean
  /** 대표 학교 (글 배지·학교 게시판에 쓰는 학교). verifiedSchools 중 하나 */
  verifiedSchoolId?: string | null
  verifiedSchoolName?: string | null
  /** 인증한 학교 전부 (최대 MAX_VERIFIED_SCHOOLS). 없으면 위 대표 학교 하나로 본다 (src/lib/verification/verifiedSchools.ts) */
  verifiedSchools?: VerifiedSchoolEntry[] | null
  workEmail?: string | null
  workEmailVerified?: boolean
  workplaceCompanyName?: string | null
  workplaceStatus?: 'none' | 'pending' | 'approved' | 'rejected' | null
  workplaceRequestId?: string | null
  workplaceRejectReason?: string | null
  workplaceReviewedAt?: number | null
  workplaceReviewedByEmail?: string | null
  /** 1.0.7: 현재 직장 / 전 직장, 회사 이메일 / 서류 (src/lib/verification/workplaceDocs.ts) */
  workplaceKind?: 'current' | 'former' | null
  workplaceMethod?: 'email' | 'documents' | null
  /** 서류 인증일 때 verification_submissions.id */
  workplaceSubmissionId?: string | null
  /** 'parent' = 학생 초대 링크로 가입한 학부모 (src/lib/parents/parentInvites.server.ts). 없으면 일반 회원 */
  accountType?: 'member' | 'parent' | null
  /** 학부모: 초대한 학생 uid, 사용한 초대 코드, 연결 시각 */
  invitedByUid?: string | null
  parentInviteCode?: string | null
  parentLinkedAt?: number | null
  /** ERP가 학부모 계정을 일반 계정으로 바꾼 시각 */
  parentConvertedAt?: number | null
  /** 온보딩 퀴즈 (src/lib/quiz) 20문제를 모두 맞힌 시각과 문제 버전 */
  onboardingQuizCompletedAt?: number | null
  onboardingQuizVersion?: string | null
  phone?: string | null
  phoneVerified?: boolean
  /** 인스타그램 DM 인증 (@misaeng.ny로 코드 DM → ERP 승인). 아이디는 본인·운영자만 본다 */
  instagramHandle?: string | null
  instagramVerified?: boolean
  instagramStatus?: InstagramVerificationStatus | null
  instagramRequestId?: string | null
  instagramRejectReasonCode?: string | null
  instagramRejectReason?: string | null
  instagramReviewedAt?: number | null
  instagramReviewedByEmail?: string | null
  /** 진행 중인 요청 (status pending일 때만 의미 있음). 목록 전체를 읽지 않고 내 상태를 보여 주려고 프로필에 둔다 */
  instagramPendingHandle?: string | null
  instagramPendingCode?: string | null
  instagramPendingExpiresAt?: number | null
  instagramPendingSentAt?: number | null
  termsVersion?: string | null
  privacyVersion?: string | null
  consentedAt?: string | null
  consentUiLanguage?: ConsentUiLanguage | null
  writeGuidelinesVersion?: string | null
  writeGuidelinesConsentedAt?: string | null
  writeGuidelinesSource?:
    | 'status'
    | 'job-review'
    | 'roommate'
    | 'anonymous'
    | 'feed'
    | 'marketplace'
    | null
  /** deleted: the user deleted their account (src/lib/account/deleteAccount.server.ts). Sign-in is refused. */
  status?: 'active' | 'suspended' | 'deleted' | null
  /** Account deletion time (ms) */
  deletedAt?: number | null
  /** Optional reason the user gave when deleting the account */
  deletionReason?: string | null
  /** 선호 언어 (BCP 47, src/lib/i18n/locales.ts) */
  preferredLocale?: string | null
  /** Community space picked after signup: ko | vi | cn | tw | ja (src/lib/community/space.ts). null/missing = not picked yet */
  communitySpace?: 'ko' | 'vi' | 'cn' | 'tw' | 'ja' | 'th' | 'global' | null
  /** First pick or last change of communitySpace (ms) — 30-day change cooldown (src/lib/community/spaceCooldown.ts) */
  communitySpaceChangedAt?: number | null
  /** When the one free change of the first 7 days after signup was used (ms) */
  communitySpaceFreeChangeAt?: number | null
  /** 공개 추천 코드 (8자) */
  referralCode?: string | null
  /** 연결된 추천인 uid */
  referredByUid?: string | null
  referredByCode?: string | null
  referredAt?: number | null
  /** 내가 차단한 사용자 (src/lib/community/blocks.server.ts). uid는 서버에서만 쓰고 응답에는 내보내지 않는다 */
  blockedUsers?: BlockedUserEntry[] | null
  updatedAt?: number
}

export type BlockedUserEntry = {
  id: string
  uid: string
  /** 차단할 때의 닉네임. 익명 글·댓글에서 차단했으면 null */
  label: string | null
  anonymous: boolean
  createdAt: number
}

function getSupabaseUrl() {
  return process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || null
}

function getSupabaseSecretKey() {
  return process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || null
}

function profileObjectPath(uid: string) {
  return `${uid}/profile.json`
}

export function isSupabaseProfileConfigured() {
  return isSupabaseStorageConfigured()
}

export async function getSupabaseProfile(
  uid: string,
): Promise<SupabaseProfileRecord | null> {
  const url = getSupabaseUrl()
  const secretKey = getSupabaseSecretKey()
  if (!url || !secretKey) return null

  const bucket = getSupabaseAvatarBucket()
  const objectPath = profileObjectPath(uid)

  const response = await fetch(
    `${url}/storage/v1/object/${bucket}/${objectPath}`,
    {
      method: 'GET',
      headers: {
        apikey: secretKey,
        Authorization: `Bearer ${secretKey}`,
      },
      signal: AbortSignal.timeout(8000),
    },
  )

  if (response.status === 404) return null
  if (!response.ok) return null

  const data = (await response.json().catch(() => null)) as
    | SupabaseProfileRecord
    | null

  if (!data || typeof data !== 'object') return null
  return { ...data, uid }
}

export async function upsertSupabaseProfile(
  uid: string,
  patch: Partial<Omit<SupabaseProfileRecord, 'uid'>>,
): Promise<SupabaseProfileRecord> {
  const url = getSupabaseUrl()
  const secretKey = getSupabaseSecretKey()

  if (!url || !secretKey) {
    throw new ApiMessageError(
      'Supabase is not configured. Check NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.',
      'common.supabaseNotConfiguredDetail',
    )
  }

  await assertSupabaseReachable()

  const existing = (await getSupabaseProfile(uid)) ?? { uid }
  const next: SupabaseProfileRecord = {
    ...existing,
    ...patch,
    uid,
    updatedAt: Date.now(),
  }

  const bucket = getSupabaseAvatarBucket()
  const objectPath = profileObjectPath(uid)
  const body = Buffer.from(JSON.stringify(next), 'utf8')

  const response = await fetch(
    `${url}/storage/v1/object/${bucket}/${objectPath}`,
    {
      method: 'POST',
      headers: {
        apikey: secretKey,
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
        'x-upsert': 'true',
      },
      body,
      signal: AbortSignal.timeout(15000),
    },
  )

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as
      | { message?: string; error?: string }
      | null
    const detail =
      payload?.message ||
      payload?.error ||
      `HTTP ${response.status}`

    throw new ApiMessageError(`Profile save failed: ${detail}`, 'profile.saveFailedDetail', { detail })
  }

  invalidateListProfile(uid)
  // analytics: community space / verified mirror (supabase/analytics_communities.sql), best effort
  syncUserSpaceSoon(next)
  return next
}

/** t는 `getRequestT(request, 'api')` — 정지 안내를 요청 언어로 보낸다 */
export async function accountSuspendedResponse(uid: string, t: Translate) {
  const profile = await getSupabaseProfile(uid)
  if (!isAccountSuspended(profile)) return null
  return NextResponse.json(
    {
      error: t('common.accountSuspended'),
      code: ACCOUNT_SUSPENDED_CODE,
    },
    { status: 403 },
  )
}
