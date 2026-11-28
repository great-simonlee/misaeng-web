'use client'

import { NYC_PAGE_SHELL_CLASS } from '@lib/constants/nyc'
import { cn } from '@lib'
import { byBrand } from '@lib/brand/design'
import { ProfileVerificationSection } from '@widgets/nyc/ProfileVerificationSection'
import { MyPageSkeleton } from '@widgets/nyc/MyPageSkeleton'
import { MyPageReferralSection } from '@widgets/nyc/MyPageReferralSection'
import { MyPageParentInviteSection } from '@widgets/nyc/MyPageParentInviteSection'
import { MyPageFamilySection } from '@widgets/nyc/MyPageFamilySection'
import {
  JobAlertVerifyCard,
  JustVerifiedLine,
  ParentAccountCard,
  QuizCard,
} from '@widgets/nyc/MyPageOnboardingCards'
import { MISAENG_DESIGN } from '@lib/brand/design'
import { MyPageReviewVerifications } from '@widgets/nyc/reviewDocs/MyPageReviewVerifications'
import { MyPageBlockedUsersSection } from '@widgets/nyc/MyPageBlockedUsersSection'
import { useMyPage } from './my-page/useMyPage'
import { LogoutSection } from './my-page/parts'
import {
  MyPageProfileColumn,
  MyPageProfileSettings,
  MyPageLanguageSection,
  MyPageNicknameSheet,
  MyPageLanguageSheet,
  MyPageProfileSetupSheet,
} from './my-page/sections'

export function MyPageScreen() {
  const page = useMyPage()
  const {
    t,
    schoolVerifyOpen,
    setSchoolVerifyOpen,
    workplaceVerifyOpen,
    setWorkplaceVerifyOpen,
    identityVerifyOpen,
    setIdentityVerifyOpen,
    workplaceDocsVerifyOpen,
    setWorkplaceDocsVerifyOpen,
    setJustVerified,
    workplaceStatus,
    identityVerified,
    isParent,
    showAfterVerifyLine,
    handleLogout,
    handleDeleteAccount,
    user,
    loading,
    sessionLoading,
    profile,
  } = page

  if (loading || sessionLoading) {
    return <MyPageSkeleton />
  }

  if (!user) {
    return <MyPageSkeleton />
  }

  return (
    <div className={byBrand('flex flex-1 flex-col bg-white', 'flex flex-1 flex-col bg-[linear-gradient(180deg,#f4f5f7_0%,#ffffff_55%,#ffffff_100%)]')}>
      <div
        className={cn(
          byBrand('flex flex-1 flex-col pb-14 pt-4 sm:pt-5 lg:pt-6 sm:pb-16 lg:pb-20', 'flex flex-1 flex-col pb-14 pt-8 sm:pb-16 sm:pt-10 lg:pb-20 lg:pt-12'),
          NYC_PAGE_SHELL_CLASS,
        )}
      >
        <div className='mb-6 lg:mb-8'>
          <p className='text-[11px] font-medium tracking-[0.18em] text-[var(--muted)]'>
            ACCOUNT
          </p>
          <h1 className='mt-1.5 text-[1.5rem] font-semibold tracking-[-0.03em] text-[var(--foreground)] lg:text-[1.75rem]'>
            {t('title')}
          </h1>
          {profile?.status === 'suspended' ? (
            <p className='mt-3 rounded-2xl bg-red-50 px-4 py-3 text-[13px] leading-relaxed text-red-700 ring-1 ring-red-100'>
              {t('suspendedNotice')}
            </p>
          ) : null}
        </div>

        <div className='grid gap-6 lg:grid-cols-[minmax(260px,300px)_minmax(0,1fr)] lg:items-start lg:gap-8'>
          <MyPageProfileColumn page={page} />

          {/* 설정 영역 */}
          <div className='min-w-0 space-y-6 lg:space-y-7'>
            <MyPageProfileSettings page={page} />

            <MyPageLanguageSection page={page} />

            {MISAENG_DESIGN && showAfterVerifyLine ? (
              <JustVerifiedLine quizAvailable={!profile?.onboardingQuizCompletedAt} />
            ) : null}

            {MISAENG_DESIGN && isParent ? <ParentAccountCard /> : null}

            {/* 1.0.9 (미생만): 학부모 → 자녀 (연결·프리미엄 결제), 회원 → 부모님 (요청 수락·연결 끊기) */}
            {MISAENG_DESIGN ? <MyPageFamilySection isParent={isParent} /> : null}

            <MyPageReferralSection />

            {/* 1.0.7 (미생만): 부모님 초대 30P · 최대 2명, 미생 퀴즈 10P */}
            {MISAENG_DESIGN && !isParent ? <MyPageParentInviteSection /> : null}
            {MISAENG_DESIGN && !isParent && identityVerified ? (
              <QuizCard completed={Boolean(profile?.onboardingQuizCompletedAt)} rewardPoints={10} />
            ) : null}

            <MyPageBlockedUsersSection />

            {/* 새 채용 공고 알림(평일 오후 1시)은 학교·직장 인증 회원만 받는다 (미생만) */}
            {MISAENG_DESIGN && !isParent && !identityVerified ? (
              <JobAlertVerifyCard
                workplacePending={workplaceStatus === 'pending'}
                onVerifySchool={() => setSchoolVerifyOpen(true)}
                onVerifyWorkplace={() => setWorkplaceVerifyOpen(true)}
              />
            ) : null}

            {/* 학부모 계정은 학교·직장 인증이 없다 */}
            {!isParent ? (
              <ProfileVerificationSection
                profile={profile}
                openSchoolVerify={schoolVerifyOpen}
                onSchoolVerifyOpenChange={setSchoolVerifyOpen}
                openWorkplaceVerify={workplaceVerifyOpen}
                onWorkplaceVerifyOpenChange={setWorkplaceVerifyOpen}
                openIdentityVerify={identityVerifyOpen}
                onIdentityVerifyOpenChange={setIdentityVerifyOpen}
                openWorkplaceDocsVerify={workplaceDocsVerifyOpen}
                onWorkplaceDocsVerifyOpenChange={setWorkplaceDocsVerifyOpen}
                onVerified={() => setJustVerified(true)}
              />
            ) : null}

            <MyPageReviewVerifications />
          </div>

          <LogoutSection
            onLogout={() => void handleLogout()}
            onDeleteAccount={() => void handleDeleteAccount()}
            className='mt-2 sm:mt-4 lg:hidden'
          />
        </div>
      </div>

      <MyPageNicknameSheet page={page} />

      <MyPageLanguageSheet page={page} />

      <MyPageProfileSetupSheet page={page} />
    </div>
  )
}
