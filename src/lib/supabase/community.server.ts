import { normalizeStoredPoll } from '@lib/community/poll'
import { normalizeStoredAttachment } from '@lib/community/attachment'
import { normalizeQuestionFields } from '@lib/community/answers'
import { pickTranslationFields } from '@lib/translations/content'
import { ApiMessageError } from '@lib/i18n/apiError'
import {
  normalizeFoodCategory,
  normalizeFoodCategories,
  normalizeFoodGalleryPhotos,
  normalizeFoodMenuItems,
  normalizeTipIncluded,
  normalizeWaitMinutes,
} from '@lib/community/food'
import {
  normalizeCptOptTimeline,
  normalizeCptOptTips,
  normalizeCptOptType,
} from '@lib/community/cptOpt'
import {
  isUnlinkedGuestCommunityPost,
  normalizeCommunityGuestAuthor,
  normalizeGuestEmail,
} from '@lib/community/guest'
import {
  coalesceJobReviewTimelineRaw,
  isJobReviewOutcomeId,
  normalizeJobReviewTimeline,
  normalizeJobReviewTips,
  normalizeJobReviewType,
} from '@lib/community/jobReview'
import {
  normalizeRoommateBudgetMax,
  normalizeRoommateLookingFor,
  normalizeRoommateMoveInDate,
  normalizeRoommateMoveOutDate,
} from '@lib/community/roommate'
import {
  communityPostMatchesCity,
  isSharedCommunityBoard,
  parseCityId,
  resolveCityId,
  type CityId,
} from '@lib/constants/cities'
import { normalizeStoredContactSource } from '@lib/community/contactSources'
import {
  normalizeMarketCategory,
  normalizeMarketPayments,
  normalizeMarketPrice,
  normalizeMarketStatus,
} from '@lib/community/marketplace'
import { normalizeProxyAuthor } from '@lib/community/proxyAuthor'
import { isAnonymousBoard, isCommunityBoardId, isFeedBoard, isStatusCommunityBoard } from '@lib/constants/nyc'
import { getSupabaseProfile, type SupabaseProfileRecord } from '@lib/supabase/profile.server'
import { isModerationHidden, normalizeModeration } from '@lib/community/moderation'
import { isAnonBadgeKind, isHeldPost } from '@lib/community/heldPosts'
import { sanitizeCommunityNickname } from '@lib/community/author'
import { isCommunitySpace } from '@lib/community/space'
import { isReviewProofBoard, normalizeStoredReviewProof, type StoredReviewProof } from '@lib/community/reviewProof'
import type { CommunityPost, JobReviewSourceId } from '@/types/nyc'
import { listStoredCommunityComments } from '@lib/supabase/communityComments.server'
import { listStoredRecommends } from '@lib/supabase/communityEngagement.server'
import {
  COMMUNITY_POSTS_TTL_MS,
  TtlCache,
  listProfileCache,
  postCountsCache,
} from '@lib/supabase/listCache.server'

const DEFAULT_BUCKET = 'housing'
const FALLBACK_BUCKET = 'avatars'

function getSupabaseUrl() {
  return process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || null
}

function getSupabaseSecretKey() {
  return process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || null
}

function getPreferredBucket() {
  return process.env.SUPABASE_HOUSING_BUCKET?.trim() || DEFAULT_BUCKET
}

export function isCommunityStorageConfigured() {
  return Boolean(getSupabaseUrl() && getSupabaseSecretKey())
}

function storageHeaders(contentType?: string) {
  const secretKey = getSupabaseSecretKey()
  const headers: Record<string, string> = {
    apikey: secretKey || '',
    Authorization: `Bearer ${secretKey || ''}`,
  }
  if (contentType) headers['Content-Type'] = contentType
  return headers
}

async function storageFetch(path: string, init: RequestInit = {}) {
  const url = getSupabaseUrl()
  if (!url || !getSupabaseSecretKey()) return null
  try {
    return await fetch(`${url}${path}`, {
      ...init,
      signal: init.signal ?? AbortSignal.timeout(15000),
    })
  } catch {
    return null
  }
}

async function bucketExists(bucket: string) {
  const res = await storageFetch(`/storage/v1/bucket/${bucket}`, {
    method: 'GET',
    headers: storageHeaders(),
  })
  return Boolean(res?.ok)
}

async function resolveBucket() {
  const preferred = getPreferredBucket()
  if (await bucketExists(preferred)) return preferred
  if (preferred !== FALLBACK_BUCKET && (await bucketExists(FALLBACK_BUCKET))) {
    return FALLBACK_BUCKET
  }
  return preferred
}

// 비공개 필드 (jobReviewSource = 유입 경로, jobReviewSourceOrgId = 학생회). normalize에서 빠지고
// 클라이언트로 내보내지 않으므로, 웹에서 글을 다시 저장할 때 storage 값을 그대로 이어 붙임
// proof = 후기 증빙 스크린샷 (src/lib/community/reviewProof.ts) — refs never leave the server
const ADMIN_ONLY_POST_KEYS = ['jobReviewSource', 'jobReviewSourceOrgId', 'proof'] as const

function objectPath(id: string) {
  return `community/${id}.json`
}

