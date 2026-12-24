import { after, NextResponse } from 'next/server'
import { finalizePost, localizePosts } from '@lib/translations/localize.server'
import { autoTranslateAfterSave } from '@lib/translations/autoTranslate.server'

import { apiErrorMessage } from '@lib/i18n/apiError'
import { formatNumber } from '@lib/i18n/format'
import { getRequestContentLocale, getRequestLocale, getRequestT, getT } from '@lib/i18n/server'

import { parseContactSourceInput } from '@lib/community/contactSources'
import { getContactSourceConfig } from '@lib/supabase/contactSources.server'
import { resolveAuthenticatedUser } from '../agent-auth/lib/authHelpers'
import {
  applyReviewBodyAccess,
  isGatedReviewBoard,
  isPremiumLockedReview,
  type ReviewAccessOptions,
} from '@lib/community/reviewAccess'
import { isOtherCommunityReview } from '@lib/community/reviewSpaceLock'
import { getReviewSpaceViewer } from '@lib/community/reviewSpaceLock.server'
import { isVerificationGateOn, requireVerifiedMember, reviewBodiesLockedFor } from '@lib/verification/memberGate.server'
import { resolveReviewCompanyId, withCompanyLogos } from '@lib/supabase/companies.server'
import { getOfferVerifiedPostIds } from '@lib/supabase/reviewVerification.server'
import { reviewQualityError } from '@lib/reviewQuality/score.server'
import { recordReviewForRewards } from '@lib/reviewQuality/rewards.server'
import {
  normalizeCptOptTimeline,
  normalizeCptOptTips,
  normalizeCptOptType,
  getCptOptTypeLabel,
  isCptOptTypeId,
} from '@lib/community/cptOpt'
import {
  getJobReviewTypeLabel,
  isJobReviewOutcomeId,
  jobReviewMissingRequired,
  JOB_REVIEW_TIPS_REQUIRED_CODE,
  isJobReviewTypeId,
  normalizeJobReviewTimeline,
  normalizeJobReviewTips,
  normalizeJobReviewType,
} from '@lib/community/jobReview'
import {
  getRoommateFormConfig,
  getRoommateLookingForLabel,
  isRoommateLookingFor,
  normalizeRoommateBudgetMax,
  normalizeRoommateLookingFor,
  normalizeRoommateMoveInDate,
  normalizeRoommateMoveOutDate,
  ROOMMATE_TITLE_MAX,
} from '@lib/community/roommate'
import {
  isSharedCommunityBoard,
  parseCityId,
  resolveCityId,
  type CityId,
} from '@lib/constants/cities'
import {
  matchesListFilters,
  sortForList,
  pageAfter,
  LIST_PAGE_MAX,
  pageLimit,
  readListFilters,
  toListPost,
  type ListFilters,
} from '@lib/community/listPage'
import {
  matchesFilters as matchesRoommateFilters,
  moveInMonthsFrom,
  readRoommateFilters,
  sortPosts as sortRoommatePosts,
  type Filters as RoommateFilters,
} from '@lib/community/roommateList'
import { getRoommateAreaGroups, roommateLocationInArea, roommateToday } from '@lib/community/roommate'
import { withFeedSaveShareCounts } from '@lib/community/feedCounts.server'
import { FEED_PHOTO_MAX } from '@lib/community/feedWeb'
import {
  isAnonymousBoard,
  isFeedBoard,
  isCommunityBoardId,
  isStatusCommunityBoard,
} from '@lib/constants/nyc'
import { sanitizeAnonymousCommunityPost, withFeedAuthor } from '@lib/community/anonymous'
import {
  COMMUNITY_SPACE_REQUIRED_CODE,
  isPostVisibleInSpace,
  isSpaceScopedBoard,
  profileCommunitySpace,
  type CommunitySpace,
} from '@lib/community/space'
import { getViewerCommunitySpace } from '@lib/community/space.server'
import { getViewerBlockedUids, withoutBlockedAuthors } from '@lib/community/blocks.server'
import {
  isInFeedPopularWindow,
  matchesFeedFilters,
  readFeedFilters,
  sortFeedPopular,
  type FeedFilters,
} from '@lib/community/feedFilters'
import { CONTENT_BLOCKED_CODE, findBlockedContent } from '@lib/community/contentFilter'
import { withoutModeratedPosts } from '@lib/community/moderation'
import { getViewerReportedKeys } from '@lib/community/reports.server'
import { parsePollInput, pollOptionTexts, POLL_INVALID_CODE } from '@lib/community/poll'
import { feedTopicOrEmpty } from '@lib/constants/anonymousTopics'
import { pollViewsFor, tallyPolls, withPollView } from '@lib/supabase/pollVotes.server'
import { ATTACHMENT_INVALID_CODE } from '@lib/community/attachment'
import { attachmentViewsFor, parseAttachmentInput, withAttachmentView } from '@lib/community/attachment.server'
import { isShareToFeedBoard } from '@lib/community/attachment'
import { parseShareToFeedInput, shareCommunityPostToFeed, type ShareToFeedResult } from '@lib/community/shareToFeed.server'
import {
  canWriteOnBoard,
  canWritePosts,
  HELD_POST_LIMIT,
  HELD_POST_LIMIT_CODE,
  isParentAccount,
  isWriteHeldForApproval,
  PARENT_BOARD_NOT_ALLOWED_CODE,
  SCHOOL_VERIFY_REQUIRED_CODE,
} from '@lib/community/schoolGate'
import { anonBadgeKindFor, isHeldPost } from '@lib/community/heldPosts'
import {
  COMMUNITY_BODY_MAX,
  FOOD_INTERIOR_MAX,
  FOOD_PHOTOS_MAX,
  isFoodCategoryId,
  normalizeFoodCategories,
  normalizeFoodGalleryPhotos,
  normalizeFoodLayout,
  normalizeFoodMenuItems,
  normalizePartySize,
  normalizeTipIncluded,
  normalizeTotalSpend,
  normalizeWaitMinutes,
} from '@lib/community/food'
import { htmlToPlainText, sanitizeCommunityHtml } from '@lib/community/html'
import {
  MARKET_PHOTO_MAX,
  normalizeMarketCategory,
  normalizeMarketPayments,
  normalizeMarketPrice,
  normalizeMarketZip,
} from '@lib/community/marketplace'
import { isStatusEmployerCategoryLabel } from '@lib/constants/statusEmployer'
import {
  isCommunityStorageConfigured,
  enrichCommunityListPosts,
  enrichStoredCommunityPostCounts,
  withRecommendedByMe,
  listStoredCommunityPosts,
  listStoredCommunityPostsByAuthor,
  listStoredCommunityPostsRaw,
  withLiveAuthors,
  saveStoredCommunityPost,
} from '@lib/supabase/community.server'
import { getSupabaseProfile } from '@lib/supabase/profile.server'
import { notifyJobReviewCreated } from '@lib/erp/notifyJobReview'
import { notifyNewBoardPost } from '@lib/push/boardAlerts.server'
import {
  cancelFeedQuestion,
  commitFeedQuestion,
  holdFeedQuestion,
  type FeedQuestionHold,
} from '@lib/community/feedQuestionCharge.server'
import { PointsError } from '@lib/points/errors'
import { syncAutoMentor } from '@lib/points/coffeeChatMentors.server'
import { COFFEE_CHAT_MENTOR_CONSENT_VERSION } from '@lib/points/defaults'
import { notifyBoardPostCreated } from '@lib/erp/notifyBoardPost'
import { guardContentRead } from '@lib/protect/readGuard.server'
import { parseRoommateMbti, syncProfileMbtiFromRoommatePost } from '@lib/community/roommateMbti.server'
import { personalInfoResponse, personalInfoScopeForBoard } from '@lib/protect/personalInfoGuard.server'
import { isForcedPagedBoard, protectListItem, rankReviewsByFreshness } from '@lib/protect/reviewList'
import type {
  CommunityPost,
  CptOptTimelineEntry,
  CptOptTypeId,
  FoodCategoryId,
  FoodGalleryPhoto,
  FoodMenuItem,
  JobReviewTimelineEntry,
  JobReviewTypeId,
  RoommateLookingFor,
} from '@/types/nyc'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** postId → boostedUntil (ISO) of running roommate boosts. Before cutover there are none: no query at all. */
async function loadRoommateBoosts(): Promise<Map<string, string> | null> {
  try {
    const { isPointsLedgerActive } = await import('@lib/points/facade.server')
    if (!(await isPointsLedgerActive())) return null
    const { getActiveBoosts } = await import('@lib/points/boost.server')
    return await getActiveBoosts()
  } catch (error) {
    console.error('Roommate boost load error:', error)
    return null
  }
}

