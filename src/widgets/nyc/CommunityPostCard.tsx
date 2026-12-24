'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'

import { AuthorBadges } from '@components'
import { useCity } from '@hooks/useCity'
import {
  hrefForCommunityPost,
} from '@lib/constants/cities'
import {
  formatFoodPartySpend,
  formatFoodWait,
  foodCategoriesOf,
  getFoodCuisineLabel,
  normalizeFoodCuisine,
  resolveCommunityThumbnail,
} from '@lib/community/food'
import { formatReviewPeriod } from '@lib/community/reviewPeriod'
import {
  getJobReviewTypeStyle,
} from '@lib/community/jobReview'
import {
  NYC_COMMUNITY_BOARD_META,
  isAnonymousBoard,
  type NycCommunityBoardId,
} from '@lib/constants/nyc'
import { useFormat, useT } from '@lib/i18n/client'
import { cn } from '@lib'
import type { CommunityPost } from '@/types/nyc'
import { BoardSurface } from '@widgets/nyc/BoardPageShell'
import { CptOptTypeChip } from '@widgets/nyc/CptOptTypeBadge'
import { JobReviewTypeBadge } from '@widgets/nyc/JobReviewTypeBadge'
import { FoodCategoryBadge } from '@widgets/nyc/FoodCategoryBadge'
import { FoodCardCommentStat } from '@widgets/nyc/FoodCardCommentStat'
import { FoodCardRecommendStat } from '@widgets/nyc/FoodCardRecommendStat'
import { ListingAuthorMeta } from '@widgets/nyc/ListingAuthorMeta'
import { PostLikeButton } from '@widgets/nyc/PostLikeButton'
import {
  formatRoommateBudget,
  formatRoommateMoveInRange,
  getRoommateLookingForLabel,
  getRoommateLookingForStyle,
} from '@lib/community/roommate'
import { ReviewFreshnessBadge } from '@widgets/nyc/protect/ReviewProtection'

interface CommunityPostCardProps {
  post: CommunityPost
  boardId: NycCommunityBoardId
}

const MINUTE_MS = 60_000
const DAY_MS = 24 * 60 * MINUTE_MS

/**
 * 커뮤니티 목록·상세 공통 표시: 상대 시간(일주일 이내) / 날짜, 조회수 등 숫자 (축약 표기).
 */
export function useCommunityFormat() {
  const fmt = useFormat()
  return {
    relativeTime: (timestamp: number) =>
      Date.now() - timestamp < 7 * DAY_MS
        ? fmt.relative(timestamp)
        : fmt.date(timestamp, { month: 'short', day: 'numeric' }),
    count: (value: number) =>
      fmt.number(Math.max(0, Math.floor(Number(value) || 0)), {
        notation: 'compact',
      }),
  }
}

function usePostHref(post: CommunityPost) {
  const city = useCity()
  return hrefForCommunityPost(post, city)
}

export function CommunityPostCard({ post, boardId }: CommunityPostCardProps) {
  if (boardId === 'food') {
    return <FoodListingCard post={post} boardId={boardId} />
  }
  if (boardId === 'status') {
    return <CptOptListingCardMisaeng post={post} />
  }
  if (boardId === 'job-review') {
    return <JobReviewListingCard post={post} boardId={boardId} />
  }
  return <TextListingCard post={post} boardId={boardId} />
}