function normalizeCommunityPost(raw: unknown): CommunityPost | null {
  if (!raw || typeof raw !== 'object') return null
  const data = raw as Record<string, unknown>
  const id = String(data.id || '').trim()
  const categoryId = String(data.categoryId || '').trim()
  if (!id || !isCommunityBoardId(categoryId)) return null

  const title = String(data.title || '').trim()
  if (!title) return null

  const contentHtml = String(data.contentHtml || data.description || '').trim()
  const description = String(
    data.description || stripHtml(contentHtml),
  ).trim()

  return {
    id,
    categoryId,
    title,
    description,
    contentHtml: contentHtml || `<p>${escapeHtml(description)}</p>`,
    location: String(data.location || '').trim(),
    detail: String(data.detail || '').trim(),
    authorUid: String(data.authorUid || '').trim(),
    authorEmail: String(data.authorEmail || '').trim(),
    authorNickname:
      typeof data.authorNickname === 'string' && data.authorNickname.trim()
        ? data.authorNickname.trim()
        : null,
    authorPhotoURL:
      typeof data.authorPhotoURL === 'string' && data.authorPhotoURL.trim()
        ? data.authorPhotoURL.trim()
        : null,
    authorSchoolId:
      typeof data.authorSchoolId === 'string' ? data.authorSchoolId : null,
    authorSchoolName:
      typeof data.authorSchoolName === 'string' ? data.authorSchoolName : null,
    ...(data.authorDeleted === true ? { authorDeleted: true } : {}),
    // 익명 글 배지 종류 스냅샷 (1.0.7부터 새 글만), 직장 인증 대기 보류 글 — 다시 저장할 때 잃지 않도록 읽는다
    ...(isAnonBadgeKind(data.anonBadgeKind) ? { anonBadgeKind: data.anonBadgeKind } : {}),
    ...(data.pendingApproval === true ? { pendingApproval: true } : {}),
    ...(Number(data.publishedAt) > 0 ? { publishedAt: Number(data.publishedAt) } : {}),
    ...(Number(data.timelineBumpedAt) > 0 ? { timelineBumpedAt: Number(data.timelineBumpedAt) } : {}),
    ...(Number(data.heldRejectedAt) > 0 ? { heldRejectedAt: Number(data.heldRejectedAt) } : {}),
    createdAt: Number(data.createdAt) || Date.now(),
    updatedAt: Number(data.updatedAt) || Date.now(),
    status: data.status === 'closed' ? 'closed' : 'open',
    // 신고 3건 자동 숨김·ERP 숨김 (src/lib/community/moderation.ts). 다시 저장할 때 잃지 않도록 읽는다
    moderation: normalizeModeration(data.moderation),
    viewCount: Math.max(0, Math.floor(Number(data.viewCount) || 0)),
    recommendCount: Math.max(0, Math.floor(Number(data.recommendCount) || 0)),
    commentCount: Math.max(0, Math.floor(Number(data.commentCount) || 0)),
    beenThereCount: Math.max(0, Math.floor(Number(data.beenThereCount) || 0)),
    thumbnailUrl:
      typeof data.thumbnailUrl === 'string' && data.thumbnailUrl.trim()
        ? data.thumbnailUrl.trim()
        : null,
    partySize: (() => {
      const n = Number(data.partySize)
      return Number.isFinite(n) && n > 0 ? Math.floor(n) : null
    })(),
    totalSpend: (() => {
      const n = Number(data.totalSpend)
      return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null
    })(),
    tipIncluded: normalizeTipIncluded(data.tipIncluded),
    waitMinutes: normalizeWaitMinutes(data.waitMinutes),
    foodCategory: normalizeFoodCategory(data.foodCategory),
    foodCategories: normalizeFoodCategories(data.foodCategories, data.foodCategory),
    ...(data.foodLayout === 'photos' ? { foodLayout: 'photos' as const } : {}),
    menuItems: normalizeFoodMenuItems(data.menuItems),
    galleryPhotos: normalizeFoodGalleryPhotos(data.galleryPhotos),
    placeId:
      typeof data.placeId === 'string' && data.placeId.trim()
        ? data.placeId.trim()
        : null,
    placeName:
      typeof data.placeName === 'string' && data.placeName.trim()
        ? data.placeName.trim()
        : null,
    latitude: (() => {
      const n = Number(data.latitude)
      return Number.isFinite(n) && Math.abs(n) <= 90 ? n : null
    })(),
    longitude: (() => {
      const n = Number(data.longitude)
      return Number.isFinite(n) && Math.abs(n) <= 180 ? n : null
    })(),
    cptOptType: normalizeCptOptType(
      data.cptOptType,
      String(data.detail || '').trim(),
    ),
    cptOptTimeline: normalizeCptOptTimeline(data.cptOptTimeline),
    cptOptTips: (() => {
      const tips = normalizeCptOptTips(data.cptOptTips)
      return tips || null
    })(),
    jobReviewType: normalizeJobReviewType(
      data.jobReviewType,
      String(data.detail || '').trim(),
    ),
    jobReviewTimeline: normalizeJobReviewTimeline(
      coalesceJobReviewTimelineRaw(data),
    ),
    jobReviewTips: (() => {
      const tips = normalizeJobReviewTips(data.jobReviewTips)
      return tips || null
    })(),
    jobReviewOutcome: isJobReviewOutcomeId(data.jobReviewOutcome)
      ? data.jobReviewOutcome
      : null,
    // 후기 증빙 (owner 12-12): public flag only, derived from the admin-only `proof` (approved by the team)
    ...(isReviewProofBoard(categoryId)
      ? { proofVerified: normalizeStoredReviewProof(data.proof)?.status === 'verified' }
      : {}),
    jobReviewQuestionsOpen:
      typeof data.jobReviewQuestionsOpen === 'boolean' ? data.jobReviewQuestionsOpen : null,
    jobReviewCoffeeChatOpen:
      typeof data.jobReviewCoffeeChatOpen === 'boolean' ? data.jobReviewCoffeeChatOpen : null,
    jobReviewMentorConsent:
      typeof data.jobReviewMentorConsent === 'string' && data.jobReviewMentorConsent ? data.jobReviewMentorConsent : null,
    jobReviewIndustry:
      typeof data.jobReviewIndustry === 'string' &&
      data.jobReviewIndustry.trim()
        ? data.jobReviewIndustry.trim()
        : null,
    companyId:
      typeof data.companyId === 'string' && data.companyId.trim()
        ? data.companyId.trim()
        : null,
    roommateLookingFor: normalizeRoommateLookingFor(
      data.roommateLookingFor,
      String(data.detail || '').trim(),
    ),
    roommateBudgetMax: normalizeRoommateBudgetMax(
      data.roommateBudgetMax ?? data.detail,
    ),
    roommateMoveInDate: normalizeRoommateMoveInDate(data.roommateMoveInDate),
    roommateMoveOutDate: normalizeRoommateMoveOutDate(
      data.roommateMoveOutDate,
      normalizeRoommateMoveInDate(data.roommateMoveInDate),
    ),
    guestAuthor: normalizeCommunityGuestAuthor(data.guestAuthor),
    proxyAuthor: normalizeProxyAuthor(data.proxyAuthor),
    city: isStatusCommunityBoard(categoryId)
      ? parseCityId(typeof data.city === 'string' ? data.city : null)
      : isSharedCommunityBoard(categoryId)
        ? null
        : resolveCityId(typeof data.city === 'string' ? data.city : null),
    // 질문·자유: 닉네임 공개 여부 — 다시 저장할 때 익명으로 돌아가지 않도록 읽는다
    ...(isAnonymousBoard(categoryId) ? { showNickname: data.showNickname === true } : {}),
    // 피드 board (12-10): the post's space (missing = 'ko') and the "always shows the author" mark of feed posts
    ...(isFeedBoard(categoryId) && isCommunitySpace(data.space) ? { space: data.space } : {}),
    ...(isFeedBoard(categoryId) && data.showAuthor === true ? { showAuthor: true, showNickname: true } : {}),
    // 피드 투표 (12-10): options / multi / endsAt — fixed once created, read back so saves never drop it
    ...(isFeedBoard(categoryId) && normalizeStoredPoll(data.poll) ? { poll: normalizeStoredPoll(data.poll) } : {}),
    // 피드 첨부 (12-10): { kind, id } of a Misaeng item — fixed once created, read back so saves never drop it
    ...(isFeedBoard(categoryId) && normalizeStoredAttachment(data.attachment)
      ? { attachment: normalizeStoredAttachment(data.attachment) }
      : {}),
    // 피드에도 공유 (12-10): the feed post made for this post / the post a feed post shares — read back so saves keep it
    ...(typeof data.sharedFeedPostId === 'string' && data.sharedFeedPostId.trim()
      ? { sharedFeedPostId: data.sharedFeedPostId.trim() }
      : {}),
    ...(isFeedBoard(categoryId) && typeof data.sharedFromPostId === 'string' && data.sharedFromPostId.trim()
      ? { sharedFromPostId: data.sharedFromPostId.trim() }
      : {}),
    // Seed / test marks (owner 12-11, scripts/feed-translation-seed.mjs) — read back so edits keep them
    ...(data.testData === true ? { testData: true } : {}),
    ...(typeof data.seedCopyOf === 'string' && data.seedCopyOf.trim() ? { seedCopyOf: data.seedCopyOf.trim() } : {}),
    // 질문 + 답변 채택 (12-10): every feed post says whether it is a question and which answer was adopted
    ...(isFeedBoard(categoryId) ? normalizeQuestionFields(data) : {}),
    // 중고거래: 가격·카테고리·거래 상태·결제 방법 (목록 필터, 문의, 부분 수정이 이 값을 쓴다)
    ...(categoryId === 'marketplace'
      ? {
          price: normalizeMarketPrice(data.price),
          marketCategory: normalizeMarketCategory(data.marketCategory),
          marketStatus: normalizeMarketStatus(data.marketStatus) ?? 'selling',
          marketPayments: normalizeMarketPayments(data.marketPayments),
        }
      : {}),
    // 번역(ERP Translations 탭이 저장) — 다시 저장할 때 잃지 않도록 같이 읽는다
    ...pickTranslationFields(data),
  }
}