export async function GET(request: Request) {
  const t = await getRequestT(request, 'api')
  try {
    const { searchParams } = new URL(request.url)
    const mine = searchParams.get('mine') === '1'
    const board = searchParams.get('board')?.trim() || undefined
    if (board && !isCommunityBoardId(board)) {
      return NextResponse.json({ error: t('community.invalidBoard') }, { status: 400 })
    }

    if (mine) {
      if (!isCommunityStorageConfigured()) {
        return NextResponse.json(
          { error: t('common.supabaseNotConfigured') },
          { status: 503 },
        )
      }
      const user = await resolveAuthenticatedUser()
      if (!user?.uid) {
        return NextResponse.json({ error: t('common.loginRequired') }, { status: 401 })
      }
      // 같은 이메일로 가입 없이 남긴 후기가 있으면 내 글로 연결 (크레딧 적립 포함)
      if (user.email) {
        try {
          const { claimGuestPostsForAccount } = await import(
            '@lib/community/guestLink.server'
          )
          await claimGuestPostsForAccount({ uid: user.uid, email: user.email })
        } catch (claimError) {
          console.error('Guest post auto-claim error:', claimError)
        }
      }
      // 직장 인증이 거절되고 30일 지난 보류 글은 여기서 지운다 (ERP/cron도 /api/internal/workplace/held-cleanup 호출)
      try {
        const { cleanupRejectedHeldPosts } = await import('@lib/community/heldPosts.server')
        await cleanupRejectedHeldPosts({ uid: user.uid })
      } catch (cleanupError) {
        console.error('Held post cleanup error:', cleanupError)
      }
      const locale = await getRequestLocale(request)
      // Community content in the app's own language (zh-Hans / zh-Hant / ja too); UI labels stay in `locale`
      const contentLocale = await getRequestContentLocale(request)
      // 내 글 목록도 지금 프로필 사진으로 (사진을 바꾼 뒤 예전 글에 옛 사진이 남지 않게)
      // 피드 글의 댓글·추천 수는 따로 저장된 댓글·추천에서 센다 (글 JSON 에는 없다). Other boards answer as before.
      const minePosts = await withFeedSaveShareCounts(
        await Promise.all(
          (await listStoredCommunityPostsByAuthor(user.uid)).map((post) =>
            isFeedBoard(post.categoryId) ? enrichStoredCommunityPostCounts(post) : post,
          ),
        ),
      )
      const posts = localizePosts(await withLiveAuthors(minePosts), contentLocale, {
        hidePending: false,
      })
      const [minePolls, mineAttachments] = await Promise.all([
        pollViewsFor(posts, user.uid),
        attachmentViewsFor(posts, locale, user.uid),
      ])
      // 내 글 목록은 전부 내 글이라 잠길 일이 없다 (작성자는 항상 본문을 본다)
      const mineList = posts.map((item) =>
        withAttachmentView(
          withPollView(
            withFeedAuthor(finalizePost(applyReviewBodyAccess(sanitizeAnonymousCommunityPost(item, user.uid), user))),
            minePolls,
          ),
          mineAttachments,
        ),
      )
      return NextResponse.json({ posts: mineList })
    }

    const user = await resolveAuthenticatedUser()
    // 후기 데이터 보호 (owner 12-15, src/lib/protect/readGuard.ts): 회원·IP별 목록 / 검색 횟수 제한 → 429
    const readLimited = guardContentRead(request, { kind: searchParams.get('q')?.trim() ? 'search' : 'list', user })
    if (readLimited) return readLimited
    // 피드 (owner 12-12): every city in one feed like 취업/비자 — `city=all` (new apps' default) leaves the city out, a
    // city id narrows to that city (the feed's city filter). Older apps keep sending their own city.
    const city: CityId | undefined =
      isFeedBoard(board) && searchParams.get('city') === 'all' ? undefined : resolveCityId(searchParams.get('city'))
    const locale = await getRequestLocale(request)
    const contentLocale = await getRequestContentLocale(request)
    // 인증 게이트 (owner 12-11): 앱 요청 + 미인증 → 면접·취업 / 비자 후기 본문을 잠근다 (src/lib/verification/memberGate.server.ts)
    // 다른 커뮤니티 후기 (owner 12-15): Premium 전용 — 웹·앱 모두 (src/lib/community/reviewSpaceLock.ts)
    const reviewBoards = !board || isGatedReviewBoard(board)
    const [verificationLocked, spaceViewer] = await Promise.all([
      reviewBoards ? reviewBodiesLockedFor(request, user) : Promise.resolve(false),
      reviewBoards ? getReviewSpaceViewer(user) : Promise.resolve(null),
    ])
    const reviewAccess: ReviewAccessOptions = { verificationLocked, spaceViewer }
    // 피드 board (12-10): only the viewer's community space (guests / no space picked yet → ko), newest first,
    // no topic filter. 질문·자유 ('anonymous') keeps its topic filter and has no spaces (live apps).
    const space = isSpaceScopedBoard(board) ? await getViewerCommunitySpace(user?.uid) : null
    // 앱이 ?limit= 을 보내면 페이지 단위로 (예전 앱은 지금처럼 전체 목록)
    // 후기 데이터 보호 (12-15): 면접·취업 / 비자 후기와 게시판 없는 요청은 늘 페이지 단위 + 요약만 (전체 목록을 한 번에 주지 않는다)
    const limit = pageLimit(searchParams.get('limit')) ?? (isForcedPagedBoard(board) ? LIST_PAGE_MAX : null)
    if (limit != null) {
      return NextResponse.json(
        await communityListPage({
          board,
          city,
          locale,
          contentLocale,
          user,
          limit,
          cursor: searchParams.get('cursor'),
          filters: space
            ? { ...readListFilters(searchParams), topic: undefined, type: undefined, sort: undefined }
            : readListFilters(searchParams),
          space,
          // 피드 필터 (12-10): topic / topics / type / sort=popular — src/lib/community/feedFilters.ts
          feed: isFeedBoard(board) ? readFeedFilters(searchParams) : null,
          light: searchParams.get('view') === 'list' || isForcedPagedBoard(board),
          roommate: board === 'roommate' ? readRoommateFilters(searchParams) : null,
          reviewAccess,
        }),
      )
    }
    // 차단한 작성자는 캐시된 목록을 꺼낸 뒤 보는 사람마다 거른다 (익명 정리 전에)
    const [stored, blocked, reported] = await Promise.all([
      listStoredCommunityPosts(board, city),
      getViewerBlockedUids(user?.uid),
      getViewerReportedKeys(user?.uid),
    ])
    // 숨김 글은 목록 캐시에서 이미 빠진다. 내가 신고한 글은 보는 사람마다 뺀다 (차단과 같은 방식)
    const inSpace = space
      ? stored.filter((post) => isPostVisibleInSpace(post, { uid: user?.uid, space }))
      : stored
    const unfiltered = withoutModeratedPosts(withoutBlockedAuthors(inSpace, blocked), reported)
    // 중고거래: 페이지 목록과 같은 규칙 (판매완료 빼기, category / category=free 탭)
    const listFilters = readListFilters(searchParams)
    const visible =
      board === 'marketplace' ? unfiltered.filter((post) => matchesListFilters(post, board, listFilters)) : unfiltered
    // 룸메이트 게시판: 포인트로 부스트한 글을 위로 (부스트는 전환 후에만 생긴다, WIRING.md 5)
    const boosts = board === 'roommate' ? await loadRoommateBoosts() : null
    const ordered =
      boosts && boosts.size > 0
        ? [...visible].sort((a, b) => {
            const ua = boosts.get(a.id) ?? ''
            const ub = boosts.get(b.id) ?? ''
            if (ua === ub) return 0
            return ua < ub ? 1 : -1
          })
        : visible
    // 면접·취업 후기: 작성자가 그 글로 합격 인증을 받았는지 (authorUid는 익명 정리 전 원본으로 확인)
    const offerVerified =
      board === 'job-review' ? await getOfferVerifiedPostIds(ordered) : null
    const posts = localizePosts(board === 'job-review' ? await withCompanyLogos(ordered) : ordered, contentLocale)
    const [listPolls, listAttachments] = await Promise.all([
      pollViewsFor(posts, user?.uid),
      attachmentViewsFor(posts, locale, user?.uid),
    ])
    return NextResponse.json({
      posts: posts.map((item) => {
        const finalized = finalizePost(
          applyReviewBodyAccess(sanitizeAnonymousCommunityPost(item, user?.uid), user, reviewAccess),
        )
        const boostedUntil = boosts?.get(item.id)
        const withBoost = boostedUntil ? { ...withFeedAuthor(finalized), boostedUntil } : withFeedAuthor(finalized)
        // 후기 데이터 보호 (12-15): 맛집·중고거래도 목록에는 요약만 (src/lib/protect/reviewList.ts)
        const shaped = withAttachmentView(withPollView(protectListItem(withBoost), listPolls), listAttachments)
        return offerVerified ? { ...shaped, offerVerified: offerVerified.has(item.id) } : shaped
      }),
    })
  } catch (error) {
    console.error('Community list error:', error)
    return NextResponse.json(
      { posts: [], error: 'Failed to load community posts.' },
      { status: 500 },
    )
  }
}