/** 맛집: 이미지 상단형 카드 — 모바일 1열 / 데스크탑 그리드 */
function FoodListingCard({
  post,
  boardId,
}: {
  post: CommunityPost
  boardId: NycCommunityBoardId
}) {
  const t = useT('community')
  const tFood = useT('food')
  const format = useCommunityFormat()
  const postHref = usePostHref(post)
  const anonymous = isAnonymousBoard(boardId) && post.showNickname !== true
  const thumbnail = resolveCommunityThumbnail(post)
  const foodCategoryIds = foodCategoriesOf(post)
  const cuisineLabel = getFoodCuisineLabel(
    normalizeFoodCuisine(post.detail),
    tFood,
  )
  const foodSpend = formatFoodPartySpend(
    post.partySize,
    post.totalSpend,
    post.tipIncluded,
    tFood,
  )
  const foodWait = formatFoodWait(post.waitMinutes, tFood)
  const metaChips = [
    cuisineLabel ? (
      <FoodOverlayChip key='cuisine'>{cuisineLabel}</FoodOverlayChip>
    ) : null,
    anonymous ? (
      <FoodOverlayChip key='anon'>{t('author.anonymous')}</FoodOverlayChip>
    ) : null,
    foodSpend ? (
      <FoodOverlayChip key='spend' className='tabular-nums'>
        {foodSpend}
      </FoodOverlayChip>
    ) : null,
    foodWait ? (
      <FoodOverlayChip key='wait'>{foodWait}</FoodOverlayChip>
    ) : null,
  ].filter(Boolean)

  return (
    <BoardSurface
      as='article'
      className='group flex h-full flex-col overflow-hidden transition duration-300 hover:-translate-y-1 hover:shadow-[0_4px_8px_rgba(15,23,42,0.04),0_22px_44px_rgba(15,23,42,0.09)]'
    >
      <Link
        href={postHref}
        className='flex h-full flex-col touch-manipulation'
      >
        <div className='relative aspect-[16/10] overflow-hidden bg-[#e8eaee] md:aspect-[4/3]'>
          {thumbnail ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={thumbnail}
              alt=''
              loading='lazy'
              decoding='async'
              className='h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]'
            />
          ) : (
            <div className='flex h-full items-center justify-center text-[13px] text-[var(--muted)]'>
              {t('card.noPhoto')}
            </div>
          )}
          {foodCategoryIds.length > 0 ? (
            <div className='absolute left-2.5 top-2.5 flex gap-1'>
              {foodCategoryIds.map((id) => (
                <FoodCategoryBadge
                  key={id}
                  categoryId={id}
                  size='sm'
                  variant='solid'
                  className='shadow-[0_2px_8px_rgba(15,23,42,0.12)]'
                />
              ))}
            </div>
          ) : null}
          <div className='absolute right-2.5 top-2.5 z-10'>
            <PostLikeButton
              kind='community'
              id={post.id}
              boardId={boardId}
              variant='overlay'
            />
          </div>
          {metaChips.length > 0 ? (
            <>
              <div
                className='pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/45 to-transparent'
                aria-hidden
              />
              <div className='absolute inset-x-0 bottom-0 flex flex-wrap items-center gap-1 p-2.5'>
                {metaChips}
              </div>
            </>
          ) : null}
        </div>

        <div className='flex flex-1 flex-col px-4 pb-4 pt-3.5 sm:px-5 sm:pb-5 sm:pt-4'>
          <div className='flex items-start justify-between gap-3'>
            <h3 className='min-w-0 flex-1 text-[16px] font-semibold leading-snug tracking-[-0.025em] text-[var(--foreground)] sm:text-[17px]'>
              <span className='line-clamp-2'>{post.title}</span>
            </h3>
            <time className='shrink-0 pt-1 text-[11px] font-medium tabular-nums text-[var(--muted)]'>
              {format.relativeTime(post.createdAt)}
            </time>
          </div>

          {post.location ? (
            <p className='mt-1.5 flex items-center gap-1 text-[13px] font-medium text-[var(--muted-foreground)]'>
              <LocationIcon className='size-3.5 shrink-0 opacity-70' />
              <span className='truncate'>{post.location}</span>
            </p>
          ) : null}

          <p className='mt-2 line-clamp-2 flex-1 text-[13px] leading-relaxed text-[var(--muted)] sm:text-[14px]'>
            {post.description}
          </p>

          <div className='mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-black/[0.04] pt-3 text-[12px] font-medium text-[var(--muted)]'>
            <span className='inline-flex items-center gap-1.5'>
              <EyeIcon className='size-3.5' />
              <span className='tabular-nums'>
                {format.count(post.viewCount)}
              </span>
            </span>
            <FoodCardRecommendStat
              postId={post.id}
              count={post.recommendCount}
            />
            <FoodCardCommentStat postId={post.id} count={post.commentCount} />
            <span className='inline-flex items-center gap-1.5'>
              <PinIcon className='size-3.5' />
              <span>
                {t('card.beenThereCount', {
                  count: post.beenThereCount,
                  n: format.count(post.beenThereCount),
                })}
              </span>
            </span>
          </div>
        </div>
      </Link>
    </BoardSurface>
  )
}