function stripHtml(html: string) {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

async function fetchRawPostJson(
  bucket: string,
  path: string,
): Promise<Record<string, unknown> | null> {
  const res = await storageFetch(`/storage/v1/object/${bucket}/${path}`, {
    method: 'GET',
    headers: storageHeaders(),
  })
  if (!res?.ok) return null
  const data = await res.json().catch(() => null)
  if (!data || typeof data !== 'object') return null
  return data as Record<string, unknown>
}

async function fetchPostJson(
  bucket: string,
  path: string,
): Promise<CommunityPost | null> {
  const data = await fetchRawPostJson(bucket, path)
  return normalizeCommunityPost(data)
}

async function writeRawPostJson(
  bucket: string,
  postId: string,
  data: Record<string, unknown>,
): Promise<boolean> {
  const body = Buffer.from(JSON.stringify(data), 'utf8')
  const res = await storageFetch(
    `/storage/v1/object/${bucket}/${objectPath(postId)}`,
    {
      method: 'POST',
      headers: {
        ...storageHeaders('application/json'),
        'x-upsert': 'true',
      },
      body,
    },
  )
  return Boolean(res?.ok)
}

const allPostsCache = new TtlCache<CommunityPost[]>(COMMUNITY_POSTS_TTL_MS, 1)
/** Storage object list page size (its maximum) */
const STORAGE_LIST_PAGE = 1000
const ALL_POSTS_KEY = 'all'

/** 이 서버에서 글을 쓰거나 지웠을 때 — 다음 목록 요청이 Storage에서 다시 읽는다 */
function invalidateAllPosts() {
  allPostsCache.delete(ALL_POSTS_KEY)
}

/** 조회수 등 목록에 영향 없는 필드만 바뀐 경우 캐시를 고쳐 둔다 */
function patchCachedPost(id: string, patch: Partial<CommunityPost>) {
  allPostsCache.patch(ALL_POSTS_KEY, (posts) =>
    posts.map((post) => (post.id === id ? { ...post, ...patch } : post)),
  )
}

/**
 * 공개 글 전체. 글 하나당 JSON 하나라 매번 읽으면 요청 수가 글 수만큼 늘어나므로
 * 60초 동안 메모리에 둔다. 반환 배열은 복사본이라 호출 쪽에서 정렬·필터해도 된다.
 */
async function listAllStoredCommunityPosts(
  { fresh = false }: { fresh?: boolean } = {},
): Promise<CommunityPost[]> {
  if (!isCommunityStorageConfigured()) return []
  // 내 글·크레딧·중복 확인처럼 방금 쓴 내용이 꼭 보여야 하는 곳은 캐시를 거치지 않는다
  if (fresh) return loadAllStoredCommunityPosts().catch(() => [])
  const posts = await allPostsCache
    .get(ALL_POSTS_KEY, loadAllStoredCommunityPosts)
    .catch(() => [] as CommunityPost[])
  return posts.slice()
}

async function loadAllStoredCommunityPosts(): Promise<CommunityPost[]> {

  const bucket = await resolveBucket()
  // Storage 목록은 한 번에 1000개까지라 1000개씩 끝까지 넘겨 읽는다 (예전엔 1000개 넘는 글이 목록에서 빠졌다)
  const names: string[] = []
  for (let offset = 0; ; offset += STORAGE_LIST_PAGE) {
    const res = await storageFetch(`/storage/v1/object/list/${bucket}`, {
      method: 'POST',
      headers: storageHeaders('application/json'),
      body: JSON.stringify({
        prefix: 'community/',
        limit: STORAGE_LIST_PAGE,
        offset,
        sortBy: { column: 'updated_at', order: 'desc' },
      }),
    })
    // 목록 실패는 캐시하지 않는다 (빈 목록이 60초 동안 보이지 않도록)
    if (!res?.ok) throw new Error('Community post list failed')
    const items = ((await res.json().catch(() => null)) as Array<{ name?: string }> | null) || []
    names.push(...items.map((item) => String(item?.name || '').trim()).filter((name) => name.endsWith('.json')))
    if (items.length < STORAGE_LIST_PAGE) break
  }

  const posts = (
    await Promise.all(
      names.map((name) => {
        const path = name.startsWith('community/')
          ? name
          : `community/${name}`
        return fetchPostJson(bucket, path)
      }),
    )
  ).filter((post): post is CommunityPost => Boolean(post))

  return posts.sort((a, b) => b.updatedAt - a.updatedAt || b.createdAt - a.createdAt)
}

/** Interview / visa list order: newest of written (or published), and the last time a step was added. */
export function reviewListedAt(post: CommunityPost): number {
  return Math.max(post.createdAt || 0, post.publishedAt || 0, post.timelineBumpedAt || 0)
}

export async function enrichStoredCommunityPostCounts(
  post: CommunityPost,
): Promise<CommunityPost> {
  // 댓글·추천을 이 서버에서 저장하면 invalidatePostCounts로 바로 비워진다
  const { recommendCount, commentCount } = await loadPostCounts(post.id)
  return { ...post, recommendCount, commentCount }
}

function loadPostCounts(postId: string) {
  return postCountsCache.get(postId, async () => {
    const [recommends, comments] = await Promise.all([
      listStoredRecommends(postId),
      listStoredCommunityComments(postId),
    ])
    const postRecommends = recommends.filter((item) => item.targetType === 'post' && item.targetId === postId)
    return {
      recommendCount: postRecommends.length,
      commentCount: comments.filter((item) => item.status === 'open').length,
      recommenderUids: postRecommends.map((item) => item.authorUid),
    }
  })
}

/** 피드 목록 (owner 12-11): 카드에서 바로 ♡ 를 누르려면 내가 이미 눌렀는지 알아야 한다 (같은 60초 캐시) */
export async function withRecommendedByMe<T extends CommunityPost>(posts: T[], uid?: string | null): Promise<T[]> {
  if (!uid) return posts
  return Promise.all(
    posts.map(async (post) => {
      const { recommenderUids } = await loadPostCounts(post.id).catch(() => ({ recommenderUids: [] as string[] }))
      return { ...post, recommendedByMe: recommenderUids.includes(uid) }
    }),
  )
}

/** 한 게시판의 공개 글, 목록 순서대로 — 작성자 보강·추천/댓글 수 없이 (페이지를 자른 뒤 enrichCommunityListPosts) */
export async function listStoredCommunityPostsRaw(
  boardId?: string,
  city?: CityId,
): Promise<CommunityPost[]> {
  const posts = await listAllStoredCommunityPosts()
  const filtered = posts
    .filter((post) => post.status === 'open' && !isModerationHidden(post) && !isHeldPost(post))
    .filter((post) => {
      // No board = every board as before the feed: 피드 posts are space-scoped and never in this list (live apps)
      if (!boardId) return !isFeedBoard(post.categoryId)
      const boardMatch = isStatusCommunityBoard(boardId)
        ? isStatusCommunityBoard(post.categoryId)
        : post.categoryId === boardId
      if (!boardMatch) return false
      if (!city || isSharedCommunityBoard(boardId)) return true
      return communityPostMatchesCity(post, city)
    })

  // 맛집은 등록일 순으로만 — 글을 고쳐도(updatedAt) 위로 올라오지 않는다
  if (boardId === 'food') filtered.sort((a, b) => b.createdAt - a.createdAt)
  // 피드 (12-10): newest first by creation, stable for the cursor
  else if (isFeedBoard(boardId)) filtered.sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? 1 : -1))
  // 면접 후기·비자: 작성일, 또는 새 단계가 추가된 시각 — 내용만 고쳐서는 위로 올라오지 않는다
  else if (boardId === 'job-review' || (boardId != null && isStatusCommunityBoard(boardId))) {
    filtered.sort((a, b) => reviewListedAt(b) - reviewListedAt(a))
  }
  return filtered
}

