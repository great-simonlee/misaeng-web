'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'

import { LoadingState, PullToRefresh, AuthorBadges } from '@components'
import { useAuth } from '@hooks/useAuth'
import { useCity, useCityPath } from '@hooks/useCity'
import { getErrorMessage, useToast } from '@hooks/useToast'
import {
  communityPostMatchesCity,
  hrefForCommunityPost,
  isSharedCommunityBoard,
} from '@lib/constants/cities'
import {
  CommunityBlockedPostError,
  deleteCommunityPostRequest,
  postDeleteConfirmText,
  fetchCommunityPost,
  localizeCommunityError,
} from '@lib/community/client'
import { recordCommunityView } from '@lib/community/engagement.client'
import {
  NYC_COMMUNITY_BOARD_META,
  communityBoardKey,
  isAnonymousBoard,
  isStatusCommunityBoard,
  type NycCommunityBoardId,
} from '@lib/constants/nyc'
import { useT } from '@lib/i18n/client'
import { MISAENG_DESIGN } from '@lib/brand/design'
import type { CommunityPost } from '@/types/nyc'
import {
  BoardBackLink,
  BoardMetaChip,
  BoardPageShell,
  BoardSurface,
  boardToneForId,
} from '@widgets/nyc/BoardPageShell'
import { CommunityRichBody } from '@widgets/nyc/CommunityRichBody'
import { CommunityCommentsSection } from '@widgets/nyc/CommunityCommentsSection'
import { CommunityPostFooter } from '@widgets/nyc/CommunityPostFooter'
import { useCommunityFormat } from '@widgets/nyc/CommunityPostCard'
import { TranslationNotice, useTranslatedContent } from '@widgets/TranslationNotice'
import { FoodDetailContent } from '@widgets/nyc/FoodDetailContent'
import { CptOptDetailContent } from '@widgets/nyc/CptOptDetailContent'
import { JobReviewDetailContent } from '@widgets/nyc/JobReviewDetailContent'
import { MarketDetailContent } from '@widgets/nyc/MarketListing'
import { RoommateDetailContent } from '@widgets/nyc/RoommateDetailContent'
import { EmptyState } from '@widgets/nyc/EmptyState'
import { FeedPostDetail } from '@widgets/nyc/feed/FeedPostDetail'
import { ReviewVerificationEntry } from '@widgets/nyc/reviewDocs/ReviewVerificationEntry'
import { analyticsPostType } from '@lib/analytics/postType'
import { useTrackView } from '@lib/analytics/useTrackView'
import { ReviewLockNotice } from '@widgets/nyc/protect/ReviewProtection'

interface CommunityDetailScreenProps {
  boardId: NycCommunityBoardId
  title: string
  postId: string
  /** 피드 post opened from a shared link while the website feed is off: read-only, no list link, "앱에서 보기" CTA */
  feedReadOnly?: boolean
}

