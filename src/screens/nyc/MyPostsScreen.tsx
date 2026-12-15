'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { LoadingState, SchoolBadge } from '@components'
import { useAuth } from '@hooks/useAuth'
import { useCity, useCityPath } from '@hooks/useCity'
import { getErrorMessage, useToast } from '@hooks/useToast'
import {
  cityLoginPath,
  hrefForCommunityPost,
  type CityId,
} from '@lib/constants/cities'
import {
  deleteCommunityPostRequest,
  postDeleteConfirmText,
  fetchMyCommunityPosts,
  localizeCommunityError,
} from '@lib/community/client'
import {
  getCityCategories,
  getNycCategory,
  isCommunityBoardId,
  NYC_PAGE_SHELL_CLASS,
  resolveMergedCommunityBoardId,
  type NycCommunityBoardId,
} from '@lib/constants/nyc'
import { useT } from '@lib/i18n/client'
import { getFoodCuisineLabel } from '@lib/community/food'
import type { Translate } from '@lib/i18n/translate'
import { cn } from '@lib'
import { byBrand } from '@lib/brand/design'
import type { CommunityPost } from '@/types/nyc'
import {
  AccountCategoryChip,
  AccountCategorySideItem,
} from '@widgets/nyc/AccountCategoryNav'
import { ChipScrollRow } from '@widgets/nyc/ChipScrollRow'

function getMyPostsCategories(city: CityId) {
  return getCityCategories(city).filter(
    (
      category,
    ): category is (typeof category & { id: NycCommunityBoardId }) =>
      isCommunityBoardId(category.id),
  )
}

type MyPostItem = {
  id: string
  title: string
  meta: string
  href: string
  editHref: string | null
  categoryId: NycCommunityBoardId
  authorSchoolId: string | null
  status: 'open' | 'closed'
  /** 직장 인증 승인 전 보류 글 ("검토 중") */
  pendingApproval: boolean
  canManage: boolean
}

type CategoryFilter = 'all' | NycCommunityBoardId