/** 목록에 보낼 글만: 맛집 추천·댓글 수, 최신 프로필 사진·닉네임 (프로필은 5분 캐시, 작성자당 한 번만 읽음) */
export async function enrichCommunityListPosts(
  posts: CommunityPost[],
  boardId?: string,
  options: { counts?: boolean } = {},
): Promise<CommunityPost[]> {
  // 추천·댓글은 글 JSON 이 아니라 따로 저장된다 (글 JSON 의 commentCount 는 늘 0) — 맛집·면접 후기·비자·피드 목록과
  // options.counts 목록은 저장된 댓글·추천에서 센다 (60초 캐시, 댓글/추천 저장 시 바로 비움)
  const countBoard =
    boardId === 'food' ||
    boardId === 'job-review' ||
    (boardId != null && (isStatusCommunityBoard(boardId) || isFeedBoard(boardId)))
  const withCounts =
    options.counts || countBoard ? await Promise.all(posts.map(enrichStoredCommunityPostCounts)) : posts
  return Promise.all(
    withCounts.map((item) => enrichCommunityPostAuthor(item, { persist: false, cachedProfile: true })),
  )
}

export async function listStoredCommunityPosts(
  boardId?: string,
  city?: CityId,
): Promise<CommunityPost[]> {
  return enrichCommunityListPosts(await listStoredCommunityPostsRaw(boardId, city), boardId)
}

