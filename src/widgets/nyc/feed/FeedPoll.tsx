'use client'

import Link from 'next/link'
import { useState } from 'react'

import { useAuth } from '@hooks/useAuth'
import { useCity } from '@hooks/useCity'
import { useToast } from '@hooks/useToast'
import { cityLoginPath, hrefForCommunityPost } from '@lib/constants/cities'
import { POLL_CLOSED_CODE, POLL_RATE_LIMIT_CODE, type PollView } from '@lib/community/poll'
import { useT } from '@lib/i18n/client'
import { cn } from '@lib'

import { FeedRequestError, voteFeedPoll, type FeedPost } from './feedApi'
import { CheckCircleIcon } from './FeedIcons'

/** "2일 남음" / "3시간 남음" / "투표 종료" */
function pollTimeLeft(poll: PollView, t: (key: string, params?: Record<string, string | number>) => string): string {
  const left = poll.endsAt - Date.now()
  if (poll.closed || left <= 0) return t('feed.poll.closed')
  const minutes = Math.ceil(left / 60_000)
  if (minutes < 60) return t('feed.poll.minutesLeft', { count: minutes })
  const hours = Math.ceil(left / 3_600_000)
  if (hours < 24) return t('feed.poll.hoursLeft', { count: hours })
  return t('feed.poll.daysLeft', { count: Math.ceil(left / 86_400_000) })
}

/** The optimistic poll: my new choice, and the counts moved over when they are already shown */
function applying(optionIds: string[], poll: PollView): PollView {
  const known = poll.totalVotes != null
  const options = poll.options.map((option) => {
    if (!known) return option
    const was = poll.myVotes.includes(option.id)
    const now = optionIds.includes(option.id)
    return { ...option, votes: Math.max(0, (option.votes ?? 0) + (now ? 1 : 0) - (was ? 1 : 0)) }
  })
  return {
    ...poll,
    options,
    totalVotes: known ? options.reduce((sum, option) => sum + (option.votes ?? 0), 0) : null,
    voters: poll.voters + (poll.myVotes.length === 0 && optionIds.length > 0 ? 1 : 0),
    myVotes: optionIds,
  }
}

/**
 * The poll under a feed post's text (card and post page). Before voting: full-width options (single choice votes on
 * click; multiple choice ticks boxes, then 투표하기). After voting, once closed, or for the author: result bars with the
 * percentage, the leading option and my choices in brand color, ✓ on mine. Footer: "N명 참여 · 2일 남음" / "투표 종료".
 */
