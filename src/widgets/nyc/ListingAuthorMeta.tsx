'use client'

import type { ReactNode } from 'react'

import { AuthorBadges, SchoolBadge, UserAvatar } from '@components'
import { getCommunityAuthorDisplayName, sanitizeCommunityNickname } from '@lib/community/author'
import { useT } from '@lib/i18n/client'
import type { CommunityPost } from '@/types/nyc'

type ListingAuthorMetaProps = {
  post: CommunityPost
  /** 닉네임 옆 학교 인증 배지 */
  showSchool?: boolean
  /** 작성자 뒤에 붙는 조회수·시간 등 */
  children?: ReactNode
}

/** 목록 카드용 작성자(프로필 사진 + 닉네임) */
export function ListingAuthorMeta({
  post,
  showSchool = false,
  children,
}: ListingAuthorMetaProps) {
  const t = useT('community')
  const authorName = getCommunityAuthorDisplayName(post, null, t)
  const avatarName = post.authorDeleted ? null : sanitizeCommunityNickname(post.authorNickname, post.authorEmail)
  const authorPhoto = post.authorPhotoURL?.trim() || null

  return (
    <span className='inline-flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5'>
      <UserAvatar
        photoURL={authorPhoto}
        name={avatarName}
        size='sm'
        className='!h-5 !w-5 text-[9px]'
      />
      <span className='font-semibold text-[var(--muted-foreground)]'>
        {authorName}
      </span>
      {showSchool ? (
        <SchoolBadge schoolId={post.authorSchoolId} size='author' />
      ) : null}
      {post.authorWorkplaceVerified || post.authorWorkplaceUnverified || post.authorSchoolUnverified ? (
        <AuthorBadges workplaceVerified={post.authorWorkplaceVerified} workplaceUnverified={post.authorWorkplaceUnverified} schoolUnverified={post.authorSchoolUnverified} size='author' />
      ) : null}
      {children ? (
        <>
          <span className='text-black/20' aria-hidden>
            ·
          </span>
          {children}
        </>
      ) : null}
    </span>
  )
}