/**
 * 여러 글을 한 번에 — 서버 캐시(60초)의 전체 목록에서 찾고, 캐시에 없는 글(방금 쓴 글, 지워진 글)만 Storage 에서 하나씩
 * (최대 20개). 작성자 보강 없이. 중고거래 대화 목록처럼 글 id 가 많은 곳에서 글마다 Storage 를 읽지 않으려고.
 */
export async function getCommunityPostsByIds(ids: string[]): Promise<Map<string, CommunityPost>> {
  const found = new Map<string, CommunityPost>()
  const wanted = new Set(ids.map((id) => String(id || '').trim()).filter(Boolean))
  if (!wanted.size || !isCommunityStorageConfigured()) return found
  for (const post of await listAllStoredCommunityPosts()) {
    if (wanted.has(post.id)) found.set(post.id, post)
  }
  const missing = [...wanted].filter((id) => !found.has(id)).slice(0, 20)
  if (missing.length) {
    const bucket = await resolveBucket()
    const posts = await Promise.all(missing.map((id) => fetchPostJson(bucket, objectPath(id)).catch(() => null)))
    for (const post of posts) if (post) found.set(post.id, post)
  }
  return found
}

/** 공개 글(open, 숨김 아님) 전체 — 모든 도시, 작성자 보강 없이 (홈 배너 통계용) */
export async function listAllOpenCommunityPosts(): Promise<CommunityPost[]> {
  const posts = await listAllStoredCommunityPosts()
  return posts.filter((post) => post.status === 'open' && !isModerationHidden(post) && !isHeldPost(post))
}