type CreateBody = {
  /** 피드에도 공유 (owner 12-10): 맛집 / 중고거래 / 면접·취업 / 비자 only — also post it on the feed (shareToFeed.server.ts) */
  shareToFeed?: { text?: string } | boolean | null
  price?: number | string | null
  marketCategory?: string
  marketPayments?: unknown
  /** 질문·자유: 닉네임 공개 (기본 익명) */
  showNickname?: boolean
  categoryId?: string
  city?: string | null
  title?: string
  contentHtml?: string
  location?: string
  detail?: string
  authorSchoolId?: string | null
  authorSchoolName?: string | null
  authorNickname?: string | null
  authorPhotoURL?: string | null
  thumbnailUrl?: string | null
  partySize?: number | null
  totalSpend?: number | null
  tipIncluded?: boolean | null
  waitMinutes?: number | null
  foodCategory?: FoodCategoryId | null
  foodCategories?: FoodCategoryId[] | null
  /** 맛집 새 형식: 'photos'만 받는다 (새 글에서만) */
  foodLayout?: unknown
  menuItems?: FoodMenuItem[] | null
  galleryPhotos?: FoodGalleryPhoto[] | null
  placeId?: string | null
  placeName?: string | null
  latitude?: number | null
  longitude?: number | null
  cptOptType?: CptOptTypeId | null
  cptOptTimeline?: CptOptTimelineEntry[] | null
  cptOptTips?: string | null
  jobReviewType?: JobReviewTypeId | null
  jobReviewTimeline?: JobReviewTimelineEntry[] | null
  jobReviewTips?: string | null
  jobReviewIndustry?: string | null
  jobReviewSource?: string | null
  jobReviewSourceOrgId?: string | null
  jobReviewOutcome?: string | null
  jobReviewQuestionsOpen?: boolean | null
  jobReviewCoffeeChatOpen?: boolean | null
  /** 1.0.7: the write screen's mentor line was shown (either switch on = agreed to the mentor consent) */
  jobReviewMentorAgreed?: boolean | null
  companyId?: string | null
  roommateLookingFor?: RoommateLookingFor | null
  roommateBudgetMax?: number | null
  roommateMoveInDate?: string | null
  roommateMoveOutDate?: string | null
  /** 룸메이트 · 서블렛 MBTI (12-23): one of the 16 types or null. Sent = also written to the profile MBTI */
  roommateMbti?: string | null
  /** 피드 투표 (12-10): { options: string[], multi?: boolean, durationDays?: 1 | 3 | 7 } — 질문·자유 feed only */
  poll?: unknown
  /** 질문 (12-10): the feed post is a question whose author can adopt one answer — never together with a poll */
  isQuestion?: boolean
  /** 피드 첨부 (12-10): { kind: 'housing' | 'job' | 'food' | 'company', id } — feed only, never with photos or a poll */
  attachment?: unknown
}