/** 취업 후기: 타임라인 요약 카드 */
function JobReviewListingCard({
  post,
  boardId,
}: {
  post: CommunityPost
  boardId: NycCommunityBoardId
}) {
  return <JobReviewListingCardMisaeng post={post} boardId={boardId} />
}

function JobReviewListingCardMisaeng({
  post,
  boardId,
}: {
  post: CommunityPost
  boardId: NycCommunityBoardId
}) {
  const t = useT('community')
  const postHref = usePostHref(post)
  // Both ends with the year: 2026.1.29 – 2026.2.3 (owner 12-04, same as the app)
  const period = formatReviewPeriod((post.jobReviewTimeline ?? []).map((entry) => entry.date))
  const typeStyle = getJobReviewTypeStyle(post.jobReviewType)
  const company = (post.location || '').trim()
  // The list API marks reviews whose author proved the offer (합격 인증); Job Offer when the result is an offer
  const offerVerified = (post as CommunityPost & { offerVerified?: boolean }).offerVerified === true
  const jobOffer = offerVerified && (!post.jobReviewOutcome || post.jobReviewOutcome === 'offer')

  // Same layout as the app's review card: who it's about, what it says, who wrote it
  return (
    <BoardSurface
      as='article'
      className='group overflow-hidden transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_12px_32px_rgba(15,23,42,0.08)]'
    >
      <Link href={postHref} className='block touch-manipulation p-4 sm:p-5'>
        <div className='flex items-center gap-3'>
          <span
            className='flex size-10 shrink-0 items-center justify-center rounded-xl text-[15px] font-bold'
            style={{ backgroundColor: typeStyle.soft, color: typeStyle.accent }}
            aria-hidden
          >
            {company ? company.slice(0, 1).toUpperCase() : <BriefcaseIcon className='size-4' />}
          </span>
          <div className='min-w-0 flex-1'>
            {/* Reviews written without a company: "회사 미기재", not a blank line or the title */}
            <p
              className={cn(
                'truncate text-[15px] font-semibold tracking-[-0.01em]',
                company ? 'text-[var(--foreground)]' : 'text-[var(--muted)]',
              )}
            >
              {company || t('card.companyUnknown')}
            </p>
            <div className='mt-1 flex min-w-0 items-center gap-1.5 text-[12px] text-[var(--muted)]'>
              <JobReviewTypeBadge type={post.jobReviewType} />
              {period ? <span className='truncate tabular-nums'>{period}</span> : null}
              <ReviewFreshnessBadge post={post} />
            </div>
          </div>
          <PostLikeButton kind='community' id={post.id} boardId={boardId} variant='icon' />
        </div>

        <h3 className='mt-3.5 text-[16px] font-bold leading-snug tracking-[-0.025em] text-[var(--foreground)] sm:text-[17px]'>
          <span className='line-clamp-2'>{post.title}</span>
        </h3>
        {post.description ? (
          <p className='mt-1 line-clamp-1 text-[13px] leading-relaxed text-[var(--muted)] sm:text-[14px]'>{post.description}</p>
        ) : null}

        <div className='mt-4 flex items-center justify-between gap-3 text-[12px] font-medium text-[var(--muted)]'>
          <span className='min-w-0'>
            <ListingAuthorMeta post={post} />
          </span>
          <span className='inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap'>
            {/* Job Offer as a small round mark, then the verification marks (school, workplace), then the stats */}
            {jobOffer ? (
              <span
                className='inline-flex size-[22px] items-center justify-center rounded-full bg-[#059669]/10 text-[#059669]'
                title={t('card.jobOffer')}
                aria-label={t('card.jobOffer')}
              >
                <SealCheckIcon className='size-3.5' />
              </span>
            ) : null}
            <AuthorBadges
              schoolId={post.authorSchoolId}
              schoolName={post.authorSchoolName}
              workplaceVerified={post.authorWorkplaceVerified} workplaceUnverified={post.authorWorkplaceUnverified} schoolUnverified={post.authorSchoolUnverified}
              instagramVerified={post.authorInstagramVerified} parent={post.authorParent} anonKind={post.anonBadgeKind}
              size='md'
              className='flex-nowrap'
            />
            <CardStats post={post} showComments={post.commentCount > 0} />
          </span>
        </div>
      </Link>
    </BoardSurface>
  )
}