/** 한 게시판의 공개 글 — 작성자 프로필 보강 없이 (회사별 후기 수·목록용) */
export async function listStoredOpenBoardPosts(
  boardId: string,
  city?: CityId,
): Promise<CommunityPost[]> {
  const posts = await listAllStoredCommunityPosts()
  return posts.filter(
    (post) =>
      post.status === 'open' &&
      !isHeldPost(post) &&
      post.categoryId === boardId &&
      (!city || communityPostMatchesCity(post, city)),
  )
}

/** 아직 계정에 연결되지 않은 게스트 글 중 이메일이 일치하는 것 (open/closed 모두) */
export async function listStoredUnlinkedGuestPostsByEmail(
  email: string,
): Promise<CommunityPost[]> {
  const target = normalizeGuestEmail(email)
  if (!target) return []
  const posts = await listAllStoredCommunityPosts({ fresh: true })
  return posts.filter(
    (post) =>
      isUnlinkedGuestCommunityPost(post) &&
      normalizeGuestEmail(post.guestAuthor?.email) === target,
  )
}

/** 내 글 관리용 — open/closed 모두 포함 */
export async function listStoredCommunityPostsByAuthor(
  authorUid: string,
): Promise<CommunityPost[]> {
  const uid = String(authorUid || '').trim()
  if (!uid) return []
  const posts = await listAllStoredCommunityPosts({ fresh: true })
  return posts.filter((post) => post.authorUid === uid)
}

/**
 * 응답 직전에 작성자의 지금 프로필(사진·닉네임·배지)을 붙인다 — 사진·닉네임을 바꾸면 예전 글에도 바로 보인다.
 * 익명 게시판은 그대로. 프로필은 5분 캐시라 작성자당 한 번만 읽는다.
 */
export function withLiveAuthors(posts: CommunityPost[]): Promise<CommunityPost[]> {
  return Promise.all(posts.map((post) => enrichCommunityPostAuthor(post, { persist: false, cachedProfile: true })))
}

/** 탈퇴한 작성자의 글·댓글에 덮어쓰는 표시 필드 */
export const DELETED_AUTHOR_FIELDS = {
  authorDeleted: true,
  authorPhotoURL: null,
  authorSchoolId: null,
  authorSchoolName: null,
  authorWorkplaceVerified: false,
  authorInstagramVerified: false,
  authorParent: false,
} as const

/** 후기 게시판은 "어느 학교에서의 경험인가"가 내용이라 글쓴 시점의 학교를 그대로 보여 준다 */
const SNAPSHOT_SCHOOL_BOARDS = new Set(['status', 'cpt-opt', 'visa', 'green-card', 'job-review'])

async function enrichCommunityPostAuthor(
  post: CommunityPost,
  options?: { persist?: boolean; cachedProfile?: boolean },
): Promise<CommunityPost> {
  // 질문·자유 익명 글은 그대로 (닉네임을 공개한 글만 다른 게시판처럼 프로필·배지를 붙인다)
  if (isAnonymousBoard(post.categoryId) && post.showNickname !== true) return post
  // 게스트 글(계정 미연결)은 조회할 프로필이 없다.
  if (!post.authorUid) return post

  const uid = post.authorUid
  const profile = options?.cachedProfile
    ? await listProfileCache.get(uid, () => getSupabaseProfile(uid))
    : await getSupabaseProfile(uid)
  // 탈퇴한 회원: 사진·배지 없이 (이름은 응답 직전에 보는 언어로 "탈퇴한 회원" — localize.server.ts)
  if (post.authorDeleted || profile?.status === 'deleted') {
    return { ...post, ...DELETED_AUTHOR_FIELDS }
  }
  // 지금 프로필 닉네임 (이메일형·이메일 아이디는 제외 — 표시하지 않는다)
  const profileNickname = sanitizeCommunityNickname(
    profile?.nickname,
    typeof profile?.email === 'string' ? profile.email : post.authorEmail,
  )
  const profilePhoto =
    typeof profile?.photoURL === 'string' && profile.photoURL.trim()
      ? profile.photoURL.trim()
      : null

  const storedNickname = post.authorNickname?.trim() || null
  const storedPhoto = post.authorPhotoURL?.trim() || null
  const safeStoredPhoto =
    storedPhoto && !storedPhoto.startsWith('blob:') ? storedPhoto : null

  // 목록·상세 모두 지금 프로필 닉네임·사진을 우선 사용 (바꾸면 예전 글에도 바로 보인다). 없으면 글에 저장된 값
  const authorNickname = profileNickname || storedNickname
  const authorPhotoURL = profilePhoto || safeStoredPhoto

  if (
    options?.persist !== false &&
    (authorNickname !== storedNickname || authorPhotoURL !== storedPhoto)
  ) {
    try {
      await saveStoredCommunityPost({ ...post, authorNickname, authorPhotoURL })
    } catch {
      // 표시만 보강
    }
  }

  return {
    ...post,
    authorNickname,
    authorPhotoURL,
    ...authorBadgeFields(post, profile),
  }
}