export async function POST(request: Request) {
  const locale = await getRequestLocale(request)
  const t = await getT(locale, 'api')
  if (!isCommunityStorageConfigured()) {
    return NextResponse.json(
      {
        error: t('common.supabaseNotConfiguredDetail'),
      },
      { status: 503 },
    )
  }

  const user = await resolveAuthenticatedUser()
  if (!user?.uid || !user.email) {
    return NextResponse.json({ error: t('common.loginRequired') }, { status: 401 })
  }

  const profile = await getSupabaseProfile(user.uid)
  if (profile?.status === 'suspended') {
    return NextResponse.json(
      { error: t('common.accountSuspended') },
      { status: 403 },
    )
  }
  // 인증 게이트 (owner 12-11): on → 학교 인증 · 직장 승인 · 자녀와 연결된 학부모 · 면허 승인 에이전트만 (보류 글 없음)
  const gateOn = await isVerificationGateOn()
  const verificationGate = await requireVerifiedMember(user, t, { legacyCode: SCHOOL_VERIFY_REQUIRED_CODE, profile })
  if (verificationGate) return verificationGate
  // 게이트 꺼짐: 학교 인증 · 직장 승인 · 직장 인증 대기(보류 글) · 학부모(질문·자유만) — src/lib/community/schoolGate.ts
  if (!gateOn && !canWritePosts(profile)) {
    return NextResponse.json(
      {
        error: t('common.identityVerificationRequired'),
        code: SCHOOL_VERIFY_REQUIRED_CODE,
      },
      { status: 403 },
    )
  }

  const body = (await request.json().catch(() => null)) as CreateBody | null
  const categoryId = String(body?.categoryId || '').trim()
  if (!isCommunityBoardId(categoryId)) {
    return NextResponse.json({ error: t('community.invalidBoard') }, { status: 400 })
  }
  // 질문·자유 feed: the post goes to the author's community space (any space the client sends is ignored)
  const space = isSpaceScopedBoard(categoryId) ? profileCommunitySpace(profile) : null
  if (isSpaceScopedBoard(categoryId) && !space) {
    return NextResponse.json(
      { error: 'Choose a community first', code: COMMUNITY_SPACE_REQUIRED_CODE },
      { status: 409 },
    )
  }
  // 면접·취업 / 비자 후기 (owner 12-15): stamp the author's community at writing time — reviews of another community
  // are Premium (src/lib/community/reviewSpaceLock.ts). Not picked yet → nothing (their community later counts).
  const authorSpace = isGatedReviewBoard(categoryId) ? profileCommunitySpace(profile) : null
  if (isParentAccount(profile) && !canWriteOnBoard(profile, categoryId)) {
    return NextResponse.json(
      { error: t('community.parent.boardNotAllowed'), code: PARENT_BOARD_NOT_ALLOWED_CODE },
      { status: 403 },
    )
  }
  // 직장 인증 대기: 승인 전까지 본인에게만 보이는 보류 글, 동시에 최대 HELD_POST_LIMIT개
  // 보류 글은 게이트가 꺼져 있을 때만 (게이트 on: 승인 전에는 아예 못 쓴다)
  const held = !gateOn && isWriteHeldForApproval(profile)
  if (held) {
    const heldCount = (await listStoredCommunityPostsByAuthor(user.uid)).filter(isHeldPost).length
    if (heldCount >= HELD_POST_LIMIT) {
      return NextResponse.json(
        { error: t('community.held.limit', { max: HELD_POST_LIMIT }), code: HELD_POST_LIMIT_CODE },
        { status: 409 },
      )
    }
  }

  const title = String(body?.title || '').trim()
  const contentHtml = sanitizeCommunityHtml(
    String(body?.contentHtml || '').trim(),
  )
  // 중고거래는 본문 없이 제목·사진·가격만으로 올릴 수 있다 (제목은 필수)
  const emptyBody = !contentHtml || contentHtml === '<p></p>'
  if (!title || (emptyBody && categoryId !== 'marketplace')) {
    return NextResponse.json(
      { error: t('community.write.titleBodyRequired') },
      { status: 400 },
    )
  }
  const plainLength = htmlToPlainText(contentHtml).length
  if (plainLength > COMMUNITY_BODY_MAX) {
    return NextResponse.json(
      {
        error: t('community.write.bodyTooLong', {
          max: formatNumber(locale, COMMUNITY_BODY_MAX),
        }),
      },
      { status: 400 },
    )
  }
  // 욕설·혐오·성희롱 표현 (src/lib/community/contentFilter.ts)
  if (
    findBlockedContent(
      title,
      htmlToPlainText(contentHtml),
      body?.location,
      body?.detail,
      body?.placeName,
      body?.menuItems,
      body?.galleryPhotos,
      body?.cptOptTimeline,
      body?.cptOptTips,
      body?.jobReviewTimeline,
      body?.jobReviewTips,
      isFeedBoard(categoryId) ? pollOptionTexts(body?.poll) : undefined,
    )
  ) {
    return NextResponse.json(
      { error: t('community.contentBlocked'), code: CONTENT_BLOCKED_CODE },
      { status: 400 },
    )
  }

  // 개인정보 (owner 12-15, src/lib/protect/personalInfo.ts): 전화번호 · 이메일 · 주민/SSN · 집 주소 · 면접관 실명 → 지우거나 가린 뒤 다시
  const personalInfo = personalInfoResponse(
    t,
    personalInfoScopeForBoard(categoryId),
    title,
    contentHtml,
    body?.detail,
    body?.menuItems,
    body?.galleryPhotos,
    body?.cptOptTimeline,
    body?.cptOptTips,
    body?.jobReviewTimeline,
    body?.jobReviewTips,
    isFeedBoard(categoryId) ? pollOptionTexts(body?.poll) : undefined,
    isShareToFeedBoard(categoryId) && body?.shareToFeed && typeof body.shareToFeed === 'object' ? body.shareToFeed.text : undefined,
  )
  if (personalInfo) return personalInfo

  const now = Date.now()
  // 피드 투표 (owner 12-10): only on the 피드 board ('feed'); 2–4 unique options ≤ 40 chars, 1 / 3 / 7 days. A poll post
  // has no photos (the composer keeps them apart so cards stay clean). Other boards ignore `poll` (as before).
  const pollInput = isFeedBoard(categoryId) ? parsePollInput(body?.poll, now) : ({ ok: true, poll: null } as const)
  if (!pollInput.ok) {
    return NextResponse.json({ error: pollInput.reason, code: POLL_INVALID_CODE }, { status: 400 })
  }
  const poll = pollInput.poll
  // 질문 + 답변 채택 (owner 12-10): feed only, and a question is never a poll
  const isQuestion = isFeedBoard(categoryId) && body?.isQuestion === true
  if (isQuestion && poll) {
    return NextResponse.json({ error: 'A question cannot have a poll.', code: POLL_INVALID_CODE }, { status: 400 })
  }
  if (poll && Array.isArray(body?.galleryPhotos) && body.galleryPhotos.length > 0) {
    return NextResponse.json({ error: 'A poll post cannot have photos.', code: POLL_INVALID_CODE }, { status: 400 })
  }
  // 피드 첨부 (owner 12-10): one Misaeng item (매물 / 채용 / 맛집 / 회사) that must exist now; no photos or poll with it
  const attachmentInput = isFeedBoard(categoryId)
    ? await parseAttachmentInput(body?.attachment, locale)
    : ({ ok: true, attachment: null } as const)
  if (!attachmentInput.ok) {
    return NextResponse.json({ error: attachmentInput.reason, code: ATTACHMENT_INVALID_CODE }, { status: 400 })
  }
  const attachment = attachmentInput.attachment
  if (attachment && (poll || (Array.isArray(body?.galleryPhotos) && body.galleryPhotos.length > 0))) {
    return NextResponse.json(
      { error: 'An attachment cannot go with photos or a poll.', code: ATTACHMENT_INVALID_CODE },
      { status: 400 },
    )
  }
  const id = `c_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`
  const isFood = categoryId === 'food'
  const isCptOpt = categoryId === 'status' || categoryId === 'cpt-opt'
  const isJobReview = categoryId === 'job-review'
  const isRoommate = categoryId === 'roommate'
  const isMarket = categoryId === 'marketplace'
  // 질문·자유 feed (owner 2026-12-10): posts show the author's nickname, profile photo and badges by default
  // (showAuthor). Old app builds still have the 익명 / 닉네임 switch and always send showNickname: an explicit
  // `false` keeps that post anonymous, so nobody who picked 익명 on an old build is exposed.
  // 질문·자유 ('anonymous', live apps): anonymous unless the writer picked 닉네임 (showNickname: true), as before.
  const showNickname = isFeedBoard(categoryId)
    ? body?.showNickname !== false
    : isAnonymousBoard(categoryId) && body?.showNickname === true
  const isAnonymous = isAnonymousBoard(categoryId) && !showNickname
  const foodLayout = isFood ? normalizeFoodLayout(body?.foodLayout) : undefined
  // 서버 상한: 새 형식 12/6 (예전 앱·웹은 8/4로 스스로 제한)
  const menuItems = isFood ? normalizeFoodMenuItems(body?.menuItems).slice(0, FOOD_PHOTOS_MAX) : []
  const galleryPhotos =
    isFood || isRoommate || isMarket || isFeedBoard(categoryId)
      ? normalizeFoodGalleryPhotos(body?.galleryPhotos).slice(
          0,
          isMarket ? MARKET_PHOTO_MAX : isFood ? FOOD_INTERIOR_MAX : isFeedBoard(categoryId) ? FEED_PHOTO_MAX : undefined,
        )
      : []
  // 중고거래: 위치는 ZIP 코드만 (정확한 주소는 받지 않는다)
  const marketZip = isMarket ? normalizeMarketZip(body?.location) : null
  if (isMarket && !marketZip) {
    return NextResponse.json({ error: t('community.marketplace.zipRequired') }, { status: 400 })
  }
  const partySize = isFood ? normalizePartySize(body?.partySize) : null
  const totalSpend = isFood ? normalizeTotalSpend(body?.totalSpend) : null
  const tipIncluded = isFood ? normalizeTipIncluded(body?.tipIncluded) : null
  const waitMinutes = isFood ? normalizeWaitMinutes(body?.waitMinutes) : null
  const thumbnailUrl =
    typeof body?.thumbnailUrl === 'string' && body.thumbnailUrl.trim()
      ? body.thumbnailUrl.trim()
      : null
  const placeId =
    isFood && typeof body?.placeId === 'string' && body.placeId.trim()
      ? body.placeId.trim()
      : null
  const placeName =
    isFood && typeof body?.placeName === 'string' && body.placeName.trim()
      ? body.placeName.trim()
      : null
  const latitudeRaw = Number(body?.latitude)
  const longitudeRaw = Number(body?.longitude)
  const latitude =
    isFood && Number.isFinite(latitudeRaw) && Math.abs(latitudeRaw) <= 90
      ? latitudeRaw
      : null
  const longitude =
    isFood && Number.isFinite(longitudeRaw) && Math.abs(longitudeRaw) <= 180
      ? longitudeRaw
      : null

  const cptOptType = isCptOpt
    ? isCptOptTypeId(body?.cptOptType)
      ? body!.cptOptType!
      : normalizeCptOptType(body?.cptOptType, body?.detail)
    : null
  const cptOptTimeline = isCptOpt
    ? normalizeCptOptTimeline(body?.cptOptTimeline)
    : []
  const cptOptTips = isCptOpt ? normalizeCptOptTips(body?.cptOptTips) : null

  const jobReviewType = isJobReview
    ? isJobReviewTypeId(body?.jobReviewType)
      ? body!.jobReviewType!
      : normalizeJobReviewType(body?.jobReviewType, body?.detail)
    : null
  const jobReviewTimeline = isJobReview
    ? normalizeJobReviewTimeline(body?.jobReviewTimeline)
    : []
  const jobReviewTips = isJobReview
    ? normalizeJobReviewTips(body?.jobReviewTips)
    : null
  const jobReviewIndustry = isJobReview
    ? String(body?.jobReviewIndustry || '').trim() || null
    : null
  // 연락 경로 (비공개): 면접/취업은 필수. 비자는 이 키를 보내는 클라이언트(웹·새 앱)에만 필수 —
  // 앱 1.0.2의 비자 글쓰기에는 이 질문이 없다
  const asksContactSource = isJobReview || (isCptOpt && Boolean(body && 'jobReviewSource' in body))
  const jobReviewSource = asksContactSource
    ? parseContactSourceInput(
        await getContactSourceConfig(),
        body?.jobReviewSource,
        body?.jobReviewSourceOrgId,
      )
    : null
  const jobReviewOutcome =
    isJobReview && isJobReviewOutcomeId(body?.jobReviewOutcome)
      ? body!.jobReviewOutcome
      : null

  const roommateLookingFor = isRoommate
    ? isRoommateLookingFor(body?.roommateLookingFor)
      ? body!.roommateLookingFor!
      : normalizeRoommateLookingFor(body?.roommateLookingFor, body?.detail)
    : null
  const roommateBudgetMax = isRoommate
    ? normalizeRoommateBudgetMax(body?.roommateBudgetMax ?? body?.detail)
    : null
  const roommateMoveInDate = isRoommate
    ? normalizeRoommateMoveInDate(body?.roommateMoveInDate)
    : null
  const roommateMoveOutDate = isRoommate
    ? normalizeRoommateMoveOutDate(
        body?.roommateMoveOutDate,
        roommateMoveInDate,
      )
    : null
  // MBTI (owner 12-23): clients before it don't send the key → the post has none and the profile is left alone
  const sentRoommateMbti = isRoommate && body != null && 'roommateMbti' in body
  const roommateMbti = sentRoommateMbti ? parseRoommateMbti(body?.roommateMbti) : null

  if (isRoommate) {
    const mine = await listStoredCommunityPostsByAuthor(user.uid)
    const existing = mine.find(
      (item) => item.categoryId === 'roommate' && item.status === 'open',
    )
    if (existing) {
      return NextResponse.json(
        {
          error: t('community.write.roommateOnePerAccount'),
          existingPostId: existing.id,
        },
        { status: 409 },
      )
    }
    if (!roommateLookingFor) {
      return NextResponse.json(
        { error: t('community.write.roommateTypeRequired') },
        { status: 400 },
      )
    }
    if (title.length > ROOMMATE_TITLE_MAX) {
      return NextResponse.json(
        {
          error: t('community.write.roommateTitleTooLong', {
            max: formatNumber(locale, ROOMMATE_TITLE_MAX),
          }),
        },
        { status: 400 },
      )
    }
    const formConfig = getRoommateFormConfig(roommateLookingFor)
    if (formConfig?.locationRequired && !String(body?.location || '').trim()) {
      return NextResponse.json(
        { error: t(`community.roommate.required.${roommateLookingFor}.location`) },
        { status: 400 },
      )
    }
    if (formConfig?.budgetRequired && roommateBudgetMax == null) {
      return NextResponse.json(
        { error: t(`community.roommate.required.${roommateLookingFor}.budget`) },
        { status: 400 },
      )
    }
    if (formConfig?.moveInStartRequired && !roommateMoveInDate) {
      return NextResponse.json(
        { error: t(`community.roommate.required.${roommateLookingFor}.moveInStart`) },
        { status: 400 },
      )
    }
    if (formConfig?.moveInEndRequired && !roommateMoveOutDate) {
      return NextResponse.json(
        { error: t(`community.roommate.required.${roommateLookingFor}.moveInEnd`) },
        { status: 400 },
      )
    }
    if (
      body?.roommateMoveOutDate &&
      roommateMoveInDate &&
      !roommateMoveOutDate
    ) {
      return NextResponse.json(
        { error: t('community.write.endDateAfterStart') },
        { status: 400 },
      )
    }
  }

  if (isFood) {
    if (partySize == null) {
      return NextResponse.json(
        { error: t('community.write.partySizeRequired') },
        { status: 400 },
      )
    }
    if (totalSpend == null) {
      return NextResponse.json(
        { error: t('community.write.totalSpendRequired') },
        { status: 400 },
      )
    }
    if (tipIncluded == null) {
      return NextResponse.json(
        { error: t('community.write.tipIncludedRequired') },
        { status: 400 },
      )
    }
    if (waitMinutes == null) {
      return NextResponse.json(
        { error: t('community.write.waitMinutesRequired') },
        { status: 400 },
      )
    }
    if (!isFoodCategoryId(body?.foodCategory)) {
      return NextResponse.json(
        { error: t('community.write.foodCategoryRequired') },
        { status: 400 },
      )
    }
    if (latitude == null || longitude == null || !placeName) {
      return NextResponse.json(
        { error: t('community.write.placeRequired') },
        { status: 400 },
      )
    }
  }

  if (isCptOpt) {
    if (!cptOptType) {
      return NextResponse.json(
        { error: t('community.write.cptOptTypeRequired') },
        { status: 400 },
      )
    }
    if (cptOptTimeline.length === 0) {
      return NextResponse.json(
        { error: t('community.write.cptOptTimelineRequired') },
        { status: 400 },
      )
    }
    // Every step needs its date (a dateless step showed as "–" in the app, owner 12-04)
    if (cptOptTimeline.some((entry) => !entry.date)) {
      return NextResponse.json({ error: t('community.write.timelineDateRequired') }, { status: 400 })
    }
  }

  if (isJobReview) {
    if (!jobReviewType) {
      return NextResponse.json(
        { error: t('community.write.jobReviewTypeRequired') },
        { status: 400 },
      )
    }
    if (jobReviewTimeline.length === 0) {
      return NextResponse.json(
        { error: t('community.write.jobReviewTimelineRequired') },
        { status: 400 },
      )
    }
    // Every step needs its date (a dateless step showed as "–" in the app, owner 12-04)
    if (jobReviewTimeline.some((entry) => !entry.date)) {
      return NextResponse.json({ error: t('community.write.timelineDateRequired') }, { status: 400 })
    }
    const missingRequired = jobReviewMissingRequired(jobReviewTimeline, jobReviewTips)
    if (missingRequired) {
      return NextResponse.json(
        {
          error: t(
            missingRequired === JOB_REVIEW_TIPS_REQUIRED_CODE
              ? 'community.write.jobReviewTipsRequired'
              : 'community.write.jobReviewStageReviewRequired',
          ),
          code: missingRequired,
        },
        { status: 400 },
      )
    }
    if (!jobReviewOutcome) {
      return NextResponse.json({ error: t('community.write.jobReviewOutcomeRequired') }, { status: 400 })
    }
    // The company (stored as location): without it the review has no name in the lists (owner 12-04)
    if (!String(body?.location || '').trim()) {
      return NextResponse.json({ error: t('community.write.jobReviewCompanyRequired') }, { status: 400 })
    }
    // 회사 카테고리: required from clients that send it (web, app); very old app builds don't have the field
    if (body && 'jobReviewIndustry' in body && !isStatusEmployerCategoryLabel(jobReviewIndustry || '')) {
      return NextResponse.json({ error: t('community.write.jobReviewCompanyCategoryRequired') }, { status: 400 })
    }
  }

  if (asksContactSource && !jobReviewSource) {
    return NextResponse.json(
      { error: t('community.write.jobReviewSourceRequired') },
      { status: 400 },
    )
  }

  // 후기 최소 기준 (owner 12-15, src/lib/reviewQuality/rules.ts): new interview / visa reviews only, after the
  // personal-info guard; answers in the app language (7)
  if (isJobReview || isCptOpt) {
    const quality = reviewQualityError(
      { categoryId, jobReviewTimeline, jobReviewTips, cptOptTimeline, cptOptTips },
      await getRequestContentLocale(request),
    )
    if (quality) return NextResponse.json(quality, { status: 400 })
  }

  const authorNickname = isAnonymous
    ? null
    : profile?.nickname?.trim() ||
      (typeof body?.authorNickname === 'string'
        ? body.authorNickname.trim()
        : '') ||
      null
  const authorPhotoURL = isAnonymous
    ? null
    : (typeof profile?.photoURL === 'string' && profile.photoURL.trim()) ||
      (typeof body?.authorPhotoURL === 'string' && body.authorPhotoURL.trim()) ||
      null
  const authorSchoolId = isAnonymous
    ? null
    : (typeof profile?.verifiedSchoolId === 'string' &&
        profile.verifiedSchoolId.trim()) ||
      null
  const authorSchoolName = isAnonymous
    ? null
    : (typeof profile?.verifiedSchoolName === 'string' &&
        profile.verifiedSchoolName.trim()) ||
      null

  const city = isStatusCommunityBoard(categoryId)
    ? parseCityId(body?.city)
    : isSharedCommunityBoard(categoryId)
      ? null
      : parseCityId(body?.city)
  if (
    (!isSharedCommunityBoard(categoryId) ||
      isStatusCommunityBoard(categoryId)) &&
    !city
  ) {
    return NextResponse.json(
      { error: t('community.write.cityRequired') },
      { status: 400 },
    )
  }

  const companyResult = isJobReview
    ? await resolveReviewCompanyId(body?.companyId)
    : ({ ok: true, companyId: null } as const)
  if (!companyResult.ok) {
    return NextResponse.json({ error: t(companyResult.errorKey) }, { status: 400 })
  }

  // 익명 글: 닉네임·학교 없이 배지 종류만 (학생 / 직장인 인증 / 학부모). 1.0.7부터 새 글에만 남긴다
  const anonBadgeKind = isAnonymous ? anonBadgeKindFor(profile) : null

  const post: CommunityPost = {
    id,
    ...(isAnonymousBoard(categoryId) ? { showNickname } : {}),
    ...(isFeedBoard(categoryId) && showNickname ? { showAuthor: true } : {}),
    ...(space ? { space } : {}),
    ...(authorSpace ? { authorSpace } : {}),
    ...(poll ? { poll } : {}),
    ...(attachment ? { attachment } : {}),
    ...(isQuestion ? { isQuestion: true, adoptedCommentId: null, adoptedAt: null } : {}),
    ...(anonBadgeKind ? { anonBadgeKind } : {}),
    ...(held ? { pendingApproval: true } : {}),
    // 작성 화면 언어 = 원문 언어 (번역이 다르면 ERP 번역 단계에서 바로잡는다). 앱의 zh-Hans / zh-Hant / ja 그대로
    sourceLocale: await getRequestContentLocale(request),
    categoryId,
    city,
    title,
    contentHtml,
    description: htmlToPlainText(contentHtml).slice(0, 240),
    // 피드: the topic tag (stored in location) must be one of the topics (금융·투자, legacy 학교생활 …) or none — it is
    // shown as is, so free text would be an unfiltered label on every card
    location: isFeedBoard(categoryId)
      ? feedTopicOrEmpty(body?.location)
      : marketZip ?? (String(body?.location || '').trim() || (placeName ?? '')),
    detail: isCptOpt
      ? getCptOptTypeLabel(cptOptType)
      : isJobReview
        ? getJobReviewTypeLabel(jobReviewType)
        : isRoommate
          ? getRoommateLookingForLabel(roommateLookingFor)
          : String(body?.detail || '').trim(),
    authorUid: user.uid,
    authorEmail: user.email,
    authorNickname,
    authorPhotoURL,
    authorSchoolId,
    authorSchoolName,
    createdAt: now,
    updatedAt: now,
    status: 'open',
    viewCount: 0,
    recommendCount: 0,
    commentCount: 0,
    beenThereCount: 0,
    thumbnailUrl: isFood || isRoommate || isMarket || (isFeedBoard(categoryId) && !poll && !attachment) ? thumbnailUrl : null,
    partySize: isFood ? partySize : null,
    totalSpend: isFood ? totalSpend : null,
    tipIncluded: isFood ? tipIncluded : null,
    waitMinutes: isFood ? waitMinutes : null,
    foodCategory: isFood ? body!.foodCategory! : null,
    foodCategories: isFood ? normalizeFoodCategories(body?.foodCategories, body?.foodCategory) : [],
    ...(foodLayout ? { foodLayout } : {}),
    menuItems,
    galleryPhotos,
    placeId: isFood ? placeId : null,
    placeName: isFood ? placeName : null,
    latitude: isFood ? latitude : null,
    longitude: isFood ? longitude : null,
    cptOptType: isCptOpt ? cptOptType : null,
    cptOptTimeline: isCptOpt ? cptOptTimeline : [],
    cptOptTips: isCptOpt ? cptOptTips || null : null,
    jobReviewType: isJobReview ? jobReviewType : null,
    jobReviewTimeline: isJobReview ? jobReviewTimeline : [],
    jobReviewTips: isJobReview ? jobReviewTips || null : null,
    jobReviewIndustry: isJobReview ? jobReviewIndustry : null,
    jobReviewOutcome,
    // 후배 질문·커피챗 받기: 기본은 받기 (앱 1.0.7 글쓰기 마지막 단계에서 끌 수 있음)
    jobReviewQuestionsOpen: isJobReview ? body?.jobReviewQuestionsOpen !== false : null,
    jobReviewCoffeeChatOpen: isJobReview ? body?.jobReviewCoffeeChatOpen !== false : null,
    jobReviewMentorConsent:
      isJobReview &&
      body?.jobReviewMentorAgreed === true &&
      (body.jobReviewQuestionsOpen !== false || body.jobReviewCoffeeChatOpen !== false)
        ? COFFEE_CHAT_MENTOR_CONSENT_VERSION
        : null,
    companyId: isJobReview ? (companyResult.companyId ?? null) : null,
    roommateLookingFor: isRoommate ? roommateLookingFor : null,
    roommateBudgetMax: isRoommate ? roommateBudgetMax : null,
    roommateMoveInDate: isRoommate ? roommateMoveInDate : null,
    roommateMoveOutDate: isRoommate ? roommateMoveOutDate : null,
    ...(isRoommate && roommateMbti ? { roommateMbti } : {}),
    ...(isMarket
      ? {
          price: normalizeMarketPrice(body?.price),
          marketCategory: normalizeMarketCategory(body?.marketCategory),
          marketPayments: normalizeMarketPayments(body?.marketPayments),
          marketStatus: 'selling' as const,
        }
      : {}),
    guestAuthor: null,
  }

  // 피드 질문 = 5P after the monthly free ones (owner 12-11): held now, captured once the post is saved
  let questionHold: FeedQuestionHold = null
  if (isQuestion && !held) {
    try {
      questionHold = await holdFeedQuestion(user.uid, id)
    } catch (error) {
      if (error instanceof PointsError) {
        return NextResponse.json(
          { error: apiErrorMessage(t, error, 'points.insufficient'), code: 'QUESTION_POINTS_NEEDED', ...(error.params ?? {}) },
          { status: 409 },
        )
      }
      // Points down: the question still goes up, free
      console.error('Feed question hold error:', error)
    }
  }

  try {
    const saved = await saveStoredCommunityPost(
      post,
      jobReviewSource
        ? {
            jobReviewSource: jobReviewSource.source,
            jobReviewSourceOrgId: jobReviewSource.orgId,
          }
        : undefined,
    )
    // 룸메이트 MBTI → profile MBTI (the composer's pick is the member's MBTI too); awaited so a refresh sees it
    if (sentRoommateMbti) await syncProfileMbtiFromRoommatePost(user.uid, roommateMbti)
    // 보류 글: 포인트·ERP 알림은 직장 인증이 승인되어 공개될 때 (src/lib/community/heldPosts.server.ts)
    // 투표: the author sees the (empty) results right away
    const [createdPolls, createdAttachments] = await Promise.all([
      pollViewsFor([saved], user.uid),
      attachmentViewsFor([saved], locale, user.uid),
    ])
    // 피드에도 공유: asked on a share board → the feed post (never for held posts; no points for it)
    const shareInput = isShareToFeedBoard(categoryId) ? parseShareToFeedInput(body?.shareToFeed) : undefined
    if (held) {
      return NextResponse.json({
        post: withAttachmentView(
          withPollView(withFeedAuthor(sanitizeAnonymousCommunityPost(saved, user.uid)), createdPolls),
          createdAttachments,
        ),
        pendingApproval: true,
        ...(shareInput ? { shared: false, shareSkippedReason: 'held' } : {}),
      })
    }
    if (questionHold) {
      const hold = questionHold
      questionHold = null
      after(() => commitFeedQuestion(hold).catch((e) => console.error('Feed question charge error:', e)))
    }
    try {
      // 포인트: 전환(cutover) 전에는 기존 크레딧 적립, 후에는 검수 대기 claim (src/lib/points/WIRING.md)
      const { onPostCreated } = await import('@lib/points/facade.server')
      await onPostCreated({ uid: user.uid, post: saved })
    } catch (creditError) {
      console.error('Community credit award (post) error:', creditError)
    }
    if (isJobReview && jobReviewSource) after(() => notifyJobReviewCreated(saved, jobReviewSource))
    // 후기 보상 (owner 12-15): the AI score (pre-post check or now) and the Premium reward decision
    if (isJobReview || isCptOpt) {
      const checkId = (body as Record<string, unknown> | null)?.reviewQualityCheckId
      const contentLocale = await getRequestContentLocale(request)
      after(() => recordReviewForRewards(saved, { checkId, locale: contentLocale }))
    }
    if (isJobReview && saved.jobReviewMentorConsent && saved.authorUid) {
      const authorUid = saved.authorUid
      after(() => syncAutoMentor(authorUid))
    }
    after(() => notifyBoardPostCreated(saved))
    // 맛집 · 중고거래: every app language, filled in a few seconds after the post is up (owner 12-15)
    after(() => autoTranslateAfterSave(saved))
    // 새 글 알림: only users who turned this board on (default off, owner 11-23)
    after(() => notifyNewBoardPost(saved))
    const share: ShareToFeedResult | null = shareInput
      ? await shareCommunityPostToFeed({ original: saved, profile, text: shareInput.text, locale })
      : null
    return NextResponse.json({
      post: withAttachmentView(
          withPollView(withFeedAuthor(sanitizeAnonymousCommunityPost(saved, user.uid)), createdPolls),
          createdAttachments,
        ),
      ...(share
        ? share.shared
          ? { shared: true, feedPostId: share.feedPostId }
          : { shared: false, shareSkippedReason: share.shareSkippedReason }
        : {}),
    })
  } catch (error) {
    await cancelFeedQuestion(questionHold)
    console.error('Community create error:', error)
    return NextResponse.json(
      {
        error: apiErrorMessage(t, error, 'community.saveFailed'),
      },
      { status: 500 },
    )
  }
}

