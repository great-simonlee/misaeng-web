'use client'

import { useCallback } from 'react'

import { LoadingState, PullToRefresh } from '@components'
import { useAuth } from '@hooks/useAuth'
import { useCity, useCityPath } from '@hooks/useCity'
import { usePagedList } from '@hooks/usePagedList'
import { cityLoginPath } from '@lib/constants/cities'
import { useT } from '@lib/i18n/client'
import { BoardPageShell } from '@widgets/nyc/BoardPageShell'
import { PagedListFooter } from '@widgets/nyc/PagedListFooter'
import { fetchFeedPage, type FeedPost } from '@widgets/nyc/feed/feedApi'
import { FeedCard, FeedComposerEntry } from '@widgets/nyc/feed/FeedCard'
import { CommentIcon } from '@widgets/nyc/feed/FeedIcons'

/**
 * 피드 (owner 12-10, Misaeng web — same as the app's FeedListView): the old 질문·자유 board as one newest-first feed of
 * the viewer's community space (the server picks it; guests see the Korean space). No 질문/자유 tabs, no title row:
 * the composer row on top, then the posts, 20 a page.
 */
export function FeedScreen() {
  const t = useT('community')
  const tCommon = useT('common')
  const city = useCity()
  const href = useCityPath()
  const { user, loading: authLoading } = useAuth()

  const fetchPage = useCallback((cursor: string | null, signal: AbortSignal) => fetchFeedPage(city, cursor, signal), [city])
  // The space depends on who is signed in: start again when that changes
  const feed = usePagedList<FeedPost>(`feed:${city}:${user?.uid ?? 'guest'}`, fetchPage, { enabled: !authLoading })

  const composeHref = user ? href('/anonymous/new') : cityLoginPath(city, href('/anonymous/new'))

  return (
    <PullToRefresh onRefresh={feed.reload}>
      <BoardPageShell width='narrow' railBoardId='anonymous'>
        <div className='pb-16 pt-0 sm:pt-6'>
          <h1 className='sr-only'>{t('feed.title')}</h1>
          <div className='overflow-hidden bg-white sm:rounded-2xl sm:ring-1 sm:ring-black/[0.05]'>
            <FeedComposerEntry href={composeHref} />
            <div className='h-px bg-black/[0.06]' />
            {feed.loading || authLoading ? (
              <LoadingState label={t('feed.loading')} className='bg-white py-20' />
            ) : feed.error && feed.items.length === 0 ? (
              <div className='flex flex-col items-center gap-3 px-6 py-16 text-center'>
                <p className='text-[14px] text-[var(--muted)]'>{t('feed.loadFailed')}</p>
                <button
                  type='button'
                  onClick={feed.retry}
                  className='h-9 rounded-full bg-white px-4 text-[13px] font-semibold text-[var(--foreground)] ring-1 ring-black/[0.08] hover:bg-[#fafbfc]'
                >
                  {tCommon('actions.retry')}
                </button>
              </div>
            ) : feed.items.length === 0 ? (
              <div className='flex flex-col items-center px-6 py-16 text-center'>
                <span className='flex size-12 items-center justify-center rounded-full bg-[var(--brand-soft)] text-[var(--brand)]'>
                  <CommentIcon size={22} />
                </span>
                <p className='mt-3 text-[15px] font-semibold text-[var(--foreground)]'>{t('feed.emptyTitle')}</p>
                <p className='mt-1 text-[13px] text-[var(--muted)]'>{t('feed.emptyBody')}</p>
              </div>
            ) : (
              <div className='divide-y divide-black/[0.06]'>
                {feed.items.map((post) => (
                  <FeedCard key={post.id} post={post} />
                ))}
              </div>
            )}
          </div>
          {!feed.loading && feed.items.length > 0 ? (
            <PagedListFooter
              sentinelRef={feed.sentinelRef}
              hasMore={feed.hasMore}
              loadingMore={feed.loadingMore}
              failed={Boolean(feed.error)}
              onRetry={feed.retry}
              retryLabel={tCommon('actions.retry')}
              failedLabel={t('feed.loadFailed')}
            />
          ) : null}
        </div>
      </BoardPageShell>
    </PullToRefresh>
  )
}