/**
 * 작성자 인증 배지 (응답에만 붙이고 저장하지 않는다) — 인증되는 즉시 예전 글에도 보이게 프로필에서 읽는다.
 * 학교는 대표 학교, 후기 게시판만 글쓴 시점의 학교. 인스타그램은 아이디 없이 인증 여부만.
 */
export function authorBadgeFields(
  post: Pick<CommunityPost, 'categoryId' | 'authorSchoolId' | 'authorSchoolName'>,
  profile: SupabaseProfileRecord | null,
) {
  const liveSchool =
    profile?.schoolEmailVerified && profile.verifiedSchoolName?.trim()
      ? { id: profile.verifiedSchoolId?.trim() || null, name: profile.verifiedSchoolName.trim() }
      : null
  const school =
    SNAPSHOT_SCHOOL_BOARDS.has(post.categoryId) || !liveSchool
      ? { id: post.authorSchoolId, name: post.authorSchoolName }
      : liveSchool
  return {
    authorSchoolId: school.id,
    authorSchoolName: school.name,
    authorWorkplaceVerified: profile?.workplaceStatus === 'approved',
    authorInstagramVerified: Boolean(profile?.instagramVerified),
    authorParent: profile?.accountType === 'parent',
  }
}

export async function getStoredCommunityPost(
  id: string,
): Promise<CommunityPost | null> {
  if (!isCommunityStorageConfigured()) return null
  const postId = String(id || '').trim()
  if (!postId) return null
  const bucket = await resolveBucket()
  const post = await fetchPostJson(bucket, objectPath(postId))
  if (!post) return null
  // normalize 실패 시 빈 타임라인으로 storage를 덮어쓰지 않도록 조회만 보강
  return enrichCommunityPostAuthor(post, { persist: false })
}

/** 면접/취업 · 비자 글 연락 경로 (비공개 필드). 작성자 본인 조회에만 붙여서 내보낼 것 */
export async function getStoredJobReviewSource(
  id: string,
): Promise<{ source: JobReviewSourceId | null; orgId: string | null }> {
  const empty = { source: null, orgId: null }
  if (!isCommunityStorageConfigured()) return empty
  const postId = String(id || '').trim()
  if (!postId) return empty
  const bucket = await resolveBucket()
  const raw = await fetchRawPostJson(bucket, objectPath(postId))
  if (!raw) return empty
  return normalizeStoredContactSource(raw.jobReviewSource, raw.jobReviewSourceOrgId)
}

/** 후기 증빙 (admin-only `proof`) of one post, or null. Server-side only — never send `refs` to a client. */
export async function getStoredReviewProof(id: string): Promise<StoredReviewProof | null> {
  if (!isCommunityStorageConfigured()) return null
  const postId = String(id || '').trim()
  if (!postId) return null
  const bucket = await resolveBucket()
  const raw = await fetchRawPostJson(bucket, objectPath(postId))
  return raw ? normalizeStoredReviewProof(raw.proof) : null
}

/**
 * Posts (fresh from Storage) whose proof is in `status`, newest first — for the ERP's Review proofs page.
 * Reads every post JSON once (the same cost as a fresh list).
 */
export async function listStoredPostsWithProof(
  status: StoredReviewProof['status'] = 'pending',
): Promise<{ post: CommunityPost; proof: StoredReviewProof }[]> {
  const posts = await listAllStoredCommunityPosts({ fresh: true })
  const candidates = posts.filter((post) => isReviewProofBoard(post.categoryId))
  const bucket = await resolveBucket()
  const out: { post: CommunityPost; proof: StoredReviewProof }[] = []
  for (let i = 0; i < candidates.length; i += 25) {
    const chunk = candidates.slice(i, i + 25)
    const raws = await Promise.all(chunk.map((post) => fetchRawPostJson(bucket, objectPath(post.id))))
    chunk.forEach((post, k) => {
      const proof = normalizeStoredReviewProof(raws[k]?.proof)
      if (proof && proof.status === status) out.push({ post, proof })
    })
  }
  return out.sort((a, b) => b.proof.submittedAt - a.proof.submittedAt || b.post.createdAt - a.post.createdAt)
}