export function FeedPoll({
  post,
  compact = false,
  onChange,
}: {
  post: FeedPost
  compact?: boolean
  /** The poll after a vote (the parent keeps it so the card and the page agree) */
  onChange?: (poll: PollView) => void
}) {
  const t = useT('community')
  const { user } = useAuth()
  const city = useCity()
  const { error: toastError } = useToast()
  const [local, setLocal] = useState<PollView | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [revoting, setRevoting] = useState(false)
  const [voting, setVoting] = useState(false)
  const poll = local ?? post.poll ?? null
  if (!poll) return null

  const isAuthor = Boolean(user?.uid && post.authorUid && user.uid === post.authorUid)
  const hasVoted = poll.myVotes.length > 0
  const countsKnown = poll.totalVotes != null
  const closed = poll.closed || Date.now() >= poll.endsAt
  const results = !revoting && (closed || (countsKnown && (hasVoted || isAuthor)))
  const loginHref = cityLoginPath(city, hrefForCommunityPost(post, city))
  const optionSize = compact ? 'text-[14px]' : 'text-[15px]'
  const rowHeight = compact ? 'min-h-10' : 'min-h-11'
  const footerSize = compact ? 'text-[12px]' : 'text-[13px]'

  async function vote(optionIds: string[]) {
    if (!poll || voting) return
    const before = poll
    const next = applying(optionIds, before)
    setLocal(next)
    setVoting(true)
    try {
      const saved = await voteFeedPoll(post.id, optionIds)
      const shown = saved ?? next
      setLocal(shown)
      onChange?.(shown)
      setRevoting(false)
      setPicked([])
    } catch (err) {
      const code = err instanceof FeedRequestError ? err.code : null
      const status = err instanceof FeedRequestError ? err.status : 0
      if (code === POLL_CLOSED_CODE || status === 409) {
        setLocal({ ...before, closed: true })
        toastError(t('feed.poll.closedError'))
      } else {
        setLocal(before)
        toastError(code === POLL_RATE_LIMIT_CODE || status === 429 ? t('feed.poll.tooMany') : t('feed.poll.voteFailed'))
      }
    } finally {
      setVoting(false)
    }
  }

  const stop = (event: { preventDefault: () => void; stopPropagation: () => void }) => {
    event.preventDefault()
    event.stopPropagation()
  }

  const lead = Math.max(0, ...poll.options.map((option) => option.votes ?? 0))
  const total = Math.max(poll.totalVotes ?? 0, 0)

  return (
    <div className='space-y-2' onClick={stop} role='group'>
      {results
        ? poll.options.map((option) => {
            const votes = option.votes ?? 0
            const share = total > 0 ? votes / total : 0
            const mine = poll.myVotes.includes(option.id)
            const strong = mine || (lead > 0 && votes === lead)
            return (
              <div
                key={option.id}
                className={cn(
                  'relative flex items-center gap-1.5 overflow-hidden rounded-xl bg-white px-3.5 ring-1 ring-inset',
                  rowHeight,
                  mine ? 'ring-[rgb(var(--brand-rgb)/0.45)]' : 'ring-[var(--border)]',
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    'absolute inset-y-0 left-0 rounded-xl transition-[width] duration-500 ease-out',
                    strong ? 'bg-[rgb(var(--brand-rgb)/0.2)]' : 'bg-[var(--brand-subtle)]',
                  )}
                  style={{ width: votes > 0 ? `max(8px, ${share * 100}%)` : 0 }}
                />
                <span
                  className={cn(
                    'relative line-clamp-2 text-[var(--foreground)]',
                    optionSize,
                    strong ? 'font-semibold' : 'font-normal',
                  )}
                >
                  {option.text}
                </span>
                {mine ? (
                  <CheckCircleIcon size={14} className='relative shrink-0 text-[var(--brand)]' />
                ) : null}
                <span className='flex-1' />
                <span
                  className={cn(
                    'relative tabular-nums',
                    compact ? 'text-[13px]' : 'text-[14px]',
                    strong ? 'font-bold text-[var(--brand-deep)]' : 'font-medium text-[var(--muted-foreground)]',
                  )}
                >
                  {Math.round(share * 100)}%
                </span>
              </div>
            )
          })
        : poll.options.map((option) => {
            const chosen = poll.multi ? picked.includes(option.id) : voting && poll.myVotes.includes(option.id)
            const content = (
              <>
                {poll.multi ? (
                  <span
                    aria-hidden
                    className={cn(
                      'flex size-[17px] shrink-0 items-center justify-center rounded-[5px] ring-1 ring-inset',
                      chosen ? 'bg-[var(--brand)] ring-[var(--brand)]' : 'bg-white ring-[var(--border-muted)]',
                    )}
                  >
                    {chosen ? (
                      <svg viewBox='0 0 24 24' className='size-3 text-white' fill='none' stroke='currentColor' strokeWidth='3.2'>
                        <path d='m5 12.5 4.5 4.5L19 7.5' strokeLinecap='round' strokeLinejoin='round' />
                      </svg>
                    ) : null}
                  </span>
                ) : null}
                <span className={cn('line-clamp-2 text-left', optionSize, chosen ? 'font-semibold text-[var(--brand-deep)]' : 'font-medium text-[var(--foreground)]')}>
                  {option.text}
                </span>
              </>
            )
            const rowClass = cn(
              'flex w-full items-center gap-2.5 rounded-xl px-3.5 ring-inset transition touch-manipulation',
              rowHeight,
              chosen
                ? 'bg-[var(--brand-soft)] ring-[1.2px] ring-[rgb(var(--brand-rgb)/0.6)]'
                : 'bg-white ring-1 ring-[var(--border)] hover:bg-[#fafbfc]',
            )
            if (!user) {
              return (
                <Link key={option.id} href={loginHref} onClick={(event) => event.stopPropagation()} className={rowClass} aria-label={t('feed.loginToVote')}>
                  {content}
                </Link>
              )
            }
            return (
              <button
                key={option.id}
                type='button'
                disabled={voting}
                aria-pressed={chosen}
                onClick={(event) => {
                  stop(event)
                  if (poll.multi) {
                    setPicked((prev) => (prev.includes(option.id) ? prev.filter((id) => id !== option.id) : [...prev, option.id]))
                  } else {
                    void vote([option.id])
                  }
                }}
                className={cn(rowClass, 'disabled:opacity-70')}
              >
                {content}
              </button>
            )
          })}

      {!results && poll.multi && user ? (
        <button
          type='button'
          disabled={picked.length === 0 || voting}
          onClick={(event) => {
            stop(event)
            void vote(poll.options.map((option) => option.id).filter((id) => picked.includes(id)))
          }}
          className={cn(
            'flex w-full items-center justify-center rounded-xl font-semibold text-white transition',
            rowHeight,
            optionSize,
            picked.length > 0 || voting ? 'bg-[var(--brand)] hover:bg-[var(--brand-hover)]' : 'bg-[#e5e7eb] text-[var(--muted)]',
          )}
        >
          {voting ? <span className='size-4 animate-spin rounded-full border-2 border-white/40 border-t-white' /> : t('feed.poll.vote')}
        </button>
      ) : null}

      <div className={cn('flex items-center gap-1.5 pt-0.5', footerSize)}>
        <span className='truncate text-[var(--muted)]'>
          {[
            t('feed.poll.voters', { count: poll.voters }),
            poll.multi && !closed ? t('feed.poll.multiHint') : null,
            pollTimeLeft({ ...poll, closed }, t),
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
        {voting && (!poll.multi || results) ? (
          <span className='size-3 animate-spin rounded-full border-[1.5px] border-[var(--border-muted)] border-t-[var(--muted)]' />
        ) : null}
        <span className='flex-1' />
        {!closed && user ? (
          results ? (
            <button
              type='button'
              onClick={(event) => {
                stop(event)
                setPicked(poll.myVotes)
                setRevoting(true)
              }}
              className='shrink-0 py-1 font-semibold text-[var(--brand)] hover:underline'
            >
              {hasVoted ? t('feed.poll.revote') : t('feed.poll.vote')}
            </button>
          ) : revoting ? (
            <button
              type='button'
              onClick={(event) => {
                stop(event)
                setPicked([])
                setRevoting(false)
              }}
              className='shrink-0 py-1 font-semibold text-[var(--brand)] hover:underline'
            >
              {t('comments.cancel')}
            </button>
          ) : !countsKnown ? (
            <span className={cn('shrink-0 text-[var(--slate-muted)]', compact ? 'text-[11px]' : 'text-[12px]')}>
              {t('feed.poll.resultsHidden')}
            </span>
          ) : null
        ) : null}
      </div>
    </div>
  )
}