export function MyPostsScreen() {
  const t = useT('me')
  const tCommunity = useT('community')
  const tRoot = useT()
  const boardTitle = (id: string) => tRoot(`community.categories.${id}.title`)
  const { user, loading } = useAuth()
  const city = useCity()
  const href = useCityPath()
  const router = useRouter()
  const { error: toastError, success } = useToast()
  const [posts, setPosts] = useState<MyPostItem[]>([])
  const [loadingPosts, setLoadingPosts] = useState(true)
  const [category, setCategory] = useState<CategoryFilter>('all')
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const boards = useMemo(() => getMyPostsCategories(city), [city])

  useEffect(() => {
    if (loading) return
    if (!user) {
      router.replace(cityLoginPath(city, href('/me/posts')))
    }
  }, [user, loading, router, city, href])

  const loadPosts = useCallback(async () => {
    if (!user) {
      setLoadingPosts(false)
      return
    }
    setLoadingPosts(true)
    try {
      const community = await fetchMyCommunityPosts()
      setPosts(mapCommunity(community, city, t, tRoot))
    } catch (err) {
      toastError(getErrorMessage(localizeCommunityError(err, tCommunity), t('posts.loadFailed')))
      setPosts([])
    } finally {
      setLoadingPosts(false)
    }
  }, [user, toastError, city, t, tRoot, tCommunity])

  useEffect(() => {
    if (loading || !user) return
    void loadPosts()
  }, [loading, user, loadPosts])

  async function handleDelete(post: MyPostItem) {
    if (!post.canManage) return
    setDeletingId(post.id)
    const message = await postDeleteConfirmText(post.id, t('posts.deleteConfirm', { title: post.title }), tRoot)
    if (!window.confirm(message)) {
      setDeletingId(null)
      return
    }
    try {
      await deleteCommunityPostRequest(post.id)
      setPosts((prev) => prev.filter((item) => item.id !== post.id))
      success(t('posts.deleted'))
    } catch (err) {
      toastError(getErrorMessage(localizeCommunityError(err, tCommunity), t('posts.deleteFailed')))
    } finally {
      setDeletingId(null)
    }
  }

  const counts = useMemo(() => {
    const map = Object.fromEntries(
      boards.map((category) => [category.id, 0]),
    ) as Record<NycCommunityBoardId, number>
    for (const post of posts) {
      map[post.categoryId] = (map[post.categoryId] ?? 0) + 1
    }
    return map
  }, [posts, boards])

  const filteredPosts = useMemo(() => {
    if (category === 'all') return posts
    return posts.filter((post) => post.categoryId === category)
  }, [posts, category])

  const sortedBoards = useMemo(() => {
    return [...boards].sort((a, b) => {
      const diff = counts[b.id] - counts[a.id]
      if (diff !== 0) return diff
      return (
        boards.findIndex((c) => c.id === a.id) -
        boards.findIndex((c) => c.id === b.id)
      )
    })
  }, [counts, boards])

  const selectedBoard =
    category === 'all'
      ? null
      : boards.find((c) => c.id === category) ?? null

  if (loading) {
    return <LoadingState fullPage />
  }

  if (!user) {
    return <LoadingState fullPage label={t('list.redirectingToLogin')} />
  }

  return (
    <div className={byBrand('relative flex flex-1 flex-col bg-white', 'relative flex flex-1 flex-col bg-[linear-gradient(180deg,#f4f5f7_0%,#ffffff_55%,#ffffff_100%)]')}>
      <div
        className={cn(
          byBrand('flex flex-1 flex-col pb-14 pt-4 sm:pt-5 lg:pt-6 sm:pb-16 lg:pb-20', 'flex flex-1 flex-col pb-14 pt-8 sm:pb-16 sm:pt-10 lg:pb-20 lg:pt-12'),
          NYC_PAGE_SHELL_CLASS,
        )}
      >
        <div className='flex flex-wrap items-end justify-between gap-4'>
          <div className='min-w-0'>
            <p className='text-[11px] font-medium tracking-[0.18em] text-[var(--muted)]'>
              ACCOUNT
            </p>
            <h1 className='mt-1.5 text-[1.5rem] font-semibold tracking-[-0.03em] text-[var(--foreground)] lg:text-[1.75rem]'>
              {t('posts.title')}
            </h1>
            <p className='mt-1.5 text-[14px] text-[var(--muted-foreground)]'>
              {t('posts.description')}
            </p>
          </div>
          <span className='rounded-full bg-white px-3 py-1.5 text-[13px] tabular-nums text-[var(--muted)] ring-1 ring-black/[0.06]'>
            {loadingPosts
              ? '…'
              : category === 'all'
                ? t('list.totalCount', { count: posts.length })
                : t('list.count', { count: filteredPosts.length })}
          </span>
        </div>

        <div className='mt-8 grid flex-1 gap-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:items-stretch lg:gap-8'>
          <aside className='hidden lg:block'>
            <div className='sticky top-24 overflow-hidden rounded-[1.25rem] bg-white p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)] ring-1 ring-black/[0.04]'>
              <p className='px-3 pb-2 pt-2.5 text-[11px] font-medium tracking-[0.14em] text-[var(--muted)]'>
                {t('list.categoryHeading')}
              </p>
              <nav className='flex flex-col gap-0.5' aria-label={t('posts.categoryAria')}>
                <AccountCategorySideItem
                  label={t('list.all')}
                  count={posts.length}
                  active={category === 'all'}
                  onClick={() => setCategory('all')}
                />
                {sortedBoards.map((board) => (
                  <AccountCategorySideItem
                    key={board.id}
                    label={boardTitle(board.id)}
                    count={counts[board.id]}
                    active={category === board.id}
                    onClick={() => setCategory(board.id)}
                  />
                ))}
              </nav>
            </div>
          </aside>

          <div className='flex min-h-0 min-w-0 flex-1 flex-col'>
            {!loadingPosts && (
              <div className='mb-5 shrink-0 lg:hidden'>
                <ChipScrollRow
                  ariaLabel={t('posts.categoryAria')}
                  leading={
                    <AccountCategoryChip
                      variant='lead'
                      label={t('list.all')}
                      active={category === 'all'}
                      count={posts.length}
                      onClick={() => setCategory('all')}
                    />
                  }
                >
                  {sortedBoards.map((board) => (
                    <AccountCategoryChip
                      key={board.id}
                      label={boardTitle(board.id)}
                      active={category === board.id}
                      count={counts[board.id]}
                      onClick={() => setCategory(board.id)}
                    />
                  ))}
                </ChipScrollRow>
              </div>
            )}

            {loadingPosts ? (
              <LoadingState
                className='flex-1 py-16'
                label={t('list.loading')}
              />
            ) : filteredPosts.length === 0 ? (
              <div className='flex flex-1 flex-col items-center justify-center rounded-[1.25rem] bg-white px-6 py-14 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)] ring-1 ring-black/[0.04] lg:py-20'>
                <p className='text-[15px] font-semibold tracking-tight text-[var(--foreground)] lg:text-base'>
                  {category === 'all'
                    ? t('posts.emptyAll')
                    : t('posts.emptyCategory', {
                        category: selectedBoard
                          ? boardTitle(selectedBoard.id)
                          : t('list.thisCategory'),
                      })}
                </p>
                <p className='mt-1.5 text-[13px] leading-relaxed text-[var(--muted-foreground)]'>
                  {category === 'all'
                    ? t('posts.emptyAllHint')
                    : t('posts.emptyCategoryHint')}
                </p>
                <Link
                  href={selectedBoard?.href ?? href()}
                  className='mt-5 inline-flex h-10 items-center rounded-full bg-[var(--foreground)] px-5 text-[13px] font-semibold text-white touch-manipulation transition hover:bg-[var(--navy-light)]'
                >
                  {selectedBoard
                    ? t('list.viewBoard', { board: boardTitle(selectedBoard.id) })
                    : t('posts.browseBoards')}
                </Link>
              </div>
            ) : (
              <ul className='overflow-hidden rounded-[1.25rem] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)] ring-1 ring-black/[0.04]'>
                {filteredPosts.map((post, index) => (
                  <li
                    key={`${post.href}-${post.id}`}
                    className={cn(
                      index !== filteredPosts.length - 1 &&
                        'border-b border-[#f0f1f3]',
                    )}
                  >
                    <div className='flex items-start gap-3 px-5 py-4 lg:gap-4 lg:px-6 lg:py-5'>
                      <Link
                        href={post.href}
                        className='min-w-0 flex-1 touch-manipulation transition hover:opacity-80'
                      >
                        <div className='flex flex-wrap items-center gap-1.5'>
                          {category === 'all' && (
                            <span className='text-[11px] font-medium tracking-wide text-[var(--brand)]'>
                              {boardTitle(post.categoryId)}
                            </span>
                          )}
                          {post.pendingApproval ? (
                            <span className='rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200/70'>
                              {t('posts.inReview')}
                            </span>
                          ) : null}
                        </div>
                        <div
                          className={cn(
                            'flex flex-wrap items-center gap-1.5',
                            category === 'all' ? 'mt-1' : undefined,
                          )}
                        >
                          <p className='truncate text-[15px] font-semibold tracking-tight text-[var(--foreground)] lg:text-base'>
                            {post.title}
                          </p>
                          <SchoolBadge schoolId={post.authorSchoolId} />
                        </div>
                        <p className='mt-0.5 truncate text-[12px] text-[var(--muted)] lg:text-[13px]'>
                          {post.meta}
                        </p>
                      </Link>

                      {post.canManage ? (
                        <div className='flex shrink-0 items-center gap-1.5 pt-0.5'>
                          {post.editHref ? (
                            <Link
                              href={post.editHref}
                              className='inline-flex h-8 items-center rounded-full bg-[#f3f4f6] px-3 text-[12px] font-semibold text-[var(--foreground)] touch-manipulation transition hover:bg-[#e8eaee]'
                            >
                              {t('posts.edit')}
                            </Link>
                          ) : null}
                          <button
                            type='button'
                            disabled={deletingId === post.id}
                            onClick={() => void handleDelete(post)}
                            className='inline-flex h-8 items-center rounded-full px-3 text-[12px] font-semibold text-red-600 touch-manipulation transition hover:bg-red-50 disabled:opacity-50'
                          >
                            {deletingId === post.id ? t('posts.deleting') : t('posts.delete')}
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function mapCommunity(
  posts: CommunityPost[],
  city: CityId,
  t: Translate,
  tRoot: Translate,
): MyPostItem[] {
  return posts.map((post) => {
    const mergedId =
      resolveMergedCommunityBoardId(post.categoryId) ?? post.categoryId
    const category = getNycCategory(mergedId)
    const categoryId = (category?.id ?? mergedId) as NycCommunityBoardId
    const isMock = post.id.startsWith('mock-')
    return {
      id: post.id,
      title: post.title,
      meta:
        [
          categoryId === 'status' ? null : post.location,
          categoryId === 'food' ? getFoodCuisineLabel(post.detail, (key, params) => tRoot(`food.${key}`, params)) : post.detail,
        ]
          .filter(Boolean)
          .join(' · ') ||
        t('list.viewDetail'),
      href: hrefForCommunityPost(post, city),
      editHref: isMock ? null : hrefForCommunityPost(post, city, 'edit'),
      categoryId,
      authorSchoolId: post.authorSchoolId,
      status: post.status === 'closed' ? 'closed' : 'open',
      pendingApproval: post.pendingApproval === true,
      canManage: !isMock,
    }
  })
}