export async function saveStoredCommunityPost(
  post: CommunityPost,
  /** CommunityPost 밖에 저장하는 관리자용 필드 (예: 새 글의 jobReviewSource) */
  adminFields?: Partial<Record<(typeof ADMIN_ONLY_POST_KEYS)[number], unknown>>,
): Promise<CommunityPost> {
  if (!isCommunityStorageConfigured()) {
    throw new ApiMessageError(
      'Supabase is not configured. Check NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.',
      'common.supabaseNotConfiguredDetail',
    )
  }

  const bucket = await resolveBucket()
  const existingRaw = await fetchRawPostJson(bucket, objectPath(post.id))
  const adminOnly: Record<string, unknown> = {}
  for (const key of ADMIN_ONLY_POST_KEYS) {
    if (existingRaw && key in existingRaw) adminOnly[key] = existingRaw[key]
  }
  // Derived on read (proofVerified from `proof`; proofStatus is author-only) — never stored
  const { proofVerified: _proofVerified, proofStatus: _proofStatus, ...stored } = post
  void _proofVerified
  void _proofStatus
  const body = Buffer.from(
    JSON.stringify({ ...stored, ...adminOnly, ...adminFields }),
    'utf8',
  )
  const res = await storageFetch(
    `/storage/v1/object/${bucket}/${objectPath(post.id)}`,
    {
      method: 'POST',
      headers: {
        ...storageHeaders('application/json'),
        'x-upsert': 'true',
      },
      body,
    },
  )

  if (!res?.ok) {
    const payload = (await res?.json().catch(() => null)) as
      | { message?: string; error?: string }
      | null
    const detail = payload?.message || payload?.error
    if (detail) throw new Error(detail)
    throw new ApiMessageError('Post save failed', 'community.saveFailedRetry')
  }

  invalidateAllPosts()
  return post
}

export async function incrementStoredCommunityViewCount(
  id: string,
): Promise<CommunityPost | null> {
  if (!isCommunityStorageConfigured()) return null
  const postId = String(id || '').trim()
  if (!postId) return null
  const bucket = await resolveBucket()
  // normalize 없이 raw JSON만 패치해 타임라인 등 필드가 조회 과정에서 지워지지 않게 함
  const raw = await fetchRawPostJson(bucket, objectPath(postId))
  if (!raw) return null
  if (raw.status === 'closed') return null
  const nextView = Math.max(0, Math.floor(Number(raw.viewCount) || 0)) + 1
  const ok = await writeRawPostJson(bucket, postId, {
    ...raw,
    viewCount: nextView,
  })
  if (!ok) return null
  patchCachedPost(postId, { viewCount: nextView })
  return normalizeCommunityPost({ ...raw, viewCount: nextView })
}

export async function setStoredCommunityBeenThereCount(
  id: string,
  count: number,
): Promise<CommunityPost | null> {
  if (!isCommunityStorageConfigured()) return null
  const postId = String(id || '').trim()
  if (!postId) return null
  const bucket = await resolveBucket()
  const raw = await fetchRawPostJson(bucket, objectPath(postId))
  if (!raw) return null
  const beenThereCount = Math.max(0, Math.floor(count))
  const ok = await writeRawPostJson(bucket, postId, {
    ...raw,
    beenThereCount,
  })
  if (!ok) return null
  patchCachedPost(postId, { beenThereCount })
  return normalizeCommunityPost({ ...raw, beenThereCount })
}

/**
 * Patches the stored JSON of one post without normalizing (keeps admin-only and unknown fields).
 * Used for moderation (hide/restore) and account deletion (anonymize the author). Returns false when missing.
 */
export async function patchStoredCommunityPost(
  id: string,
  patch: Record<string, unknown>,
): Promise<boolean> {
  if (!isCommunityStorageConfigured()) return false
  const postId = String(id || '').trim()
  if (!postId) return false
  const bucket = await resolveBucket()
  const raw = await fetchRawPostJson(bucket, objectPath(postId))
  if (!raw) return false
  const ok = await writeRawPostJson(bucket, postId, { ...raw, ...patch })
  if (ok) invalidateAllPosts()
  return ok
}

/** 직장 인증 대기 보류 글 전부 (작성자 지정 시 그 사람 것만), Storage에서 새로 읽는다 — src/lib/community/heldPosts.server.ts */
export async function listStoredHeldPosts(authorUid?: string): Promise<CommunityPost[]> {
  const uid = String(authorUid || '').trim()
  const posts = await listAllStoredCommunityPosts({ fresh: true })
  return posts.filter((post) => isHeldPost(post) && (!uid || post.authorUid === uid))
}

/** Every stored post id (open and closed), fresh from Storage. For account deletion. */
export async function listAllStoredCommunityPostIds(): Promise<string[]> {
  const posts = await listAllStoredCommunityPosts({ fresh: true })
  return posts.map((post) => post.id)
}

export async function deleteStoredCommunityPost(id: string): Promise<boolean> {
  if (!isCommunityStorageConfigured()) {
    throw new ApiMessageError(
      'Supabase is not configured. Check NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.',
      'common.supabaseNotConfiguredDetail',
    )
  }
  const postId = String(id || '').trim()
  if (!postId) return false

  const bucket = await resolveBucket()
  const res = await storageFetch(
    `/storage/v1/object/${bucket}/${objectPath(postId)}`,
    {
      method: 'DELETE',
      headers: storageHeaders(),
    },
  )
  if (!res) return false
  if (res.status === 404 || res.ok) invalidateAllPosts()
  if (res.status === 404) return true
  return res.ok
}