/**
 * 한 페이지 (?limit=&cursor=&view=list + 게시판 필터). 필터·차단·정렬은 전체 글로, 작성자 보강·합격 인증·번역은
 * 보낼 글만. total = 필터 뒤 전체 개수. 비자 게시판은 학교별 글 수(facets.schools)도 준다 (학교 칩).
 */
async function communityListPage(input: {
  board: string | undefined
  city: CityId | undefined
  locale: Awaited<ReturnType<typeof getRequestLocale>>
  /** Community content language (the app's zh-Hans / zh-Hant / ja too) */
  contentLocale: Awaited<ReturnType<typeof getRequestContentLocale>>
  user: Awaited<ReturnType<typeof resolveAuthenticatedUser>>
  limit: number
  cursor: string | null
  filters: ListFilters
  light: boolean
  /** Web 룸메이트 list (owner 11-23): its own filters and sort (src/lib/community/roommateList.ts) */
  roommate?: RoommateFilters | null
  /** 질문·자유 feed: the viewer's community space (null on other boards) */
  space?: CommunitySpace | null
  /** board=feed: topic / type / popular filters (null on other boards) */
  feed?: FeedFilters | null
  /** verification gate: lock review bodies for this viewer */
  reviewAccess?: ReviewAccessOptions
}) {
  const { board, city, locale, contentLocale, user, limit, cursor, filters, light, roommate, space, feed, reviewAccess } = input
  const status = board != null && isStatusCommunityBoard(board)
  const [raw, blocked, reported] = await Promise.all([
    listStoredCommunityPostsRaw(board, city),
    getViewerBlockedUids(user?.uid),
    getViewerReportedKeys(user?.uid),
  ])
  // 학교 필터·학교별 개수는 작성자 프로필(authorSchoolId)이 있어야 해서 비자 게시판만 먼저 보강한다
  const stored = status
    ? await enrichCommunityListPosts(raw, board)
    : // 추천순은 자르기 전에 모든 글의 추천 수가 있어야 한다 (60초 캐시)
      filters.sort === 'recommend'
      ? await Promise.all(raw.map(enrichStoredCommunityPostCounts))
      : raw
  const inSpace = space ? stored.filter((post) => isPostVisibleInSpace(post, { uid: user?.uid, space })) : stored
  const visible = withoutModeratedPosts(withoutBlockedAuthors(inSpace, blocked), reported)
  const boosts = board === 'roommate' ? await loadRoommateBoosts() : null
  const ordered =
    boosts && boosts.size > 0
      ? [...visible].sort((a, b) => {
          const ua = boosts.get(a.id) ?? ''
          const ub = boosts.get(b.id) ?? ''
          if (ua === ub) return 0
          return ua < ub ? 1 : -1
        })
      : visible
  let roommateAreas: Record<string, number> | undefined
  let filtered: CommunityPost[]
  if (roommate) {
    const today = roommateToday()
    const ctx = { city: city ?? 'nyc', today, months: moveInMonthsFrom(today) }
    const withBoost = visible.map((post) => (boosts?.get(post.id) ? { ...post, boostedUntil: boosts.get(post.id) } : post))
    filtered = sortRoommatePosts(withBoost.filter((post) => matchesRoommateFilters(post, roommate, ctx)), roommate.sort, today)
    // 동네 칩 숫자: 필터와 상관없이 이 도시 전체 글 기준 (화면이 예전에 하던 것과 같다)
    roommateAreas = Object.fromEntries(
      getRoommateAreaGroups(ctx.city).map((group) => [
        group.id,
        visible.filter((post) => roommateLocationInArea(post.location, ctx.city, group.id)).length,
      ]),
    )
  } else {
    filtered = sortForList(
      ordered.filter((post) =>
        matchesListFilters(
          post,
          board,
          filters,
          // body search only where the body shows (Premium reads other communities' reviews); school never across
          isPremiumLockedReview(post, reviewAccess ?? {}),
          isOtherCommunityReview(post, reviewAccess?.spaceViewer),
        ),
      ),
      board,
      filters.sort,
    )
    // 오래된 후기 (owner 12-15): 2년 지난 후기는 기본·인기순에서 뒤로 (최신순·오래된순은 날짜 그대로)
    filtered = rankReviewsByFreshness(filtered, board, filters.sort)
    if (feed) {
      filtered = filtered.filter((post) => matchesFeedFilters(post, feed))
      if (feed.sort === 'popular') {
        // 인기순: 자르기 전에 최근 7일 글의 댓글·추천 수(60초 캐시)와 투표 수가 필요하다. 더 오래된 글은 점수 없이
        // 최신순이라 세지 않는다 (글마다 Storage 2번 — 피드가 커져도 7일치만 읽는다)
        const recent = (post: CommunityPost) => isInFeedPopularWindow(post)
        const [counted, tallies] = await Promise.all([
          Promise.all(
            filtered.map((post) => (recent(post) ? enrichStoredCommunityPostCounts(post).catch(() => post) : post)),
          ),
          tallyPolls(filtered.filter((post) => post.poll && recent(post)).map((post) => post.id)),
        ])
        const voters = new Map([...tallies].map(([id, tally]) => [id, tally.voters]))
        filtered = sortFeedPopular(counted, voters)
      }
    }
  }
  // Posts still waiting for a translation into this locale are dropped by localizePosts below — drop them before
  // paging too, so total and the page sizes match what is actually shown
  const shownIds = new Set(localizePosts(filtered, contentLocale).map((post) => post.id))
  const matching = filtered.filter((post) => shownIds.has(post.id))
  const { page, nextCursor } = pageAfter(matching, cursor, limit)
  const listed = status ? page : await enrichCommunityListPosts(page, board, { counts: isFeedBoard(board) })
  // 피드: 공유 · 저장 수 (한 페이지를 RPC 한 번에, 60초 캐시)
  const enriched = isFeedBoard(board) ? await withRecommendedByMe(await withFeedSaveShareCounts(listed), user?.uid) : listed
  const [offerVerified, pagePolls, pageAttachments] = await Promise.all([
    board === 'job-review' ? getOfferVerifiedPostIds(enriched) : null,
    pollViewsFor(enriched, user?.uid),
    attachmentViewsFor(enriched, locale, user?.uid),
  ])
  const posts = localizePosts(board === 'job-review' ? await withCompanyLogos(enriched) : enriched, contentLocale).map((item) => {
    const finalized = finalizePost(applyReviewBodyAccess(sanitizeAnonymousCommunityPost(item, user?.uid), user, reviewAccess))
    const shaped = withAttachmentView(
      withPollView(withFeedAuthor(protectListItem(light ? toListPost(finalized) : finalized)), pagePolls),
      pageAttachments,
    )
    const boostedUntil = boosts?.get(item.id)
    const withBoost = boostedUntil ? { ...shaped, boostedUntil } : shaped
    return offerVerified ? { ...withBoost, offerVerified: offerVerified.has(item.id) } : withBoost
  })
  const facets = status
    ? {
        // 다른 커뮤니티 후기는 학교별 개수·학교 필터에서 뺀다 (Premium 에게도 작성자 학교를 숨긴다, owner 12-15)
        schools: ordered.reduce<Record<string, number>>((counts, post) => {
          if (post.authorSchoolId && !isOtherCommunityReview(post, reviewAccess?.spaceViewer))
            counts[post.authorSchoolId] = (counts[post.authorSchoolId] || 0) + 1
          return counts
        }, {}),
      }
    : undefined
  return {
    posts,
    nextCursor,
    total: matching.length,
    ...(facets ? { facets } : {}),
    ...(roommateAreas ? { roommateAreas } : {}),
  }
}
