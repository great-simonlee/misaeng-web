import { isStatusEmployerCategoryLabel } from '@lib/constants/statusEmployer'
import { withCompanyLogos } from '@lib/supabase/companies.server'
import { parseRoommateMbti, syncProfileMbtiFromRoommatePost } from '@lib/community/roommateMbti.server'
import { after, NextResponse } from 'next/server'
import { finalizePost, localizePost } from '@lib/translations/localize.server'
import { autoTranslateAfterSave } from '@lib/translations/autoTranslate.server'

import { apiErrorMessage } from '@lib/i18n/apiError'
import { formatNumber } from '@lib/i18n/format'
import { getRequestContentLocale, getRequestLocale, getRequestT, getT } from '@lib/i18n/server'

import { parseContactSourceInput } from '@lib/community/contactSources'
import { getContactSourceConfig } from '@lib/supabase/contactSources.server'
import { resolveAuthenticatedUser } from '../../agent-auth/lib/authHelpers'
import { applyReviewBodyAccess, isGatedReviewBoard } from '@lib/community/reviewAccess'
import { reviewBodiesLockedFor } from '@lib/verification/memberGate.server'
import { getReviewSpaceViewer } from '@lib/community/reviewSpaceLock.server'
import { getOfferVerifiedPostIds } from '@lib/supabase/reviewVerification.server'
import { resolveReviewCompanyId } from '@lib/supabase/companies.server'
import { accountSuspendedResponse } from '@lib/supabase/profile.server'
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
  COMMUNITY_BODY_MAX,
  FOOD_INTERIOR_MAX,
  FOOD_PHOTOS_MAX,
  isFoodCategoryId,
  normalizeFoodCategories,
  normalizeFoodGalleryPhotos,
  normalizeFoodMenuItems,
  normalizePartySize,
  normalizeTipIncluded,
  normalizeTotalSpend,
  normalizeWaitMinutes,
} from '@lib/community/food'
import { parseCityId } from '@lib/constants/cities'
import { htmlToPlainText, sanitizeCommunityHtml } from '@lib/community/html'
import { feedTopicOrEmpty } from '@lib/constants/anonymousTopics'
import { sanitizeAnonymousCommunityPost, withFeedAuthor } from '@lib/community/anonymous'
import { isPostInViewerSpace } from '@lib/community/space.server'
import { BLOCKED_USER_CODE, getViewerBlockedUids } from '@lib/community/blocks.server'
import { CONTENT_BLOCKED_CODE, findBlockedContent } from '@lib/community/contentFilter'
import { reviewQualityError } from '@lib/reviewQuality/score.server'
import { isQualityRuledReview } from '@lib/reviewQuality/rewards.server'
import { guardContentRead, noteMissingContent } from '@lib/protect/readGuard.server'
import { withReviewFreshness } from '@lib/protect/reviewList'
import { personalInfoResponse, personalInfoScopeForBoard } from '@lib/protect/personalInfoGuard.server'
import { markEditedAfterRequest } from '@lib/protect/editRequest.server'
import { CONTENT_HIDDEN_CODE, isModerationHidden, reportKey } from '@lib/community/moderation'
import { isHeldPost } from '@lib/community/heldPosts'
import { pollViewsFor, withPollView } from '@lib/supabase/pollVotes.server'
import { attachmentViewsFor, withAttachmentView } from '@lib/community/attachment.server'
import { getViewerReportedKeys } from '@lib/community/reports.server'
import { withFeedSaveShareCounts } from '@lib/community/feedCounts.server'
import { isAnonymousBoard, isFeedBoard, isMisaengEmail, isStatusCommunityBoard } from '@lib/constants/nyc'
import {
  MARKET_PHOTO_MAX,
  normalizeMarketCategory,
  normalizeMarketPayments,
  normalizeMarketPrice,
  normalizeMarketStatus,
  normalizeMarketZip,
} from '@lib/community/marketplace'
import { closeThreadsForPost, reopenThreadsForPost } from '@lib/marketplace/inquiries.server'
import { syncAutoMentor } from '@lib/points/coffeeChatMentors.server'
import { FEED_PHOTO_MAX } from '@lib/community/feedWeb'
import { COFFEE_CHAT_MENTOR_CONSENT_VERSION } from '@lib/points/defaults'
import {
  deleteStoredCommunityPost,
  enrichStoredCommunityPostCounts,
  getStoredCommunityPost,
  getStoredJobReviewSource,
  isCommunityStorageConfigured,
  saveStoredCommunityPost,
} from '@lib/supabase/community.server'
import type {
  CptOptTimelineEntry,
  CptOptTypeId,
  CommunityPost,
  FoodCategoryId,
  FoodGalleryPhoto,
  FoodMenuItem,
  JobReviewTimelineEntry,
  JobReviewTypeId,
  RoommateLookingFor,
} from '@/types/nyc'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface RouteContext {
  params: Promise<{ id: string }>
}

