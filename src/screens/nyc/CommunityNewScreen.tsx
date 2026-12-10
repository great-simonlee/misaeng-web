'use client'

import { LoadingState } from '@components'
import { canWriteOnBoard, isAccountSuspended } from '@lib/community/schoolGate'
import { BoardPageShell } from '@widgets/nyc/BoardPageShell'
import { AccountSuspendedNotice } from '@widgets/nyc/AccountSuspendedNotice'
import { SchoolVerificationRequired } from '@widgets/nyc/SchoolVerificationRequired'
import { CptOptWriteScreen } from '@screens/nyc/CptOptWriteScreen'
import { JobReviewWriteScreen } from '@screens/nyc/JobReviewWriteScreen'
import { AnonymousWriteScreen } from '@screens/nyc/AnonymousWriteScreen'
import { FeedComposerScreen } from '@screens/nyc/FeedComposerScreen'
import { RoommateWriteScreen } from '@screens/nyc/RoommateWriteScreen'
import { MISAENG_DESIGN } from '@lib/brand/design'
import { useCommunityBoardWriteForm } from './community-new/useCommunityBoardWriteForm'
import type { CommunityNewScreenProps } from './community-new/types'
import { FoodWriteFormMisaeng } from './community-new/FoodWriteFormMisaeng'
import { FoodWriteFormClassic } from './community-new/FoodWriteFormClassic'
import { BoardWriteFormMisaeng, BoardWriteFormClassic } from './community-new/BoardWriteForm'

export function CommunityNewScreen({
  boardId,
  title,
  editPostId,
}: CommunityNewScreenProps) {
  if (boardId === 'status') {
    return <CptOptWriteScreen title={title} editPostId={editPostId} />
  }
  if (boardId === 'job-review') {
    return <JobReviewWriteScreen title={title} editPostId={editPostId} />
  }
  if (boardId === 'roommate') {
    return <RoommateWriteScreen title={title} editPostId={editPostId} />
  }
  if (boardId === 'anonymous') {
    // 피드 (owner 12-10): Misaeng writes feed posts in the Threads-style composer, like the app
    if (MISAENG_DESIGN) return <FeedComposerScreen editPostId={editPostId} />
    return <AnonymousWriteScreen title={title} editPostId={editPostId} />
  }

  return (
    <CommunityBoardNewScreen
      boardId={boardId}
      title={title}
      editPostId={editPostId}
    />
  )
}

function CommunityBoardNewScreen({
  boardId,
  title,
  editPostId,
}: CommunityNewScreenProps) {
  const form = useCommunityBoardWriteForm({ boardId, editPostId })
  const {
    isFood,
    t,
    loginNext,
    user,
    profile,
    loading,
    isAuthenticated,
    loadingEdit,
    draftHydrated,
  } = form

  if (loading || loadingEdit || !isAuthenticated || !user || !draftHydrated) {
    return (
      <BoardPageShell width='narrow' rail={null}>
        <LoadingState
          fullPage
          label={
            !loading && !isAuthenticated
              ? t('write.redirectingToLogin')
              : undefined
          }
        />
      </BoardPageShell>
    )
  }

  if (isAccountSuspended(profile)) {
    return <AccountSuspendedNotice />
  }

  if (!canWriteOnBoard(profile, boardId)) {
    return <SchoolVerificationRequired nextPath={loginNext} boardId={boardId} />
  }

  const props = { boardId, title, editPostId, form }
  if (isFood && MISAENG_DESIGN) return <FoodWriteFormMisaeng {...props} />
  if (isFood) return <FoodWriteFormClassic {...props} />
  if (MISAENG_DESIGN) return <BoardWriteFormMisaeng {...props} />
  return <BoardWriteFormClassic {...props} />
}