/** Misaeng review cards: 추천 · 조회 (· 댓글), numbers that never wrap */
function CardStats({ post, showComments }: { post: CommunityPost; showComments: boolean }) {
  const t = useT('community')
  const format = useCommunityFormat()
  return (
    <span className='inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap'>
      <span className='inline-flex items-center gap-1' title={t('engagement.recommend')}>
        <RecommendIcon className='size-3.5 shrink-0' />
        <span className='tabular-nums'>{format.count(post.recommendCount)}</span>
      </span>
      <span className='inline-flex items-center gap-1' title={t('card.views')}>
        <EyeIcon className='size-3.5 shrink-0' />
        <span className='tabular-nums'>{format.count(post.viewCount)}</span>
      </span>
      {showComments ? (
        <span className='inline-flex items-center gap-1' title={t('card.comments')}>
          <CommentIcon className='size-3.5 shrink-0' />
          <span className='tabular-nums'>{format.count(post.commentCount)}</span>
        </span>
      ) : null}
    </span>
  )
}

/** Misaeng visa card (owner 12-04, same as the app): one slim top line — type chip, 타임라인 N단계, the period on the
 * right — then the title and one line, then author · school · 추천 · 조회 · 댓글 */
function CptOptListingCardMisaeng({ post }: { post: CommunityPost }) {
  const t = useT('community')
  const postHref = usePostHref(post)
  const stepCount = post.cptOptTimeline?.length ?? 0
  const period = formatReviewPeriod((post.cptOptTimeline ?? []).map((entry) => entry.date))
  const summary = (post.cptOptTips?.trim() || post.description || '').replace(/\s+/g, ' ')

  return (
    <BoardSurface
      as='article'
      className='group overflow-hidden transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_12px_32px_rgba(15,23,42,0.08)]'
    >
      <Link href={postHref} className='block touch-manipulation p-4 sm:p-5'>
        <div className='flex min-w-0 items-center gap-2'>
          <CptOptTypeChip type={post.cptOptType} />
          {stepCount > 0 ? (
            <span className='truncate text-[12px] font-semibold text-[var(--muted-foreground)]'>
              {t('card.timelineSteps', { count: stepCount })}
            </span>
          ) : null}
          <span className='flex-1' />
          {period ? (
            <span className='inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11.5px] tabular-nums text-[var(--muted)]'>
              <CalendarIcon className='size-3 shrink-0' />
              {period}
            </span>
          ) : null}
          <ReviewFreshnessBadge post={post} />
        </div>

        <h3 className='mt-3 text-[16px] font-bold leading-snug tracking-[-0.025em] text-[var(--foreground)] sm:text-[17px]'>
          <span className='line-clamp-2'>{post.title}</span>
        </h3>
        {summary ? (
          <p className='mt-1 line-clamp-1 text-[13px] leading-relaxed text-[var(--muted)] sm:text-[14px]'>{summary}</p>
        ) : null}

        <div className='mt-4 flex items-center justify-between gap-3 text-[12px] font-medium text-[var(--muted)]'>
          <span className='min-w-0'>
            <ListingAuthorMeta post={post} />
          </span>
          <span className='inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap'>
            <AuthorBadges
              schoolId={post.authorSchoolId}
              schoolName={post.authorSchoolName}
              workplaceVerified={post.authorWorkplaceVerified} workplaceUnverified={post.authorWorkplaceUnverified} schoolUnverified={post.authorSchoolUnverified}
              instagramVerified={post.authorInstagramVerified}
              parent={post.authorParent}
              anonKind={post.anonBadgeKind}
              size='md'
              className='flex-nowrap'
            />
            <CardStats post={post} showComments />
          </span>
        </div>
      </Link>
    </BoardSurface>
  )
}

