'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type ReactNode } from 'react'

import { AuthorBadges, UserAvatar } from '@components'
import { useAuth } from '@hooks/useAuth'
import { useCity } from '@hooks/useCity'
import { getErrorMessage, useToast } from '@hooks/useToast'
import { cn } from '@lib'
import { getCommunityAuthorDisplayName, sanitizeCommunityNickname } from '@lib/community/author'
import { localizeCommunityError } from '@lib/community/client'
import { fetchPostRecommendSummary, togglePostRecommendRequest } from '@lib/community/engagement.client'
import { cityLoginPath } from '@lib/constants/cities'
import { useT } from '@lib/i18n/client'
import type { CommunityPost, CommunityRecommendSummary } from '@/types/nyc'

/**
 * Misaeng review header author part (job review / visa, owner 12-04, same as the app): set off from the title by a
 * hairline — photo, name with the verification marks, "time · 조회 N" under it, and the 추천 pill on the right.
 */
export function ReviewAuthorRow({
  post,
  boardId,
  loginNext,
  meta,
  className,
}: {
  post: CommunityPost
  /** job-review | status: the server's recommend notes the board */
  boardId: string
  loginNext: string
  /** the line under the name (time · views) */
  meta: ReactNode
  className?: string
}) {
  const t = useT('community')
  const name = getCommunityAuthorDisplayName(post, null, t)
  const avatarName = post.authorDeleted ? null : sanitizeCommunityNickname(post.authorNickname, post.authorEmail)

  return (
    <div className={cn('mt-5 flex items-center gap-3 border-t border-black/[0.06] pt-4', className)}>
      <div className='min-w-0 flex-1'>
        <div className='flex min-w-0 items-center gap-1.5'>
          <UserAvatar
            photoURL={post.authorPhotoURL?.trim() || null}
            name={avatarName}
            size='sm'
            className='!h-6 !w-6 shrink-0 text-[10px]'
          />
          <span className='min-w-0 truncate text-[15px] font-semibold text-[var(--foreground)]'>{name}</span>
          <AuthorBadges
            schoolId={post.authorSchoolId}
            schoolName={post.authorSchoolName}
            workplaceVerified={post.authorWorkplaceVerified} workplaceUnverified={post.authorWorkplaceUnverified} schoolUnverified={post.authorSchoolUnverified}
            instagramVerified={post.authorInstagramVerified}
            parent={post.authorParent}
            size='author'
            className='shrink-0 flex-nowrap'
          />
        </div>
        <div className='mt-1.5 flex min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap text-[12px] text-[var(--muted)]'>
          {meta}
        </div>
      </div>
      <ReviewRecommendButton
        postId={post.id}
        authorUid={post.authorUid}
        boardId={boardId}
        initialCount={post.recommendCount}
        loginNext={loginNext}
      />
    </div>
  )
}

/**
 * Light outlined 추천 pill, brand-filled once recommended. It flips at once; the server catches up in the background
 * (taps while a request is out are folded in) and a failure puts the last saved state back. Signed out → login;
 * the author sees the count only.
 */
export function ReviewRecommendButton({
  postId,
  authorUid,
  boardId,
  initialCount,
  loginNext,
}: {
  postId: string
  authorUid: string
  boardId: string
  initialCount: number
  loginNext: string
}) {
  const t = useT('community')
  const city = useCity()
  const { user, loading: authLoading } = useAuth()
  const { error: toastError, success } = useToast()
  const [count, setCount] = useState(Math.max(0, Number(initialCount) || 0))
  const [mine, setMine] = useState(false)
  /** what's on screen (taps can come faster than renders) */
  const want = useRef(false)
  /** what the server last said */
  const server = useRef<CommunityRecommendSummary | null>(null)
  const busy = useRef(false)
  const uid = user?.uid ?? null
  const isAuthor = Boolean(authorUid) && authorUid === uid

  useEffect(() => {
    let alive = true
    server.current = null
    void fetchPostRecommendSummary(postId, uid).then((summary) => {
      if (!alive) return
      server.current = summary
      if (busy.current) return
      want.current = summary.recommendedByMe
      setMine(summary.recommendedByMe)
      setCount(summary.count)
    })
    return () => {
      alive = false
    }
  }, [postId, uid])

  async function sync(viewerUid: string) {
    busy.current = true
    try {
      // Tapped before the first load answered: learn the server's state first (the POST flips it)
      if (!server.current) server.current = await fetchPostRecommendSummary(postId, viewerUid)
      for (let attempt = 0; attempt < 4; attempt += 1) {
        if (server.current && server.current.recommendedByMe === want.current) break
        server.current = await togglePostRecommendRequest({ postId, boardId, authorUid: viewerUid })
      }
      if (server.current && server.current.recommendedByMe === want.current) setCount(server.current.count)
    } catch (err) {
      const saved = server.current
      if (saved) {
        want.current = saved.recommendedByMe
        setMine(saved.recommendedByMe)
        setCount(saved.count)
      }
      toastError(getErrorMessage(localizeCommunityError(err, t), t('errors.recommendFailed')))
    } finally {
      busy.current = false
    }
  }

  function toggle() {
    if (!uid || isAuthor) return
    const next = !want.current
    want.current = next
    setMine(next)
    setCount((value) => Math.max(0, value + (next ? 1 : -1)))
    if (next) success(t('engagement.recommended'))
    if (!busy.current) void sync(uid)
  }

  const label = count > 0 ? count.toLocaleString() : t('engagement.recommend')
  const pill =
    'inline-flex h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-[13px] text-[13px] font-semibold tabular-nums touch-manipulation transition'
  const idle = 'bg-white text-[var(--foreground)] ring-1 ring-black/[0.1] hover:ring-black/[0.18]'

  if (!authLoading && !uid) {
    return (
      <Link href={cityLoginPath(city, loginNext)} className={cn(pill, idle)} aria-label={t('engagement.recommend')}>
        <ThumbIcon filled={false} />
        {label}
      </Link>
    )
  }

  return (
    <button
      type='button'
      onClick={toggle}
      disabled={isAuthor}
      aria-pressed={mine}
      aria-label={t('engagement.recommend')}
      className={cn(
        pill,
        mine ? 'bg-[var(--brand)] text-white shadow-[0_6px_14px_rgb(var(--brand-rgb)/0.22)]' : idle,
        'active:scale-[0.97] disabled:cursor-default disabled:active:scale-100',
      )}
    >
      <ThumbIcon filled={mine} />
      {label}
    </button>
  )
}

function ThumbIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      viewBox='0 0 24 24'
      fill={filled ? 'currentColor' : 'none'}
      stroke='currentColor'
      strokeWidth='2'
      strokeLinecap='round'
      strokeLinejoin='round'
      className='size-[15px] shrink-0'
      aria-hidden
    >
      <path d='M7 10v12' />
      <path d='M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z' />
    </svg>
  )
}