type UpdateBody = {
  price?: number | string | null
  marketCategory?: string
  marketPayments?: unknown
  marketStatus?: string
  /** 질문·자유: 닉네임 공개 */
  showNickname?: boolean
  title?: string
  contentHtml?: string
  location?: string
  detail?: string
  thumbnailUrl?: string | null
  partySize?: number | null
  totalSpend?: number | null
  tipIncluded?: boolean | null
  waitMinutes?: number | null
  foodCategory?: FoodCategoryId | null
  foodCategories?: FoodCategoryId[] | null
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
  jobReviewMentorAgreed?: boolean | null
  companyId?: string | null
  roommateLookingFor?: RoommateLookingFor | null
  roommateBudgetMax?: number | null
  roommateMoveInDate?: string | null
  roommateMoveOutDate?: string | null
  /** 룸메이트 · 서블렛 MBTI (12-23): one of the 16 types or null. Not sent = the post keeps its own */
  roommateMbti?: string | null
  city?: string | null
}

async function withPrivateJobReviewSource<T extends object>(post: T, id: string) {
  const { source, orgId } = await getStoredJobReviewSource(id)
  return { ...post, jobReviewSource: source, jobReviewSourceOrgId: orgId }
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params
    const stored = await getStoredCommunityPost(id)
    if (!stored) {
      // 없는 id 를 계속 찔러 보는 요청 (owner 12-15, src/lib/protect/readGuard.ts: id_enumeration)
      return noteMissingContent(request) ?? NextResponse.json({ error: 'Not found' }, { status: 404 })
    }
    // 피드 글: 댓글·추천 수는 글 JSON 이 아니라 따로 저장된 댓글·추천에서 센다 (other boards as before)
    const post = isFeedBoard(stored.categoryId)
      ? (await withFeedSaveShareCounts([await enrichStoredCommunityPostCounts(stored)]))[0]
      : stored
    if (post.status === 'closed') {
      const user = await resolveAuthenticatedUser()
      if (!user?.uid || user.uid !== post.authorUid) {
        return NextResponse.json({ error: 'Not found' }, { status: 404 })
      }
    }
    const user = await resolveAuthenticatedUser()
    // 후기 데이터 보호 (owner 12-15, src/lib/protect/readGuard.ts): 회원·IP별 상세 열람 횟수 제한 + 수집 패턴 감지 → 429
    const readLimited = guardContentRead(request, { kind: 'detail', user, postId: post.id })
    if (readLimited) return readLimited
    // 질문·자유 feed (12-10): posts of another community space → not found (the author always sees their own)
    if (!(await isPostInViewerSpace(post, user?.uid))) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }
    const locale = await getRequestLocale(request)
    // 신고로 숨겨진 글(작성자·운영팀만 볼 수 있음)이나 내가 신고한 글
    const isAuthorViewer = Boolean(user?.uid && user.uid === post.authorUid)
    // 직장 인증 대기 보류 글: 작성자(와 운영팀)만
    if (isHeldPost(post) && !isAuthorViewer && !isMisaengEmail(user?.email)) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }
    const hiddenForViewer =
      (isModerationHidden(post) && !isAuthorViewer && !isMisaengEmail(user?.email)) ||
      (!isAuthorViewer && (await getViewerReportedKeys(user?.uid)).has(reportKey('post', post.id)))
    if (hiddenForViewer) {
      const t = await getT(locale, 'api')
      return NextResponse.json(
        { error: t('community.moderation.hidden'), code: CONTENT_HIDDEN_CODE, hidden: true },
        { status: 404 },
      )
    }
    // 차단한 사용자의 글: 내용 대신 "차단한 사용자의 글이에요"를 보여 주도록 코드만 내려준다
    if (user?.uid && post.authorUid && post.authorUid !== user.uid) {
      const blocked = await getViewerBlockedUids(user.uid)
      if (blocked.has(post.authorUid)) {
        const t = await getT(locale, 'api')
        return NextResponse.json(
          { error: t('community.blocks.blockedPost'), code: BLOCKED_USER_CODE, blocked: true },
          { status: 403 },
        )
      }
    }
    const reviewOfOther = isGatedReviewBoard(post.categoryId) && user?.uid !== post.authorUid
    const [detailPolls, detailAttachments, verificationLocked, spaceViewer] = await Promise.all([
      pollViewsFor([post], user?.uid),
      attachmentViewsFor([post], locale, user?.uid),
      // 인증 게이트 (owner 12-11): 앱 요청 + 미인증 → 면접·취업 / 비자 후기 본문 잠금 (작성자 본인은 항상 본다)
      reviewOfOther ? reviewBodiesLockedFor(request, user) : Promise.resolve(false),
      // 다른 커뮤니티 후기 (owner 12-15): Premium 전용 (src/lib/community/reviewSpaceLock.ts)
      reviewOfOther ? getReviewSpaceViewer(user) : Promise.resolve(null),
    ])
    // 오래된 후기 (owner 12-15): freshness { year, stale } on interview / visa reviews
    const visible = withAttachmentView(
      withPollView(
        withFeedAuthor(
          withReviewFreshness(finalizePost(
            applyReviewBodyAccess(
              sanitizeAnonymousCommunityPost(
                // 내 글은 수정용으로 원문을 준다. 앱 상세 화면은 translateMine=1 로 내 글도 앱 언어로 받는다
                // (owner 12-18: 내 중고 글이 열고 몇 초 뒤 한국어 원문으로 바뀌었다; 수정 화면은 계속 원문)
                localizePost(post, await getRequestContentLocale(request), {
                  viewerUid: new URL(request.url).searchParams.get('translateMine') === '1' ? null : user?.uid,
                }),
                user?.uid,
              ),
              user,
              { verificationLocked, spaceViewer },
            ),
          )),
        ),
        detailPolls,
      ),
      detailAttachments,
    )
    // 연락 경로는 비공개 — 수정 화면을 위해 작성자 본인에게만 내려준다.
    const isAuthor = Boolean(user?.uid && user.uid === post.authorUid)
    if (isStatusCommunityBoard(post.categoryId)) {
      return NextResponse.json({
        post: isAuthor ? await withPrivateJobReviewSource(visible, id) : visible,
      })
    }
    if (post.categoryId !== 'job-review') return NextResponse.json({ post: visible })
    // "합격 인증": the author's approved offer verification for this post (checked on the stored authorUid)
    const [withSource, offerVerified] = await Promise.all([
      isAuthor ? withPrivateJobReviewSource(visible, id) : visible,
      getOfferVerifiedPostIds([post]).then((ids) => ids.has(post.id)),
    ])
    const [withLogo] = await withCompanyLogos([withSource])
    return NextResponse.json({ post: { ...withLogo, offerVerified } })
  } catch (error) {
    console.error('Community get error:', error)
    return NextResponse.json({ error: 'Failed to load post.' }, { status: 500 })
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const locale = await getRequestLocale(request)
  const t = await getT(locale, 'api')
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
  const suspended = await accountSuspendedResponse(user.uid, t)
  if (suspended) return suspended

  const { id } = await context.params
  const existing = await getStoredCommunityPost(id)
  if (!existing) {
    return NextResponse.json({ error: t('common.postNotFound') }, { status: 404 })
  }
  if (existing.authorUid !== user.uid) {
    return NextResponse.json({ error: t('common.forbidden') }, { status: 403 })
  }

  const body = (await request.json().catch(() => null)) as UpdateBody | null
  if (!body) {
    return NextResponse.json({ error: t('common.badRequest') }, { status: 400 })
  }

  // 내용 수정
  const title = String(body.title ?? existing.title).trim()
  const contentHtml = sanitizeCommunityHtml(
    String(body.contentHtml ?? existing.contentHtml).trim(),
  )
  // 중고거래는 본문이 비어 있어도 된다 (상태만 바꾸는 PATCH { marketStatus } 도 제목·본문을 그대로 둔다)
  const emptyBody = !contentHtml || contentHtml === '<p></p>'
  if (!title || (emptyBody && existing.categoryId !== 'marketplace')) {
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
      body.location,
      body.detail,
      body.placeName,
      body.menuItems,
      body.galleryPhotos,
      body.cptOptTimeline,
      body.cptOptTips,
      body.jobReviewTimeline,
      body.jobReviewTips,
    )
  ) {
    return NextResponse.json(
      { error: t('community.contentBlocked'), code: CONTENT_BLOCKED_CODE },
      { status: 400 },
    )
  }

  // 개인정보 (owner 12-15, src/lib/protect/personalInfo.ts): 보낸 칸만 (중고거래 상태만 바꾸는 PATCH 는 검사할 글이 없다)
  const personalInfo = personalInfoResponse(
    t,
    personalInfoScopeForBoard(existing.categoryId),
    body.title,
    body.contentHtml,
    body.detail,
    body.menuItems,
    body.galleryPhotos,
    body.cptOptTimeline,
    body.cptOptTips,
    body.jobReviewTimeline,
    body.jobReviewTips,
  )
  if (personalInfo) return personalInfo

  const isFood = existing.categoryId === 'food'
  const isCptOpt =
    existing.categoryId === 'status' || existing.categoryId === 'cpt-opt'
  const isJobReview = existing.categoryId === 'job-review'
  const isRoommate = existing.categoryId === 'roommate'
  const isMarket = existing.categoryId === 'marketplace'
  // 피드 posts keep their photos (up to 4) + thumbnail on edit, same as POST /api/community
  const isFeed = isFeedBoard(existing.categoryId)
  const menuItems = isFood
    ? normalizeFoodMenuItems(body.menuItems ?? existing.menuItems).slice(0, FOOD_PHOTOS_MAX)
    : []
  // foodLayout은 body에서 받지 않는다 — ...existing으로 기존 값 유지
  const galleryPhotos =
    // a feed post with a Misaeng attachment or a poll never gets photos (same rule as POST /api/community)
    isFood || isRoommate || isMarket || (isFeed && !existing.attachment && !existing.poll)
      ? normalizeFoodGalleryPhotos(body.galleryPhotos ?? existing.galleryPhotos).slice(
          0,
          isMarket ? MARKET_PHOTO_MAX : isFood ? FOOD_INTERIOR_MAX : isFeed ? FEED_PHOTO_MAX : undefined,
        )
      : []
  // 중고거래: 위치는 ZIP 코드만. 예전 글의 동네 이름은 위치를 바꾸지 않으면 그대로 둔다
  const marketZip = isMarket && body.location !== undefined ? normalizeMarketZip(body.location) : null
  if (isMarket && body.location !== undefined && !marketZip) {
    return NextResponse.json({ error: t('community.marketplace.zipRequired') }, { status: 400 })
  }
  const partySize = isFood
    ? normalizePartySize(body.partySize ?? existing.partySize)
    : null
  const totalSpend = isFood
    ? normalizeTotalSpend(body.totalSpend ?? existing.totalSpend)
    : null
  const tipIncluded = isFood
    ? normalizeTipIncluded(
        body.tipIncluded !== undefined
          ? body.tipIncluded
          : existing.tipIncluded,
      )
    : null
  const waitMinutes = isFood
    ? normalizeWaitMinutes(body.waitMinutes ?? existing.waitMinutes)
    : null
  const thumbnailUrl =
    typeof body.thumbnailUrl === 'string' && body.thumbnailUrl.trim()
      ? body.thumbnailUrl.trim()
      : body.thumbnailUrl === null
        ? null
        : existing.thumbnailUrl
  const placeId =
    isFood && typeof body.placeId === 'string' && body.placeId.trim()
      ? body.placeId.trim()
      : isFood
        ? existing.placeId
        : null
  const placeName =
    isFood && typeof body.placeName === 'string' && body.placeName.trim()
      ? body.placeName.trim()
      : isFood
        ? existing.placeName
        : null
  const latitudeRaw = Number(body.latitude ?? existing.latitude)
  const longitudeRaw = Number(body.longitude ?? existing.longitude)
  const latitude =
    isFood && Number.isFinite(latitudeRaw) && Math.abs(latitudeRaw) <= 90
      ? latitudeRaw
      : isFood
        ? existing.latitude
        : null
  const longitude =
    isFood && Number.isFinite(longitudeRaw) && Math.abs(longitudeRaw) <= 180
      ? longitudeRaw
      : isFood
        ? existing.longitude
        : null
  const foodCategory = isFood
    ? isFoodCategoryId(body.foodCategory)
      ? body.foodCategory
      : existing.foodCategory
    : null
  // 복수 카테고리: 보내면 그대로, 안 보내면(구버전 앱·웹) primary가 같을 때만 기존 목록 유지
  const foodCategories = isFood
    ? Array.isArray(body.foodCategories)
      ? normalizeFoodCategories(body.foodCategories, foodCategory)
      : foodCategory === existing.foodCategory
        ? normalizeFoodCategories(existing.foodCategories, foodCategory)
        : normalizeFoodCategories(null, foodCategory)
    : []

  const cptOptType = isCptOpt
    ? isCptOptTypeId(body.cptOptType)
      ? body.cptOptType!
      : normalizeCptOptType(
          body.cptOptType ?? existing.cptOptType,
          body.detail ?? existing.detail,
        )
    : null
  const cptOptTimeline = isCptOpt
    ? normalizeCptOptTimeline(body.cptOptTimeline ?? existing.cptOptTimeline)
    : []
  const cptOptTips = isCptOpt
    ? normalizeCptOptTips(body.cptOptTips ?? existing.cptOptTips)
    : null

  const jobReviewType = isJobReview
    ? isJobReviewTypeId(body.jobReviewType)
      ? body.jobReviewType!
      : normalizeJobReviewType(
          body.jobReviewType ?? existing.jobReviewType,
          body.detail ?? existing.detail,
        )
    : null
  const jobReviewTimeline = isJobReview
    ? normalizeJobReviewTimeline(
        body.jobReviewTimeline ?? existing.jobReviewTimeline,
      )
    : []
  const jobReviewTips = isJobReview
    ? normalizeJobReviewTips(body.jobReviewTips ?? existing.jobReviewTips)
    : null
  const jobReviewIndustry = isJobReview
    ? String(body.jobReviewIndustry ?? existing.jobReviewIndustry ?? '').trim() ||
      null
    : null
  // 연락 경로 (비공개): 면접/취업은 필수. 비자는 이 키를 보낸 경우만 (앱 1.0.2는 안 보낸다 → 저장된 값 유지)
  const asksContactSource = isJobReview || (isCptOpt && 'jobReviewSource' in body)
  const jobReviewSource = asksContactSource
    ? parseContactSourceInput(
        await getContactSourceConfig(),
        body.jobReviewSource,
        body.jobReviewSourceOrgId,
      )
    : null
  const jobReviewOutcome =
    isJobReview && isJobReviewOutcomeId(body.jobReviewOutcome)
      ? body.jobReviewOutcome
      : null

  const roommateLookingFor = isRoommate
    ? isRoommateLookingFor(body.roommateLookingFor)
      ? body.roommateLookingFor!
      : normalizeRoommateLookingFor(
          body.roommateLookingFor ?? existing.roommateLookingFor,
          body.detail ?? existing.detail,
        )
    : null
  const roommateBudgetMax = isRoommate
    ? normalizeRoommateBudgetMax(
        body.roommateBudgetMax ??
          existing.roommateBudgetMax ??
          body.detail ??
          existing.detail,
      )
    : null
  const roommateMoveInDate = isRoommate
    ? normalizeRoommateMoveInDate(
        body.roommateMoveInDate ?? existing.roommateMoveInDate,
      )
    : null
  const roommateMoveOutDate = isRoommate
    ? normalizeRoommateMoveOutDate(
        body.roommateMoveOutDate ?? existing.roommateMoveOutDate,
        roommateMoveInDate,
      )
    : null
  // MBTI (owner 12-23): sent → the post's new copy (and the profile's); not sent (older clients) → kept
  const sentRoommateMbti = isRoommate && 'roommateMbti' in body
  const roommateMbti = !isRoommate
    ? null
    : sentRoommateMbti
      ? parseRoommateMbti(body.roommateMbti)
      : parseRoommateMbti(existing.roommateMbti)

  if (isRoommate && !roommateLookingFor) {
    return NextResponse.json(
      { error: t('community.write.roommateTypeRequired') },
      { status: 400 },
    )
  }

  if (isRoommate) {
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
    const locationValue = String(
      body.location ?? existing.location ?? '',
    ).trim()
    if (formConfig?.locationRequired && !locationValue) {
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
      (body.roommateMoveOutDate ?? existing.roommateMoveOutDate) &&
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
    if (!foodCategory) {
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
    // Company name + category when the edit sends them (partial updates leave them alone)
    if ('location' in body && !String(body.location || '').trim()) {
      return NextResponse.json({ error: t('community.write.jobReviewCompanyRequired') }, { status: 400 })
    }
    if ('jobReviewIndustry' in body && !isStatusEmployerCategoryLabel(String(body.jobReviewIndustry || '').trim())) {
      return NextResponse.json({ error: t('community.write.jobReviewCompanyCategoryRequired') }, { status: 400 })
    }
  }

  if (asksContactSource && !jobReviewSource) {
    return NextResponse.json(
      { error: t('community.write.jobReviewSourceRequired') },
      { status: 400 },
    )
  }

  // 후기 최소 기준 (owner 12-15): only reviews written under these rules (they have a review_rewards row); older
  // reviews are edited as before. Edits never re-score the review (src/lib/reviewQuality/rewardRules.ts).
  if ((isJobReview || isCptOpt) && (await isQualityRuledReview(existing.id))) {
    const quality = reviewQualityError(
      { categoryId: existing.categoryId, jobReviewTimeline, jobReviewTips, cptOptTimeline, cptOptTips },
      await getRequestContentLocale(request),
    )
    if (quality) return NextResponse.json(quality, { status: 400 })
  }

  const companyResult = isJobReview
    ? await resolveReviewCompanyId(body.companyId)
    : ({ ok: true, companyId: undefined } as const)
  if (!companyResult.ok) {
    return NextResponse.json({ error: t(companyResult.errorKey) }, { status: 400 })
  }

  const next = {
    // 피드 투표 stays as created: a PATCH never sends or changes `poll` (it is not read from the body)
    ...existing,
    // 질문·자유: 수정할 때 익명 / 닉네임 공개를 바꿀 수 있다 (안 보내면 그대로)
    // (피드 posts — showAuthor — always show the author)
    ...(isAnonymousBoard(existing.categoryId) && existing.showAuthor !== true && typeof body.showNickname === 'boolean'
      ? { showNickname: body.showNickname }
      : {}),
    ...(isCptOpt ? { categoryId: 'status' as const } : {}),
    title,
    contentHtml,
    description: htmlToPlainText(contentHtml).slice(0, 240),
    location: isFeed
      ? body.location !== undefined
        ? feedTopicOrEmpty(body.location)
        : existing.location
      : marketZip ?? (String(body.location ?? existing.location).trim() || (placeName ?? '')),
    detail: isCptOpt
      ? getCptOptTypeLabel(cptOptType)
      : isJobReview
        ? getJobReviewTypeLabel(jobReviewType)
        : isRoommate
          ? getRoommateLookingForLabel(roommateLookingFor)
          : String(body.detail ?? existing.detail).trim(),
    updatedAt: Date.now(),
    // A step that wasn't there before (new interview, new result) moves the review up in 최신순; edits don't
    ...(isJobReview || isCptOpt ? { timelineBumpedAt: nextTimelineBump(existing, isJobReview ? jobReviewTimeline : cptOptTimeline) } : {}),
    thumbnailUrl: isFood || isRoommate || isMarket || (isFeed && !existing.attachment && !existing.poll) ? thumbnailUrl : null,
    partySize: isFood ? partySize : null,
    totalSpend: isFood ? totalSpend : null,
    tipIncluded: isFood ? tipIncluded : null,
    waitMinutes: isFood ? waitMinutes : null,
    foodCategory,
    foodCategories,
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
    jobReviewOutcome: isJobReview ? jobReviewOutcome : null,
    // 후배 질문·커피챗 받기: 보낸 값만 바꾼다 (예전 앱·웹 수정은 기존 설정 유지)
    jobReviewQuestionsOpen: isJobReview
      ? typeof body.jobReviewQuestionsOpen === 'boolean'
        ? body.jobReviewQuestionsOpen
        : (existing.jobReviewQuestionsOpen ?? null)
      : null,
    jobReviewCoffeeChatOpen: isJobReview
      ? typeof body.jobReviewCoffeeChatOpen === 'boolean'
        ? body.jobReviewCoffeeChatOpen
        : (existing.jobReviewCoffeeChatOpen ?? null)
      : null,
    // 수정 화면에서 멘토 문구를 보고 하나라도 켜 두면 동의, 둘 다 끄면 철회. 안 보낸 클라이언트는 그대로
    jobReviewMentorConsent: !isJobReview
      ? null
      : body.jobReviewMentorAgreed === true
        ? body.jobReviewQuestionsOpen !== false || body.jobReviewCoffeeChatOpen !== false
          ? COFFEE_CHAT_MENTOR_CONSENT_VERSION
          : null
        : (existing.jobReviewMentorConsent ?? null),
    companyId: isJobReview
      ? companyResult.companyId === undefined
        ? (existing.companyId ?? null)
        : companyResult.companyId
      : (existing.companyId ?? null),
    roommateLookingFor: isRoommate ? roommateLookingFor : null,
    roommateBudgetMax: isRoommate ? roommateBudgetMax : null,
    roommateMoveInDate: isRoommate ? roommateMoveInDate : null,
    roommateMoveOutDate: isRoommate ? roommateMoveOutDate : null,
    ...(roommateMbti ? { roommateMbti } : {}),
    // 중고거래: price, category and trade status (판매중 / 예약중 / 판매완료) — each kept unless sent
    ...(isMarket
      ? {
          price: body.price === undefined ? (existing.price ?? null) : normalizeMarketPrice(body.price),
          marketCategory:
            body.marketCategory === undefined ? (existing.marketCategory ?? 'other') : normalizeMarketCategory(body.marketCategory),
          marketPayments:
            body.marketPayments === undefined ? (existing.marketPayments ?? []) : normalizeMarketPayments(body.marketPayments),
          marketStatus: normalizeMarketStatus(body.marketStatus) ?? existing.marketStatus ?? 'selling',
        }
      : {}),
    city: isCptOpt
      ? parseCityId(body.city) ?? existing.city
      : existing.city,
  }

  try {
    const saved = await saveStoredCommunityPost(
      next,
      jobReviewSource
        ? {
            jobReviewSource: jobReviewSource.source,
            jobReviewSourceOrgId: jobReviewSource.orgId,
          }
        : undefined,
    )
    // 룸메이트 MBTI → profile MBTI (the composer's pick is the member's MBTI too); awaited so a refresh sees it
    if (sentRoommateMbti) await syncProfileMbtiFromRoommatePost(user.uid, roommateMbti)
    try {
      // 포인트: 전환 전 = 기존 크레딧 타임라인 추가 적립, 후 = 대기 중인 claim 갱신 (src/lib/points/WIRING.md)
      // 보류 글(직장 인증 대기)은 공개될 때 포인트를 준다
      const { onPostUpdated } = await import('@lib/points/facade.server')
      if (!isHeldPost(saved)) await onPostUpdated({ uid: user.uid, post: saved })
    } catch (creditError) {
      console.error('Community credit award (post update) error:', creditError)
    }
    // 운영팀 수정 요청 뒤 작성자가 고쳤으면 ERP 대기열에 "수정됨 — 다시 검토" (owner 12-15, src/lib/protect/editRequest.server.ts)
    if (body.title !== undefined || body.contentHtml !== undefined) {
      after(() => markEditedAfterRequest(saved.id, existing.moderation, user.email || user.uid))
    }
    // 맛집 · 중고거래: re-translate only the text that changed (owner 12-15)
    after(() => autoTranslateAfterSave(saved, existing))
    // 판매완료: the listing's inquiry threads become read only; back on sale: they open again
    if (saved.categoryId === 'marketplace') {
      if (saved.marketStatus === 'sold') await closeThreadsForPost(saved.id)
      else if (existing.marketStatus === 'sold') await reopenThreadsForPost(saved.id)
    }
    // 질문·커피챗 받기를 바꾸면 자동 멘토 카드도 맞춘다 (켜기 → 등록·활성, 모두 끄기 → 비활성)
    if (saved.categoryId === 'job-review' && !isHeldPost(saved) && (saved.jobReviewMentorConsent || existing.jobReviewMentorConsent)) {
      after(() => syncAutoMentor(user.uid))
    }
    return NextResponse.json({
      post: withAttachmentView(
        withPollView(
          withFeedAuthor(sanitizeAnonymousCommunityPost(saved, user.uid)),
          await pollViewsFor([saved], user.uid),
        ),
        await attachmentViewsFor([saved], locale, user.uid),
      ),
    })
  } catch (error) {
    console.error('Community update error:', error)
    return NextResponse.json(
      {
        error: apiErrorMessage(t, error, 'community.updateFailed'),
      },
      { status: 500 },
    )
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const t = await getRequestT(request, 'api')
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
  const suspended = await accountSuspendedResponse(user.uid, t)
  if (suspended) return suspended

  const { id } = await context.params
  const existing = await getStoredCommunityPost(id)
  if (!existing || !(await isPostInViewerSpace(existing, user.uid))) {
    return NextResponse.json({ error: t('common.postNotFound') }, { status: 404 })
  }
  if (existing.authorUid !== user.uid) {
    return NextResponse.json({ error: t('common.forbidden') }, { status: 403 })
  }

  try {
    const ok = await deleteStoredCommunityPost(id)
    if (!ok) {
      return NextResponse.json({ error: t('community.deleteFailed') }, { status: 500 })
    }
    // 중고거래: the deleted listing's inquiry threads become read only
    if (existing.categoryId === 'marketplace') await closeThreadsForPost(id)
    try {
      const { onPostDeleted } = await import('@lib/points/facade.server')
      await onPostDeleted({ uid: user.uid, postId: id })
    } catch (creditError) {
      console.error('Community credit revoke (post) error:', creditError)
    }
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('Community delete error:', error)
    return NextResponse.json(
      {
        error: apiErrorMessage(t, error, 'community.deleteFailed'),
      },
      { status: 500 },
    )
  }
}

/** The edit adds a step that wasn't in the stored post → now; otherwise the post keeps its last bump. */
function nextTimelineBump(existing: CommunityPost, next: { id: string }[]): number | null {
  const before = new Set(
    [...(existing.jobReviewTimeline || []), ...(existing.cptOptTimeline || [])].map((step) => step.id),
  )
  if (next.some((step) => step.id && !before.has(step.id))) return Date.now()
  return existing.timelineBumpedAt ?? null
}
