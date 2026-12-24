'use client'

import { useCallback, useState } from 'react'
import { AuthorBadges, SchoolBadge } from '@components'
import { useAuth } from '@hooks/useAuth'
import { useToast } from '@hooks/useToast'
import { WorkplaceDocumentsFlow } from '@widgets/nyc/reviewDocs/WorkplaceDocumentsFlow'
import { useT } from '@lib/i18n/client'
import type { NycUserProfile } from '@/types/nyc'
import {
  VerificationItemIcon,
  ChevronRight,
  verifyDescriptionClass,
  VerifySheet,
} from './profile-verification/shared'
import { WorkplaceStatusSheet, WorkplaceEmailVerifyModal } from './profile-verification/WorkplaceVerify'
import { SchoolEmailVerifyModal } from './profile-verification/SchoolEmailVerifyModal'
import { SchoolsSheet } from './profile-verification/SchoolsSheet'
import { InstagramVerifySheet } from './profile-verification/InstagramVerifySheet'

type VerifyKind = 'school' | 'schools' | 'workplace' | 'workplaceDocs' | 'instagram' | 'chooser' | null

type Props = {
  profile: NycUserProfile | null
  openSchoolVerify?: boolean
  onSchoolVerifyOpenChange?: (open: boolean) => void
  openWorkplaceVerify?: boolean
  onWorkplaceVerifyOpenChange?: (open: boolean) => void
  openIdentityVerify?: boolean
  onIdentityVerifyOpenChange?: (open: boolean) => void
  /** 재직·전 직장 서류 시트 (?verify=workplaceDocs) */
  openWorkplaceDocsVerify?: boolean
  onWorkplaceDocsVerifyOpenChange?: (open: boolean) => void
  /** 학교 인증이 끝났을 때 (부모님 초대·퀴즈 안내 한 줄을 띄운다) */
  onVerified?: () => void
}