export function CommunityDetailScreen({
  boardId,
  title,
  postId,
  feedReadOnly = false,
}: CommunityDetailScreenProps) {
  const t = useT('community')
  const tRoot = useT()
  const format = useCommunityFormat()
  const city = useCity()
  const href = useCityPath()
  const meta = NYC_COMMUNITY_BOARD_META[boardId]
  const { user } = useAuth()
  const { error: toastError, success } = useToast()
  const router = useRouter()
  const searchParams = useSearchParams()
  // 회사 페이지에서 들어왔으면 뒤로가기를 그 회사 페이지로
  const fromCompany = parseFromCompany(
    searchParams.get('company'),
    searchParams.get('companyName'),
    t('detail.companyPageFallback'),
  )
  const [storedPost, setPost] = useState<CommunityPost | null>(null)
  // 번역된 글이면 "원문 보기"로 원문과 번역을 오간다
  const translated = useTranslatedContent<CommunityPost, CommunityPost | null>(storedPost, 'post')
  const post = translated.item
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  useTrackView('post_viewed', storedPost?.id, {
    post_id: storedPost?.id,
    post_type: analyticsPostType(boardId),
    board: boardId,
    from: fromCompany ? 'company' : undefined,
  })
  // 내가 차단한 사용자의 글
  const [blocked, setBlocked] = useState(false)

  const loadPost = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!opts?.silent) {
        setLoading(true)
        setError(null)
      }
      try {
        const data = await fetchCommunityPost(postId)
        setPost(data)
        setError(null)
        setBlocked(false)
      } catch (err) {
        if (err instanceof CommunityBlockedPostError) {
          setPost(null)
          setError(null)
          setBlocked(true)
          return
        }
        const msg = getErrorMessage(
          localizeCommunityError(err, t),
          t('detail.loadFailed'),
        )
        setError(msg)
        if (!opts?.silent) toastError(msg)
        throw err
      } finally {
        setLoading(false)
      }
    },
    [postId, t, toastError],
  )

  useEffect(() => {
    let cancelled = false
    void loadPost().catch(() => {
      if (cancelled) return
    })
    return () => {
      cancelled = true
    }
  }, [loadPost])

  useEffect(() => {
    if (!postId) return
    void recordCommunityView(postId).then((result) => {
      if (!result) return
      setPost((current) => {
        if (!current) return current
        if ('viewCount' in result) {
          return { ...current, viewCount: result.viewCount }
        }
        return { ...current, viewCount: current.viewCount + 1 }
      })
    }).catch(() => {})
  }, [postId])

  const refreshPost = useCallback(async () => {
    await loadPost({ silent: true })
  }, [loadPost])

  async function handleDelete() {
    if (!post || !user) return
    const message = await postDeleteConfirmText(post.id, t('detail.deleteConfirm', { title: post.title }), tRoot)
    if (!window.confirm(message)) return
    try {
      await deleteCommunityPostRequest(post.id)
      success(t('detail.deleted'))
      router.push(href('/me/posts'))
    } catch (err) {
      toastError(
        getErrorMessage(
          localizeCommunityError(err, t),
          t('errors.deleteFailed'),
        ),
      )
    }
  }

  // Misaeng: one reading width for every post type (owner 11-23 web review). Ellieo: 면접·취업 후기는 회사 페이지와 같은 넓은 폭
  // 중고거래 상세: a product page at the navbar width (owner 11-23)
  const isMarketDetail = boardId === 'marketplace' && MISAENG_DESIGN
  const shellWidth = isMarketDetail
    ? 'wide'
    : MISAENG_DESIGN
    ? boardId === 'food' ? 'narrow' : 'medium'
    : boardId === 'job-review' ? 'wide' : 'narrow'

  if (loading) {
    return (
      <PullToRefresh onRefresh={refreshPost}>
        <BoardPageShell width={shellWidth}>
          <LoadingState fullPage label={t('detail.loading')} />
        </BoardPageShell>
      </PullToRefresh>
    )
  }

  if (blocked) {
    return (
      <PullToRefresh onRefresh={refreshPost}>
        <BoardPageShell width={shellWidth} className='py-12'>
          <EmptyState
            title={t('blocks.blockedPostTitle')}
            description={t('blocks.blockedPostDescription')}
            actionHref={href(`/${boardId}`)}
            actionLabel={t('detail.backToListAction', { board: title })}
          />
        </BoardPageShell>
      </PullToRefresh>
    )
  }

  const boardMatch = isStatusCommunityBoard(boardId)
    ? isStatusCommunityBoard(post?.categoryId ?? '')
    : post?.categoryId === boardId
  const cityMatch =
    !post ||
    isSharedCommunityBoard(post.categoryId) ||
    communityPostMatchesCity(post, city)

  if (
    error ||
    !post ||
    post.status === 'closed' ||
    !boardMatch ||
    !cityMatch
  ) {
    return (
      <PullToRefresh onRefresh={refreshPost}>
        <BoardPageShell width={shellWidth} className='py-12'>
          <EmptyState
            title={t('detail.notFoundTitle')}
            description={error ?? t('detail.notFoundDescription')}
            actionHref={href(`/${boardId}`)}
            actionLabel={t('detail.backToListAction', { board: title })}
          />
        </BoardPageShell>
      </PullToRefresh>
    )
  }

  const isAuthor = user?.uid === post.authorUid && !post.id.startsWith('mock-')
  const anonymousBoard = isAnonymousBoard(boardId)
  // 질문·자유: the writer may show their nickname (comments there stay anonymous)
  const anonymous = anonymousBoard && post.showNickname !== true
  const isFood = boardId === 'food'
  // 피드 (owner 12-10): a 'feed' post page is the feed post (like the app)
  const isFeed = boardId === 'feed'
  const isCptOpt = boardId === 'status'
  const isJobReview = boardId === 'job-review'
  const isRoommate = boardId === 'roommate'
  const bodyHtml = post.contentHtml || `<p>${post.description}</p>`
  const translationNotice = (
    <TranslationNotice
      i18n={post.i18n}
      // 맛집 · 중고거래 (owner 12-15): a label only on a translated version — nothing while it is still coming
      hidePending={isFood || boardId === 'marketplace'}
      showingOriginal={translated.showingOriginal}
      onToggle={translated.toggle}
    />
  )
  const tone = boardToneForId(boardId)
  const metaBits = [
    // CPT/OPT posts no longer show the employer; older posts keep it stored.
    !isCptOpt && post.location && {
      label: t(communityBoardKey(boardId, 'locationLabel')),
      value: post.location,
    },
    post.detail &&
      meta.hasDetail && {
        label: t(communityBoardKey(boardId, 'detailLabel')),
        value:
          boardId === 'marketplace' ? `$${post.detail}` : post.detail,
      },
  ].filter(Boolean) as { label: string; value: string }[]

  return (
    <PullToRefresh onRefresh={refreshPost}>
      <BoardPageShell width={shellWidth}>
        <div
          className={
            isFood
              ? 'pb-16 pt-0 sm:pb-20 sm:pt-6 lg:pt-8'
              : isCptOpt || isJobReview
                ? 'pb-16 pt-4 sm:pb-20 sm:pt-6 lg:pt-8'
                : 'pb-16 pt-5 sm:pb-20 sm:pt-7'
          }
        >
          {/* 맛집은 히어로 위 뒤로가기가 있어 상단 링크는 생략 */}
          {/* 피드 shared link with the web feed off: there is no list page to go back to */}
          {!isFood && !(isFeed && feedReadOnly) ? (
            <BoardBackLink
              href={
                fromCompany
                  ? href(`/companies/${fromCompany.slug}`)
                  : href(`/${boardId}`)
              }
              label={
                fromCompany
                  ? fromCompany.name
                  : t('detail.backToList', { board: title })
              }
              className={isCptOpt || isJobReview ? 'mb-4 px-1 sm:px-0' : 'mb-4'}
            />
          ) : null}

          {/* 직장 인증 대기 중에 쓴 보류 글: 작성자에게만 보인다 */}
          {post.pendingApproval && isAuthor ? (
            <div className='mb-4 rounded-2xl bg-amber-50 px-4 py-3.5 text-[13px] leading-relaxed text-amber-900 ring-1 ring-amber-200/70'>
              <p className='font-semibold'>{t('held.bannerTitle')}</p>
              <p className='mt-0.5 text-amber-800'>
                {post.heldRejectedAt ? t('held.bannerRejected') : t('held.bannerBody')}
              </p>
            </div>
          ) : null}

          {/* 인증 회원만 후기 본문 (owner 12-15, 후기 데이터 보호) */}
          <ReviewLockNotice post={post} />
          {/* 다른 커뮤니티 후기 (owner 12-15): Premium 전용 — 서버가 본문·작성자를 비워 보낸다 */}
          {(post as { premiumLocked?: boolean }).premiumLocked ? (
            <div className='mb-4 rounded-2xl bg-[var(--surface)] px-4 py-4 text-center ring-1 ring-[var(--border)]'>
              <p className='text-[15px] font-semibold text-[var(--foreground)]'>👑 {t('detail.premiumLocked.title')}</p>
              <p className='mt-1 text-[13px] leading-relaxed text-[var(--muted-foreground)]'>{t('detail.premiumLocked.body')}</p>
              <Link
                href={href('/premium')}
                className='mt-3 inline-flex min-h-[40px] items-center rounded-xl bg-[var(--brand)] px-4 text-[14px] font-semibold text-white'
              >
                {t('detail.premiumLocked.cta')}
              </Link>
            </div>
          ) : null}

          {isFeed ? (
            <FeedPostDetail
              readOnly={feedReadOnly}
              post={post}
              isAuthor={isAuthor}
              onDelete={() => void handleDelete()}
              translationNotice={post.i18n && post.i18n.state !== 'original' ? translationNotice : null}
              contentLang={translated.lang}
            />
          ) : isFood ? (
            <FoodDetailContent
              post={post}
              translationNotice={translationNotice}
              contentLang={translated.lang}
              boardId={boardId}
              boardTitle={title}
              isAuthor={isAuthor}
              onDelete={() => void handleDelete()}
            />
          ) : isCptOpt ? (
            <CptOptDetailContent
              post={post}
              translationNotice={translationNotice}
              contentLang={translated.lang}
              boardId={boardId}
              boardTitle={title}
              isAuthor={isAuthor}
              onDelete={() => void handleDelete()}
            />
          ) : isJobReview ? (
            <JobReviewDetailContent
              post={post}
              translationNotice={translationNotice}
              contentLang={translated.lang}
              boardId={boardId}
              boardTitle={title}
              isAuthor={isAuthor}
              onDelete={() => void handleDelete()}
            />
          ) : isMarketDetail ? (
            <MarketDetailContent
              post={post}
              isAuthor={isAuthor}
              onDelete={() => void handleDelete()}
              translationNotice={post.i18n && post.i18n.state !== 'original' ? translationNotice : null}
              contentLang={translated.lang}
              comments={
                <CommunityCommentsSection
                  postId={post.id}
                  boardId={boardId}
                  anonymousBoard={anonymousBoard}
                  loginNext={hrefForCommunityPost(post, city)}
                />
              }
            />
          ) : isRoommate ? (
            <RoommateDetailContent
              post={post}
              translationNotice={
                post.i18n && post.i18n.state !== 'original' ? translationNotice : null
              }
              contentLang={translated.lang}
              boardTitle={title}
              isAuthor={isAuthor}
              onDelete={() => void handleDelete()}
            />
          ) : (
            <>
              <BoardSurface as='article' className='overflow-hidden'>
                <div className='border-b border-black/[0.04] bg-gradient-to-b from-white to-[#fafbfc] px-5 py-5 sm:px-8 sm:py-7'>
                  <div className='flex flex-wrap items-center gap-2'>
                    <BoardMetaChip tone={tone}>{title}</BoardMetaChip>
                    {anonymous ? (
                      <>
                        <BoardMetaChip>{t('author.anonymous')}</BoardMetaChip>
                        {post.anonBadgeKind ? <AuthorBadges anonKind={post.anonBadgeKind} /> : null}
                      </>
                    ) : (
                      <AuthorBadges schoolId={post.authorSchoolId} workplaceVerified={post.authorWorkplaceVerified} instagramVerified={post.authorInstagramVerified} parent={post.authorParent} anonKind={post.anonBadgeKind} />
                    )}
                    <span className='text-[12px] text-[var(--muted)]'>
                      {format.relativeTime(post.createdAt)}
                    </span>
                    <span className='text-[12px] text-[var(--muted)]'>
                      {t('detail.views', { n: format.count(post.viewCount) })}
                    </span>
                  </div>

                  <h1
                    lang={translated.lang}
                    className='mt-3.5 text-[1.55rem] font-semibold leading-[1.25] tracking-[-0.035em] text-[var(--foreground)] sm:text-[1.9rem]'
                  >
                    {post.title}
                  </h1>
                  {post.i18n && post.i18n.state !== 'original' ? (
                    <div className='mt-1.5'>{translationNotice}</div>
                  ) : null}

                  {metaBits.length > 0 && (
                    <div className='mt-4 grid gap-2 sm:grid-cols-2'>
                      {metaBits.map((item) => (
                        <div
                          key={`${item.label}-${item.value}`}
                          className='rounded-xl bg-white/80 px-3.5 py-2.5 ring-1 ring-black/[0.04]'
                        >
                          <p className='text-[11px] font-medium text-[var(--muted)]'>
                            {item.label}
                          </p>
                          <p className='mt-0.5 text-[14px] font-semibold text-[var(--foreground)]'>
                            {item.value}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div lang={translated.lang} className='px-5 py-6 sm:px-8 sm:py-8'>
                  <CommunityRichBody html={bodyHtml} />
                </div>

                <CommunityPostFooter
                  post={post}
                  boardId={boardId}
                  anonymous={anonymous}
                  isAuthor={isAuthor}
                  loginNext={hrefForCommunityPost(post, city)}
                  onDelete={() => void handleDelete()}
                  inset
                />
              </BoardSurface>
            </>
          )}

          {/* Misaeng job reviews show this inside the author's panel (JobReviewDetailContent) */}
          {isAuthor && (isCptOpt || (isJobReview && !MISAENG_DESIGN)) ? (
            <ReviewVerificationEntry postId={post.id} className='mt-4' />
          ) : null}

          {/* 중고거래 puts comments inside its left column; the feed post renders its own (question answers) */}
          {isMarketDetail || isFeed ? null : (
            <CommunityCommentsSection
              postId={post.id}
              boardId={boardId}
              anonymousBoard={anonymousBoard}
              loginNext={hrefForCommunityPost(post, city)}
            />
          )}
        </div>
      </BoardPageShell>
    </PullToRefresh>
  )
}

function parseFromCompany(
  slug: string | null,
  name: string | null,
  fallbackName: string,
) {
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) return null
  return { slug, name: name?.trim() || fallbackName }
}