/** 중고·기타: 텍스트 중심 카드 */
function TextListingCard({
  post,
  boardId,
}: {
  post: CommunityPost
  boardId: NycCommunityBoardId
}) {
  const t = useT('community')
  const tHousing = useT('housing')
  const format = useCommunityFormat()
  const postHref = usePostHref(post)
  const anonymous = isAnonymousBoard(boardId) && post.showNickname !== true
  const boardMeta = NYC_COMMUNITY_BOARD_META[boardId]
  const isMarket = boardId === 'marketplace'
  const isRoommate = boardId === 'roommate'
  const roommateLabel = isRoommate
    ? getRoommateLookingForLabel(post.roommateLookingFor, tHousing)
    : null
  const roommateStyle = getRoommateLookingForStyle(post.roommateLookingFor)
  const budgetLabel = isRoommate
    ? formatRoommateBudget(post.roommateBudgetMax)
    : isMarket && post.detail?.trim()
      ? `$${post.detail.trim()}`
      : null
  const moveInLabel = isRoommate
    ? formatRoommateMoveInRange(
        post.roommateMoveInDate,
        post.roommateMoveOutDate,
      )
    : null
  const metaLine = [
    post.location,
    !isMarket && !isRoommate && post.detail ? post.detail : null,
    moveInLabel ? t('card.period', { period: moveInLabel }) : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <BoardSurface
      as='article'
      className='group overflow-hidden transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_4px_8px_rgba(15,23,42,0.04),0_20px_40px_rgba(15,23,42,0.08)]'
    >
      <Link
        href={postHref}
        className='block touch-manipulation px-4 py-4 sm:px-5 sm:py-5'
      >
        <div className='flex items-start justify-between gap-3'>
          <div className='flex min-w-0 flex-wrap items-center gap-1.5'>
            {anonymous ? (
              <>
                <span className='rounded-full bg-[#f1f2f4] px-2.5 py-1 text-[11px] font-semibold text-[var(--muted)]'>
                  {t('author.anonymous')}
                </span>
                {post.anonBadgeKind ? <AuthorBadges anonKind={post.anonBadgeKind} /> : null}
              </>
            ) : (
              <AuthorBadges schoolId={post.authorSchoolId} workplaceVerified={post.authorWorkplaceVerified} workplaceUnverified={post.authorWorkplaceUnverified} schoolUnverified={post.authorSchoolUnverified} instagramVerified={post.authorInstagramVerified} parent={post.authorParent} anonKind={post.anonBadgeKind} />
            )}
            {roommateLabel ? (
              <span
                className={cn(
                  'inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1',
                  roommateStyle.badge,
                )}
              >
                {roommateLabel}
              </span>
            ) : null}
            {metaLine ? (
              <span className='truncate text-[12px] font-medium text-[var(--muted)]'>
                {metaLine}
              </span>
            ) : null}
          </div>
          <time className='shrink-0 text-[11px] font-medium tabular-nums text-[var(--muted)]'>
            {format.relativeTime(post.createdAt)}
          </time>
        </div>

        <div className='mt-2.5 flex items-start justify-between gap-3'>
          <h3 className='min-w-0 flex-1 text-[16px] font-semibold leading-snug tracking-[-0.025em] text-[var(--foreground)] sm:text-[17px]'>
            <span className='line-clamp-2'>{post.title}</span>
          </h3>
          {budgetLabel ? (
            <span className='shrink-0 rounded-full bg-[#eef4ff] px-2.5 py-1 text-[14px] font-semibold tabular-nums text-[#3b5bdb]'>
              {budgetLabel}
              {isRoommate ? <span className='text-[11px] font-medium'>{t('card.perMonth')}</span> : null}
            </span>
          ) : null}
        </div>

        <p className='mt-2 line-clamp-2 text-[13px] leading-relaxed text-[var(--muted)] sm:text-[14px]'>
          {post.description}
        </p>

        <div className='mt-3.5 flex items-center justify-between gap-3 border-t border-black/[0.04] pt-3 text-[12px] font-medium text-[var(--muted)]'>
          <span className='inline-flex items-center gap-1.5'>
            <EyeIcon className='size-3.5' />
            <span className='tabular-nums'>
              {format.count(post.viewCount)}
            </span>
          </span>
          {boardMeta.hasDetail && !isMarket && post.detail ? (
            <span className='truncate text-[11px]'>{post.detail}</span>
          ) : null}
        </div>
      </Link>
    </BoardSurface>
  )
}