export function ProfileVerificationSection({
  profile,
  openSchoolVerify = false,
  onSchoolVerifyOpenChange,
  openWorkplaceVerify = false,
  onWorkplaceVerifyOpenChange,
  openIdentityVerify = false,
  onIdentityVerifyOpenChange,
  openWorkplaceDocsVerify = false,
  onWorkplaceDocsVerifyOpenChange,
  onVerified,
}: Props) {
  const t = useT('me')
  const { user, refreshSession, mergeStoredProfile } = useAuth()
  const { success, error: toastError } = useToast()
  const [active, setActive] = useState<VerifyKind>(null)
  const resolvedActive: VerifyKind = openWorkplaceDocsVerify
    ? 'workplaceDocs'
    : openWorkplaceVerify
    ? 'workplace'
    : openSchoolVerify
      ? 'school'
      : openIdentityVerify
        ? 'chooser'
        : active

  const closeVerify = useCallback(
    (kind: VerifyKind) => {
      setActive(null)
      if (kind === 'school') {
        onSchoolVerifyOpenChange?.(false)
      }
      if (kind === 'workplace') {
        onWorkplaceVerifyOpenChange?.(false)
      }
      if (kind === 'chooser') {
        onIdentityVerifyOpenChange?.(false)
      }
      if (kind === 'workplaceDocs') {
        onWorkplaceDocsVerifyOpenChange?.(false)
      }
    },
    [
      onSchoolVerifyOpenChange,
      onWorkplaceVerifyOpenChange,
      onIdentityVerifyOpenChange,
      onWorkplaceDocsVerifyOpenChange,
    ],
  )

  const schools = profile?.verifiedSchools ?? []
  const instagram = profile?.instagram
  const instagramPending = instagram?.status === 'pending' && !instagram.expired

  const workplaceStatus = profile?.workplaceStatus ?? 'none'
  const workplaceApproved = workplaceStatus === 'approved'
  const workplacePending = workplaceStatus === 'pending'
  /** 직장인 계정 (occupationType 'professional', not a parent) */
  const professional = profile?.occupationType === 'professional' && profile?.accountType !== 'parent'
  /** 학생 계정 (occupationType 'student', not a parent): the same card for the 학교 인증 state (owner 12-24) */
  const student = profile?.occupationType === 'student' && profile?.accountType !== 'parent'
  const schoolVerified = Boolean(profile?.schoolEmailVerified)

  const workplaceKindLabel =
    profile?.workplaceKind === 'former' ? t('verification.workplace.kindFormer') : null
  const workplaceDetail =
    workplaceApproved
      ? [profile?.workplaceCompanyName, workplaceKindLabel, profile?.workEmail]
          .filter(Boolean)
          .join(' · ') || t('verification.verifiedShort')
      : workplacePending
        ? t('verification.workplace.pendingDetail')
        : workplaceStatus === 'rejected'
          ? profile?.workplaceRejectReason || t('verification.workplace.retry')
          : t('verification.workplace.rowHint')

  const items = [
    {
      id: 'school' as const,
      label: t('verification.school.rowLabel'),
      verified: Boolean(profile?.schoolEmailVerified),
      schoolId: profile?.verifiedSchoolId ?? null,
      detail: profile?.schoolEmailVerified
        ? schools.length > 1
          ? t('verification.school.moreSchools', {
              school: schools[0]?.name ?? '',
              count: schools.length - 1,
            })
          : profile.schoolEmail || t('verification.verifiedShort')
        : t('verification.school.rowHint'),
      pending: false,
    },
    {
      id: 'workplace' as const,
      label: t('verification.workplace.rowLabel'),
      verified: workplaceApproved,
      schoolId: null as string | null,
      detail: workplaceDetail,
      pending: workplacePending,
    },
    // 휴대폰 인증은 실제로 개발할 때까지 숨긴다 (Twilio 예정)
    {
      id: 'instagram' as const,
      label: t('verification.instagram.rowLabel'),
      verified: Boolean(profile?.instagramVerified) && !instagramPending,
      schoolId: null as string | null,
      detail: instagramPending
        ? instagram?.sentAt
          ? t('verification.instagram.pendingDetail', { handle: instagram.handle ?? '' })
          : t('verification.instagram.codeIssuedDetail')
        : profile?.instagramVerified
          ? `@${profile.instagramHandle ?? ''}`
          : instagram?.status === 'rejected'
            ? t('verification.instagram.rejectedTitle')
            : t('verification.instagram.rowHint'),
      pending: instagramPending && Boolean(instagram?.sentAt),
    },
  ]

  return (
    <section className='mt-0'>
      <h2 className='mb-1.5 px-0.5 text-[13px] font-semibold tracking-tight text-[var(--foreground)]'>
        {t('verification.title')}
      </h2>
      <p className='mb-3 px-0.5 text-[11px] leading-relaxed text-[var(--muted)]'>
        {t('verification.description')}
      </p>
      {professional ? (
        // 직장인 계정 (owner 12-24): 인증 없이도 글을 쓰고, 글·댓글에 "직장 미인증" / "직장인 인증"이 붙는다
        <div
          className='mb-3 flex items-center gap-3 rounded-[1.25rem] bg-white px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)] ring-1 ring-black/[0.04]'
          data-testid='professional-workplace-state'
        >
          <div className='min-w-0 flex-1'>
            <div className='flex min-w-0 flex-wrap items-center gap-1.5'>
              <p className='text-[15px] font-medium tracking-tight text-[var(--foreground)]'>
                {t('verification.professional.title')}
              </p>
              <AuthorBadges workplaceVerified={workplaceApproved} workplaceUnverified={!workplaceApproved} size='md' />
            </div>
            <p className='mt-1 text-[12px] leading-relaxed text-[var(--muted)]'>
              {workplaceApproved
                ? t('verification.professional.verifiedBody')
                : workplacePending
                  ? t('verification.professional.pendingBody')
                  : t('verification.professional.unverifiedBody')}
            </p>
          </div>
          {workplaceApproved ? (
            <span className='shrink-0 text-[12px] font-semibold text-emerald-600'>
              {t('verification.professional.done')}
            </span>
          ) : workplacePending ? (
            <span className='shrink-0 text-[12px] font-medium text-amber-700'>
              {t('verification.status.inReview')}
            </span>
          ) : (
            <button
              type='button'
              onClick={() => setActive('chooser')}
              className='shrink-0 rounded-full bg-[var(--brand)] px-3.5 py-2 text-[12px] font-semibold text-white touch-manipulation active:opacity-80'
            >
              {t('verification.professional.cta')}
            </button>
          )}
        </div>
      ) : student ? (
        // 학생 계정 (owner 12-24): 학교 인증 전에는 글·댓글에 "학교 미인증", 인증 뒤에는 학교 배지
        <div
          className='mb-3 flex items-center gap-3 rounded-[1.25rem] bg-white px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)] ring-1 ring-black/[0.04]'
          data-testid='student-school-state'
        >
          <div className='min-w-0 flex-1'>
            <div className='flex min-w-0 flex-wrap items-center gap-1.5'>
              <p className='text-[15px] font-medium tracking-tight text-[var(--foreground)]'>
                {t('verification.student.title')}
              </p>
              <AuthorBadges schoolId={schoolVerified ? profile?.verifiedSchoolId : null} schoolUnverified={!schoolVerified} size='md' />
            </div>
            <p className='mt-1 text-[12px] leading-relaxed text-[var(--muted)]'>
              {t(schoolVerified ? 'verification.student.verifiedBody' : 'verification.student.unverifiedBody')}
            </p>
          </div>
          {schoolVerified ? (
            <span className='shrink-0 text-[12px] font-semibold text-emerald-600'>
              {t('verification.student.done')}
            </span>
          ) : (
            <button
              type='button'
              onClick={() => setActive('school')}
              className='shrink-0 rounded-full bg-[var(--brand)] px-3.5 py-2 text-[12px] font-semibold text-white touch-manipulation active:opacity-80'
            >
              {t('verification.student.cta')}
            </button>
          )}
        </div>
      ) : null}
      <ul className='overflow-hidden rounded-[1.25rem] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)] ring-1 ring-black/[0.04]'>
        {items.map((item, index) => {
          const isLast = index === items.length - 1
          const pending = item.pending
          const canVerify = !item.verified && !pending
          // 학교는 인증 뒤에도 열어서 대표 학교를 고르거나 더 인증한다. 인스타그램은 진행 상태·재인증을 본다
          const canOpen =
            canVerify || pending || item.id === 'school' || item.id === 'instagram'

          const row = (
            <div className='flex items-center gap-3.5 px-5 py-4'>
              <VerificationItemIcon kind={item.id} verified={item.verified} />
              <div className='min-w-0 flex-1'>
                <div className='flex min-w-0 flex-wrap items-center gap-1.5'>
                  <p className='text-[15px] font-medium tracking-tight text-[var(--foreground)]'>
                    {item.label}
                  </p>
                  {item.id === 'school' &&
                    item.verified &&
                    schools.map((school) => (
                      <SchoolBadge key={school.email} schoolId={school.id} />
                    ))}
                </div>
                <p className='mt-0.5 truncate text-[12px] text-[var(--muted)]'>
                  {item.detail}
                </p>
              </div>
              {item.verified ? (
                <span className='shrink-0 text-[12px] font-medium text-emerald-600'>
                  {t('verification.status.verified')}
                </span>
              ) : pending ? (
                <span className='shrink-0 text-[12px] font-medium text-amber-700'>
                  {t('verification.status.inReview')}
                </span>
              ) : (
                <span className='shrink-0 text-[12px] font-medium text-[var(--brand)]'>
                  {t('verification.status.verify')}
                </span>
              )}
              {canOpen && <ChevronRight />}
            </div>
          )

          return (
            <li
              key={item.id}
              className={isLast ? undefined : 'border-b border-[#f0f1f3]'}
            >
              {canOpen ? (
                <button
                  type='button'
                  onClick={() =>
                    setActive(
                      item.id === 'school' && item.verified
                        ? 'schools'
                        : item.id === 'workplace' && canVerify
                          ? 'chooser'
                          : item.id,
                    )
                  }
                  className='w-full text-left touch-manipulation transition active:bg-[#f8f9fb]'
                >
                  {row}
                </button>
              ) : (
                row
              )}
            </li>
          )
        })}
      </ul>

      {resolvedActive === 'chooser' && user ? (
        <VerifySheet
          title={t('verification.chooser.title')}
          onClose={() => closeVerify('chooser')}
        >
          <p className={verifyDescriptionClass}>
            {t('verification.chooser.descriptionV2')}
          </p>
          {/* 1.0.7: 학교 이메일(바로 공개)이 가장 빠르다 → 맨 위·강조. 회사 이메일·서류는 승인 후 공개 */}
          {(
            [
              { kind: 'school', title: t('verification.chooser.school'), hint: t('verification.chooser.schoolHint'), fastest: true },
              { kind: 'workplace', title: t('verification.chooser.workEmail'), hint: t('verification.chooser.approvalHint'), fastest: false },
              { kind: 'workplaceDocs', title: t('verification.chooser.documents'), hint: t('verification.chooser.documentsHint'), fastest: false },
            ] as const
          )
            .filter((choice) => choice.kind === 'school' || (!workplaceApproved && !workplacePending))
            .map((choice) => (
              <button
                key={choice.kind}
                type='button'
                onClick={() => {
                  onIdentityVerifyOpenChange?.(false)
                  setActive(choice.kind)
                }}
                className={
                  choice.fastest
                    ? 'flex w-full items-center gap-3 rounded-2xl bg-[var(--brand)] px-4 py-3.5 text-left text-white touch-manipulation'
                    : 'flex w-full items-center gap-3 rounded-2xl bg-white px-4 py-3.5 text-left text-[var(--foreground)] ring-1 ring-black/[0.08] touch-manipulation'
                }
              >
                <span className='min-w-0 flex-1'>
                  <span className='flex flex-wrap items-center gap-1.5'>
                    <span className='text-[15px] font-semibold tracking-tight'>{choice.title}</span>
                    {choice.fastest ? (
                      <span className='rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold'>
                        {t('verification.chooser.fastest')}
                      </span>
                    ) : null}
                  </span>
                  <span className={choice.fastest ? 'mt-0.5 block text-[12px] text-white/85' : 'mt-0.5 block text-[12px] text-[var(--muted)]'}>
                    {choice.hint}
                  </span>
                </span>
                <ChevronRight muted={choice.fastest} />
              </button>
            ))}
        </VerifySheet>
      ) : null}

      {resolvedActive === 'workplace' && user && (
        workplacePending || workplaceApproved ? (
          <WorkplaceStatusSheet
            approved={workplaceApproved}
            companyName={profile?.workplaceCompanyName}
            workEmail={profile?.workEmail}
            rejectReason={profile?.workplaceRejectReason}
            onClose={() => closeVerify('workplace')}
          />
        ) : (
          <WorkplaceEmailVerifyModal
            initialEmail={profile?.workEmail ?? ''}
            initialCompanyName={profile?.workplaceCompanyName ?? ''}
            onClose={() => closeVerify('workplace')}
            onSubmitted={(storedProfile) => {
              if (storedProfile) mergeStoredProfile(storedProfile)
              void refreshSession()
              success(t('verification.workplace.submittedToast'))
              closeVerify('workplace')
            }}
            onError={(msg) => toastError(msg)}
          />
        )
      )}

      {resolvedActive === 'workplaceDocs' && user && (
        workplacePending || workplaceApproved ? (
          <WorkplaceStatusSheet
            approved={workplaceApproved}
            companyName={profile?.workplaceCompanyName}
            workEmail={profile?.workEmail}
            rejectReason={profile?.workplaceRejectReason}
            onClose={() => closeVerify('workplaceDocs')}
          />
        ) : (
          <WorkplaceDocumentsFlow
            initialCompanyName={profile?.workplaceCompanyName}
            onClose={() => {
              void refreshSession()
              closeVerify('workplaceDocs')
            }}
            onSubmitted={(storedProfile) => {
              if (storedProfile) mergeStoredProfile(storedProfile)
            }}
          />
        )
      )}

      {resolvedActive === 'school' && user && (
        <SchoolEmailVerifyModal
          onClose={() => closeVerify('school')}
          onVerified={(schoolName, storedProfile, isPrimary) => {
            if (storedProfile) mergeStoredProfile(storedProfile)
            void refreshSession()
            success(
              schoolName
                ? t('verification.school.verifiedWithSchool', { school: schoolName })
                : t('verification.school.verifiedToast'),
            )
            closeVerify('school')
            onVerified?.()
            // 두 번째 학교부터는 바로 대표 학교를 고를 수 있게 학교 목록을 연다
            if (isPrimary === false) setActive('schools')
          }}
          onRegistered={() => {
            success(t('verification.school.registrationSentToast'))
            closeVerify('school')
          }}
          onError={(msg) => toastError(msg)}
        />
      )}

      {resolvedActive === 'schools' && user && (
        <SchoolsSheet
          schools={schools}
          onClose={() => setActive(null)}
          onAddSchool={() => setActive('school')}
          onChanged={(storedProfile, schoolName) => {
            if (storedProfile) mergeStoredProfile(storedProfile)
            success(t('verification.school.primaryChangedToast', { school: schoolName }))
          }}
          onError={(msg) => toastError(msg)}
        />
      )}

      {resolvedActive === 'instagram' && user && (
        <InstagramVerifySheet
          state={instagram ?? null}
          verifiedHandle={profile?.instagramVerified ? profile.instagramHandle : null}
          onClose={() => setActive(null)}
          onChanged={(next) => mergeStoredProfile({ instagram: next })}
          onError={(msg) => toastError(msg)}
        />
      )}
    </section>
  )
}