function FoodOverlayChip({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex h-6 max-w-full shrink-0 items-center gap-1 rounded-full bg-black/40 px-2 text-[10px] font-semibold leading-none text-white backdrop-blur-[6px]',
        className,
      )}
    >
      {children}
    </span>
  )
}

/** 취업 후기 목록 카드에 바로 보여줄 최대 단계 수 (나머지는 "n단계 더 보기") */

function EyeIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth='1.8'
      className={className}
      aria-hidden
    >
      <path
        strokeLinecap='round'
        strokeLinejoin='round'
        d='M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z'
      />
      <circle cx='12' cy='12' r='3' />
    </svg>
  )
}

function RecommendIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth='2'
      strokeLinecap='round'
      strokeLinejoin='round'
      className={className}
      aria-hidden
    >
      <path d='M7 10v12' />
      <path d='M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z' />
    </svg>
  )
}

function CommentIcon({ className }: { className?: string }) {
  return (
    <svg viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.8' strokeLinejoin='round' className={className} aria-hidden>
      <path d='M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4h0A1.5 1.5 0 0 1 4 14.5v-9Z' />
    </svg>
  )
}

function CalendarIcon({ className }: { className?: string }) {
  return (
    <svg viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2' className={className} aria-hidden>
      <rect x='3.5' y='5' width='17' height='15.5' rx='2.5' />
      <path strokeLinecap='round' d='M3.5 10h17M8 3v4M16 3v4' />
    </svg>
  )
}

function BriefcaseIcon({ className }: { className?: string }) {
  return (
    <svg viewBox='0 0 24 24' fill='currentColor' className={className} aria-hidden>
      <path d='M9 4h6a2 2 0 0 1 2 2v1h3a2 2 0 0 1 2 2v3.5H2V9a2 2 0 0 1 2-2h3V6a2 2 0 0 1 2-2Zm0 2v1h6V6H9ZM2 14h8v1.5h4V14h8v4a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-4Z' />
    </svg>
  )
}

function SealCheckIcon({ className }: { className?: string }) {
  return (
    <svg viewBox='0 0 24 24' fill='currentColor' className={className} aria-hidden>
      <path d='M12 2.5 14.6 4l3-.2.9 2.9 2.5 1.7-1 2.8 1 2.8-2.5 1.7-.9 2.9-3-.2L12 21.5 9.4 20l-3 .2-.9-2.9L3 15.6l1-2.8-1-2.8 2.5-1.7.9-2.9 3 .2Zm-1.2 12.6 5.2-5.3-1.2-1.2-4 4-1.9-1.9-1.2 1.2Z' />
    </svg>
  )
}

function PinIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth='1.8'
      className={className}
      aria-hidden
    >
      <path d='M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z' />
      <circle cx='12' cy='10' r='2.5' />
    </svg>
  )
}

function LocationIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth='1.8'
      className={cn(className)}
      aria-hidden
    >
      <path d='M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z' />
      <circle cx='12' cy='10' r='2.5' />
    </svg>
  )
}
