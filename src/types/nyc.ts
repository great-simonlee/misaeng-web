import type { ProxyAuthor } from '@lib/community/proxyAuthor'
import type { Locale } from '@lib/i18n/locales'
import type { ContentI18n, TranslationFields } from '@lib/translations/content'
import type { CityId } from '@lib/constants/cities'
import type { InstagramVerificationState } from '@lib/verification/instagram'
import type { VerifiedSchoolEntry } from '@lib/verification/verifiedSchools'

export type PostStatus = 'open' | 'closed'

/**
 * Moderation state of a community post or comment (src/lib/community/moderation.ts).
 * hidden: true → nobody but the author and the team sees it (auto-hidden at 3 distinct reporters, or by the ERP).
 * The ERP restores it with hidden: false (restoredAt/restoredBy).
 */
export type ContentModeration = {
  hidden: boolean
  /** reports = auto-hidden at AUTO_HIDE_REPORTERS, admin = the team (ERP), legal = a company takedown request (12-15) */
  reason: 'reports' | 'admin' | 'legal'
  at: number
  reportCount?: number | null
  restoredAt?: number | null
  restoredBy?: string | null
  /** ERP "remove" (12-15): hidden for good, never auto-restored */
  removed?: boolean
  /** legal: the takedown request that hid it */
  takedownId?: string | null
  /** ERP "edit request" (12-15): the author was asked to edit; editedAt = the author saved an edit afterwards */
  editRequest?: { at: number; reason?: string | null; note?: string | null; by?: string | null; editedAt?: number | null } | null
}

/** 면접/취업 · 비자 글: 연락 경로. ERP에서 관리하는 옵션 id 또는 'student-org' (@lib/community/contactSources) */
export type JobReviewSourceId = string

/** 면접/취업 후기: 최종 결과 (JOB_REVIEW_OUTCOMES) */
export type JobReviewOutcomeId = 'offer' | 'rejected' | 'in-progress' | 'withdrew'

/** 유닛(아파트) 타입 */
export type HousingUnitType =
  | 'studio'
  | '1b1b'
  | '2b1b'
  | '2b2b'
  | '3b1b'
  | '3b2b'
  | '4-plus'

/** ERP ROOM_TYPES와 정렬된 룸 타입 */
export type HousingRoomType =
  | 'master-w-bath'
  | 'master-wo-bath'
  | 'regular-bedroom'
  | 'flexroom'
  | 'entire'
  | 'studio'
  /** Agent listings only: a room that is none of the above */
  | 'other'

/** ERP unit.promotions[] 항목 */
export type HousingUnitPromotion = {
  hasOP?: boolean
  opMonths?: number
  opBasis?: 'gross' | 'net'
  opOrFree?: boolean
  opOrFreeFreeMonth?: number
  freeMonth?: number
  leaseTerm?: number
  rentCredit?: number
}

/** ERP partWall 옵션 (Curtain only = ERP 'Curtain' 별칭) */
export type HousingPartWall =
  | 'Full wall'
  | 'Regular wall'
  | 'Curtain only'

/** ERP properties 문서 — 공개용 건물 정보 */
export interface HousingProperty {
  address: string
  displayedAddress?: string | null
  buildingName?: string | null
  area: string
  zipcode?: string | null
  latitude?: number | null
  longitude?: number | null
  subway: string[]
  amenities: string[]
  appliances: string[]
  includedUtility?: string[]
  /** 복수 선택 가능. Full/Regular = 플렉스 벽 가능 */
  partWall?: HousingPartWall[] | null
  amenityFee?: {
    type: 'optional' | 'mandatory'
    /** null = unknown, 0 = free, greater than 0 = paid */
    amount: number | null
    period: 'monthly' | 'yearly'
    per?: 'person' | 'unit'
  } | null
  incomeRequirements?: {
    personalIncome?: string
    personalGuarantor?: string
    /** false = no guarantor companies (agent listings); absent = accepted (staff listings) */
    guarantorCompany?: boolean
  } | null
  latestMoveInAllowedDays?: number | null
}

/** Unit-level features set in the ERP (What to Post ⚙). Absent = derive from building text */
export type HousingUnitFeatures = {
  /** In-unit washer/dryer (both) */
  washerDryer: boolean
  /** In-unit washer alone (ERP layout groups). Absent = only washerDryer is known */
  washer?: boolean
  /** In-unit dryer alone (ERP layout groups). Absent = only washerDryer is known */
  dryer?: boolean
  /** Private outdoor space. 'outdoor' = outdoor space of unspecified kind */
  outdoor: 'none' | 'balcony' | 'terrace' | 'patio' | 'outdoor'
  /** inherit = building partWall setting */
  flexWall: 'inherit' | 'allowed' | 'not_allowed'
}

/** ERP units 문서 — 호수·가격·룸 분할 */
export interface HousingUnit {
  unitNumber?: string | null
  bedrooms: number
  bathrooms: number
  /** 그로스 월세 */
  price: number
  /** 넷 월세. 그로스와 같으면 생략 */
  netPrice?: number | null
  availableDate?: string | null
  available: boolean
  rooms: HousingRoom[]
  promotions: HousingUnitPromotion[]
  images: string[]
  /** ERP에서 업로드한 유닛 전체 레이아웃 (없으면 null). layoutImages[0]과 같다 */
  layoutImage?: string | null
  /** 유닛 평면도 1–2장 (레이아웃 그룹 자동 업로드). 예전 데이터는 layoutImage 하나만 있다 */
  layoutImages?: string[]
  /** 룸 타입별 레이아웃 이미지 URL */
  roomLayouts?: Partial<Record<HousingRoomType, string>>
  youtubeUrl?: string | null
  /** 우리 스토리지(Supabase)의 유닛 영상 (ERP, owner 12-23). 있으면 유튜브보다 먼저 보여준다 */
  video?: HousingUnitVideo | null
  /**
   * 같은 레이아웃 그룹의 다른 유닛 사진·영상 (ERP, owner 12-09). 자기 사진이 없을 때만 있다.
   * 앱·웹은 "같은 레이아웃 유닛 사진"으로만 표시하고 어느 유닛인지는 보여주지 않는다
   */
  sharedMedia?: HousingSharedMedia | null
  listingUrl?: string | null
  /** 업로드 시 스냅샷 (없으면 beds/baths에서 파생) */
  unitType?: HousingUnitType | null
  /** Unit options from the ERP; filters use these first when present */
  features?: HousingUnitFeatures | null
  /**
   * ERP clients "Waiting for Roommate" on this unit who agreed to be shown (owner 2026-12-23). Only the count is public;
   * their profiles come from GET /api/housing/{id}/waiting-roommates (signed-in members, private storage).
   */
  waitingRoommateCount?: number
}

/** 같은 레이아웃 유닛에서 빌려 온 사진·영상 */
export interface HousingSharedMedia {
  images: string[]
  youtubeUrl: string | null
  video?: HousingUnitVideo | null
}

/** 유닛 영상 — MP4 (H.264/AAC, 긴 변 1280) + 첫 프레임 포스터 JPEG */
export interface HousingUnitVideo {
  url: string
  posterUrl: string | null
  width: number | null
  height: number | null
  /** 초 */
  duration: number | null
}

/** ERP units.rooms[] 원소 */
export interface HousingRoom {
  type: HousingRoomType
  price: number
  /** 룸 넷 월세. 그로스와 같으면 생략 */
  netPrice?: number | null
}

/** 하우징 혜택/조건 태그 */
export type HousingPerkId =
  | 'roommate-waiting'
  | 'no-broker-fee'
  | 'no-guarantor'
  | 'free-credit'
  | 'washer-dryer'
  | 'terrace'
  | 'gym'
  | 'pool'
  | 'wall-ok'
  | 'rooftop'
  | 'bbq-grill'
  | 'work-study'
  | 'doorman-24h'
  | 'package-storage'
  | 'mail-room'
  | 'sauna'

/** 무료 크레딧 세부 (카드 배지용) — 필터는 free-credit 하나로 묶음 */
export type HousingCreditOffer =
  | { kind: 'months-free'; months: number }
  | { kind: 'dollar-credit'; amount: number }

/** 룸메이트 대기중 — 현재 거주/확정 성별 인원 */
export type HousingRoommateComposition = {
  male: number
  female: number
}

/** 기다리는 룸메이트의 희망 룸 (복수 선택) */
export type HousingRoommateRoomPreference =
  | 'master-w-bath'
  | 'master-wo-bath'
  | 'regular-bedroom'
  | 'flexroom'
  | 'entire'
  | 'studio'
  | 'any'

export type HousingRoommateGender = 'male' | 'female'

/** 학생(학교) 또는 직장인 */
export type HousingRoommateAffiliation =
  | { kind: 'student'; school: string }
  | { kind: 'professional' }

/** 기다리는 룸메이트 개인 프로필 */
export type HousingRoommateProfile = {
  id: string
  gender: HousingRoommateGender
  affiliation: HousingRoommateAffiliation
  preferredRoomTypes: HousingRoommateRoomPreference[]
  intro: string
}

/** 유닛 단위 기다리는 룸메이트 정보 (룸 옵션 선택과 무관) */
export type HousingRoommateWaiting = {
  profiles: HousingRoommateProfile[]
}

/**
 * Misaeng 공개 리스팅 — ERP Property + Unit 스냅샷
 * Supabase 업로드 계약: property + unit + roommateWaiting + sourcePropertyId/sourceUnitId
 */
export interface HousingListing extends TranslationFields {
  id: string
  /** 도시 전용 매물. 없으면 NYC 레거시 */
  city: CityId | null
  property: HousingProperty
  unit: HousingUnit
  description: string
  roommateWaiting: HousingRoommateWaiting | null
  contactEmail: string
  sourcePropertyId?: string | null
  sourceUnitId?: string | null
  authorUid: string
  authorEmail: string
  authorSchoolId: string | null
  authorSchoolName: string | null
  createdAt: number
  updatedAt: number
  status: PostStatus
  /** 보는 언어로 바꾼 결과 (API 응답에만 있음, src/lib/translations) */
  i18n?: ContentI18n
  /**
   * NY 광고 표시 (19 NYCRR 175.25): 누가 중개하는지 — 브로커리지, 담당 에이전트 이름·면허 종류, 연락처.
   * Misaeng 자체(ERP) 매물은 ERP 담당 에이전트 + misaeng_settings 'brokerage'(Fact Real Estate), 에이전트 매물은 승인된 면허.
   */
  listedBy?: HousingListedBy | null
  /** 세입자가 내는 비용 (NYC FARE Act). brokerFee 0 = 중개 수수료 없음 */
  tenantFees?: { brokerFee: number } | null
  /** 에이전트 매물 (src/lib/agents/listings.server.ts): misaeng_listings id, Premium, 만료 */
  agentListing?: {
    id: string
    premium: boolean
    expiresAt: string
    period: string
    /** 본인 매물 상세에만 (GET /api/housing/agent-<id> 를 소유자가 열 때): live | expired | rented | removed */
    status?: 'live' | 'expired' | 'rented' | 'removed'
    mine?: boolean
  } | null
}

export type HousingListedBy = {
  brokerage: string
  agentName: string | null
  licenseType: string | null
  /** "Licensed Real Estate Salesperson" 등 */
  licenseLabel: string | null
  phone: string | null
  email: string | null
  /** 에이전트 프로필 사진 (공개, 에이전트 매물만). Misaeng 자체(ERP) 매물은 null */
  photoUrl: string | null
  responsibleBroker?: string | null
  officeAddress?: string | null
  source: 'agent' | 'misaeng'
}

/** @deprecated HousingListing 사용 */
export type HousingPost = HousingListing

export type HousingListingInput = Omit<
  HousingListing,
  | 'id'
  | 'authorUid'
  | 'authorEmail'
  | 'authorSchoolId'
  | 'authorSchoolName'
  | 'createdAt'
  | 'updatedAt'
  | 'status'
>

/** @deprecated HousingListingInput 사용 */
export type HousingPostInput = HousingListingInput

/** 룸메이트·서블렛 구하는 유형 (레거시 'roommate'는 has-room으로 정규화) */
export type RoommateLookingFor =
  | 'has-room'
  | 'together'
  | 'room'
  | 'sublet'

export interface RoommatePost {
  id: string
  title: string
  description: string
  neighborhood: string
  budgetMax: number
  moveInDate: string
  lookingFor: RoommateLookingFor
  contactEmail: string
  /** 매물/프로필 사진 URL (없으면 빈 배열) */
  images: string[]
  /** 유튜브 소개 영상 URL (없으면 null) */
  youtubeUrl: string | null
  authorUid: string
  authorEmail: string
  authorSchoolId: string | null
  authorSchoolName: string | null
  createdAt: number
  updatedAt: number
  status: PostStatus
}

export type RoommatePostInput = Omit<
  RoommatePost,
  | 'id'
  | 'authorUid'
  | 'authorEmail'
  | 'authorSchoolId'
  | 'authorSchoolName'
  | 'createdAt'
  | 'updatedAt'
  | 'status'
>

export type CommunityBoardId =
  | 'events'
  | 'food'
  | 'marketplace'
  | 'status'
  | 'cpt-opt'
  | 'visa'
  | 'job-review'
  | 'green-card'
  | 'anonymous'
  | 'feed'
  | 'roommate'

/** 익명 글·댓글에 보이는 배지 종류 (학생 = 학교 인증, 직장인 인증, 학부모, professional = 직장 미인증 직장인 — 12-24) */
export type AnonBadgeKind = 'student' | 'workplace' | 'parent' | 'professional'

export interface CommunityPost extends TranslationFields {
  id: string
  categoryId: CommunityBoardId
  /** 도시 전용 글은 필수. status는 필터용 도시, job-review는 null */
  city: CityId | null
  title: string
  /** 목록 카드용 플레인 텍스트 요약 */
  description: string
  /** TipTap HTML 본문 */
  contentHtml: string
  location: string
  detail: string
  authorUid: string
  authorEmail: string
  /** 질문·자유(anonymous 보드): 글쓴이가 닉네임을 보이기로 했을 때 true. 없거나 false = 익명 (예전 글 전부) */
  showNickname?: boolean
  /**
   * 질문·자유 feed (owner 2026-12-10): posts written in the feed always show the author's nickname. Posts from before
   * keep showNickname as written (mostly anonymous) and have no showAuthor.
   */
  showAuthor?: boolean
  /** 질문·자유: community space of the post (src/lib/community/space.ts). Missing = 'ko' (posts before the split) */
  space?: 'ko' | 'vi' | 'cn' | 'tw' | 'ja' | 'th' | 'global'
  /**
   * 면접·취업 / 비자 후기 (owner 2026-12-15): the author's community space when the review was written. Missing on
   * older reviews (the author's current community counts then). Reviews of another community are Premium
   * (src/lib/community/reviewSpaceLock.ts). Never sent for locked reviews.
   */
  authorSpace?: 'ko' | 'vi' | 'cn' | 'tw' | 'ja' | 'th' | 'global'
  /** 질문·자유 feed poll (src/lib/community/poll.ts): fixed once created; votes live in Postgres */
  poll?: import('@lib/community/poll').StoredPoll | null
  /** 질문·자유 feed attachment (src/lib/community/attachment.ts): stored { kind, id }; reads expand it to a snapshot */
  attachment?: import('@lib/community/attachment').StoredAttachment | import('@lib/community/attachment').AttachmentView | null
  /** "피드에도 공유" (owner 12-10): on a 맛집 / 중고거래 / 면접 / 비자 post, the feed post made for it (one per post) */
  sharedFeedPostId?: string | null
  /** "피드에도 공유": on the feed post, the original it shares (its attachment is { kind: 'post', id }) */
  sharedFromPostId?: string | null
  /** Seed / test post (owner 12-11): marks posts to clean up later (scripts/feed-translation-seed.mjs). No behaviour */
  testData?: boolean
  /** Seed copy (scripts/feed-translation-seed.mjs): the post this translated copy was made from (one per space) */
  seedCopyOf?: string | null
  /** 질문·자유 feed question (owner 12-10): the author can adopt one top-level answer (src/lib/community/answers.ts) */
  isQuestion?: boolean
  /** Adopted answer (comment id) of a question; null / missing = unresolved */
  adoptedCommentId?: string | null
  /** When the answer was adopted (ms). Undo is allowed for ADOPT_UNDO_MS */
  adoptedAt?: number | null
  /** 중고거래: 가격 (달러, 0 = 나눔), 카테고리, 거래 상태 (src/lib/community/marketplace.ts) */
  price?: number | null
  marketCategory?: string | null
  marketStatus?: 'selling' | 'reserved' | 'sold' | null
  /** 중고거래: 받는 결제 방법 (cash, zelle, venmo, other) */
  marketPayments?: string[] | null
  /** 프로필 닉네임 (작성 시점 스냅샷) */
  authorNickname: string | null
  /** 응답에만: 닉네임이 없어 이메일 아이디로 채운 임시 이름 (localize.server.ts) */
  authorNicknameTemporary?: boolean
  /** 프로필 사진 URL (작성 시점 스냅샷) */
  authorPhotoURL: string | null
  authorSchoolId: string | null
  authorSchoolName: string | null
  /** 작성자 직장인 인증 (응답에만 있음 — 프로필에서 바로 읽어 붙임) */
  authorWorkplaceVerified?: boolean
  /** 작성자가 직장 인증 전인 직장인 계정 → 회색 "직장 미인증" (응답에만, owner 12-24) */
  authorWorkplaceUnverified?: boolean
  /** 작성자가 학교 인증 전인 학생 계정 → 회색 "학교 미인증" (응답에만, owner 12-24) */
  authorSchoolUnverified?: boolean
  /** 작성자 인스타그램 인증 (응답에만 있음, 아이디는 내보내지 않음) */
  authorInstagramVerified?: boolean
  /** 작성자 학부모 계정 (응답에만 있음 — 프로필에서 바로 읽어 붙임) */
  authorParent?: boolean
  /** The author deleted their account: shown as "Deleted user" without photo or badges (src/lib/account) */
  authorDeleted?: boolean
  /**
   * 질문·자유 익명 글: 작성 시점 배지 종류 스냅샷 (학생 / 직장인 인증 / 학부모). 학교 이름·닉네임은 절대 없음.
   * 1.0.7 이전 익명 글에는 없다 (그대로 완전 익명).
   */
  anonBadgeKind?: AnonBadgeKind | null
  /**
   * 직장 인증 대기 중에 쓴 글: 작성자에게만 보이고 목록·검색·알림·포인트에서 빠진다. 승인되면 false + 공개 시각으로
   * createdAt을 바꾼다 (src/lib/community/heldPosts.server.ts)
   */
  pendingApproval?: boolean
  /** 보류 글을 공개한 시각 (ms) */
  publishedAt?: number | null
  /**
   * Interview / visa reviews: when a NEW step was last added (ms). 최신순 orders by this, else createdAt — fixing a typo
   * or a field (updatedAt) no longer moves the review to the top (owner 12-04).
   */
  timelineBumpedAt?: number | null
  /** 직장 인증이 거절된 시각 (ms) — 보류 글은 30일 뒤 삭제 */
  heldRejectedAt?: number | null
  createdAt: number
  updatedAt: number
  status: PostStatus
  /** Reports / ERP moderation. Absent = visible */
  moderation?: ContentModeration | null
  /** 상세 조회 수 */
  viewCount: number
  /** 추천 수 (목록 카드용) */
  recommendCount: number
  /** 피드 목록만: 보는 사람이 ♡ 를 눌렀는지 */
  recommendedByMe?: boolean
  /** 댓글 수 (목록 카드용) */
  commentCount: number
  /** 피드: 저장한 사람 수 / 공유한 사람 수 (src/lib/community/feedCounts.server.ts; 없으면 아직 집계 안 됨) */
  saveCount?: number
  shareCount?: number
  /** 맛집 보드: 나도 가봤어요 수 */
  beenThereCount: number
  /** 목록 썸네일 (맛집 등) */
  thumbnailUrl: string | null
  /** 맛집: 방문 인원 */
  partySize: number | null
  /** 맛집: 총 지출(USD) */
  totalSpend: number | null
  /** 맛집: 총 금액에 팁 포함 여부 */
  tipIncluded: boolean | null
  /** 맛집: 웨이팅 시간(분). 0 = 없음 */
  waitMinutes: number | null
  /** 맛집: 맛집 | 가성비 | 느좋 | 카공 */
  foodCategory: FoodCategoryId | null
  /** 맛집: 카테고리 1~2개 (첫 번째 = foodCategory). 1.0.7 이전 글에는 없음 */
  foodCategories?: FoodCategoryId[]
  /** 맛집: 'photos' = 새 형식 (음식 사진 묶음 + 분위기 사진 + 후기 하나). 없으면 예전 메뉴 형식. 수정해도 바뀌지 않음 */
  foodLayout?: 'photos'
  /** 맛집: 메뉴 사진 + 이름 + 한 줄 평 */
  menuItems: FoodMenuItem[]
  /** 맛집: 가게 내부·분위기 등 추가 사진 */
  galleryPhotos: FoodGalleryPhoto[]
  /** 맛집: Google/지도 place id */
  placeId: string | null
  /** 맛집: 지도에서 고른 상호명 */
  placeName: string | null
  /** 맛집: 위도 */
  latitude: number | null
  /** 맛집: 경도 */
  longitude: number | null
  /** CPT/OPT: 신청 유형 */
  cptOptType: CptOptTypeId | null
  /** CPT/OPT: 날짜별 준비·제출·결과 타임라인 */
  cptOptTimeline: CptOptTimelineEntry[]
  /** CPT/OPT: 조심해야 할 점 */
  cptOptTips: string | null
  /** 취업 후기: 지원 유형 */
  jobReviewType: JobReviewTypeId | null
  /** 취업 후기: 단계별 타임라인 */
  jobReviewTimeline: JobReviewTimelineEntry[]
  /** 취업 후기: 다음 지원자에게 (레거시 plain) */
  jobReviewTips: string | null
  /** 취업 후기: 업계 (테크, 금융 등) */
  jobReviewIndustry: string | null
  /** 면접/취업 후기 → companies/index.json 회사 id. 없으면 location 텍스트만 있음 */
  companyId?: string | null
  /**
   * 면접/취업 · 비자 글: 어떻게 연락이 닿았는지 (비공개). 작성자 본인이 단건 조회할 때만 채워지고
   * 목록·다른 사람 조회에는 없음. storage에는 항상 저장됨 (Misaeng ERP Web에서 관리)
   */
  jobReviewSource?: JobReviewSourceId | null
  /** 연락 경로가 student-org일 때 학생회 옵션 id. jobReviewSource와 같은 규칙으로 비공개 */
  jobReviewSourceOrgId?: string | null
  /** 면접/취업 후기: 최종 결과 (공개) */
  jobReviewOutcome?: JobReviewOutcomeId | null
  /**
   * 면접/취업 후기: 후배들의 커리어 질문(글로 답장, 7일 안)을 받는지. 작성자가 글쓰기 마지막 단계에서 고른다.
   * 없거나 null이면 받는다 (기본값 = 받기, 이 설정 전에 쓴 후기도 그대로 받음)
   */
  jobReviewQuestionsOpen?: boolean | null
  /** 면접/취업 후기: 이 후기에서 커피챗(30분) 신청을 받는지. 없거나 null이면 받는다 (멘토 등록은 따로 필요) */
  jobReviewCoffeeChatOpen?: boolean | null
  /**
   * 면접/취업 후기: 글쓰기 마지막 단계에서 질문·커피챗 중 하나라도 켜고 등록 = 멘토 동의 (그 버전). 자동 멘토 등록의 근거
   * (src/lib/points/coffeeChatMentors.server.ts syncAutoMentor). 둘 다 끄면 null
   */
  jobReviewMentorConsent?: string | null
  /** 룸메이트/서블렛: 구하는 유형 */
  roommateLookingFor: RoommateLookingFor | null
  /** 룸메이트/서블렛: 월 예산·월세 (USD) */
  roommateBudgetMax: number | null
  /** 룸메이트/서블렛: 입주 시작일 (YYYY-MM-DD) */
  roommateMoveInDate: string | null
  /** 룸메이트/서블렛: 입주·서블렛 종료일 (YYYY-MM-DD) */
  roommateMoveOutDate: string | null
  /**
   * 룸메이트/서블렛: 글쓴이 MBTI (owner 2026-12-23) — 글쓰기 화면에서 프로필 MBTI로 채워져 확인·변경·삭제.
   * 글에 따로 저장 (나중에 프로필을 바꿔도 글을 수정하기 전까지 그대로). 이 기능 전의 글은 없음 → 아무것도 안 보임
   */
  roommateMbti?: string | null
  /** 룸메이트/서블렛: 포인트로 상단 노출 중이면 끝나는 시각 (ISO, 목록 응답에만 있음) */
  boostedUntil?: string | null
  /**
   * 비회원(게스트) 작성 정보. 가입 없이 남긴 취업 후기에만 존재.
   * email·linkedinUrl은 비공개 — 공개 API 응답에서는 빈 문자열로 내려간다.
   * 계정에 연결되면 authorUid가 채워지고 linkedUid/linkedAt이 기록된다.
   */
  guestAuthor: CommunityGuestAuthor | null
  /** 팀이 대신 올린 후기 (ERP). 계정 없는 작성자 — 커피챗·커리어 질문 불가 (@lib/community/proxyAuthor) */
  proxyAuthor?: ProxyAuthor | null
  /** 보는 언어로 바꾼 결과 (API 응답에만 있음, src/lib/translations) */
  i18n?: ContentI18n
}

/** 가입 없이 글을 남긴 작성자 연락처·연결 상태 */
export interface CommunityGuestAuthor {
  /** 게시용 닉네임 (공개) */
  nickname: string
  /** 기프트카드 발송·계정 연결용 (비공개) */
  email: string
  /** 실제 재직 확인용 LinkedIn 프로필 (비공개) */
  linkedinUrl: string
  /** 후배들의 커피챗 요청을 받아도 괜찮은지 */
  coffeeChatOk: boolean
  /** 작성 시 동의한 커뮤니티 작성 안내 버전 */
  guidelinesVersion: string | null
  /** 연결된 계정 uid (연결 전 null) */
  linkedUid: string | null
  linkedAt: number | null
  /** self = 웹에서 본인이 가입·연결, admin = ERP에서 운영자가 연결 */
  linkedBy: 'self' | 'admin' | null
  /** ERP에서 연결한 운영자 이메일 */
  linkedByEmail: string | null
}

/** CPT / OPT / STEM OPT / 비자 / 영주권 */
export type CptOptTypeId =
  | 'cpt'
  | 'opt'
  | 'stem-opt'
  | 'visa'
  | 'green-card'

/** CPT·OPT·비자·영주권 진행 단계 (날짜별) */
export interface CptOptTimelineEntry {
  id: string
  /** YYYY-MM-DD 또는 자유 입력 */
  date: string
  /** 단계 이름 (앱 단계형 입력). 없으면 예전 글 */
  stageLabel?: string
  /** 뭘 준비했는지 */
  prepared: string
  /** 어떻게 제출했는지 */
  submitted: string
  /** 결과를 어떻게 받았는지 */
  resultReceived: string
  /** 다음 스텝 */
  nextStep: string
  /** 단계별 후기 (리치 텍스트) */
  stageReviewHtml: string
}

/** 취업 후기 지원 유형 */
export type JobReviewTypeId =
  | 'intern'
  | 'new-grad'
  | 'experienced'
  | 'job-change'
  | 'contract'

/** 취업 후기 단계별 기록 */
export interface JobReviewTimelineEntry {
  id: string
  /** YYYY-MM-DD */
  date: string
  /** 단계 (서류, OA, Phone, Onsite 등) */
  stageLabel: string
  /** 지원 경로 (LinkedIn, Handshake, Referral 등) */
  platform: string
  /** 제출 서류 */
  documentsSubmitted: string
  /** 인터뷰 차수 */
  interviewRound: string
  /** 단계별 후기 (리치 텍스트) */
  stageReviewHtml: string
  /** 결과 (Pass, Reject, Offer 등) */
  outcome: string
}

/** 맛집 보드 카테고리 */
export type FoodCategoryId = 'restaurant' | 'value' | 'vibe' | 'study' | 'honest'

/** 맛집 메뉴 (사진 + 메뉴명 + 한 줄 평) */
export interface FoodMenuItem {
  id: string
  imageUrl: string
  /** 메뉴 이름 (예: 돼지곰탕) */
  name: string
  /** 한 줄 평 */
  caption: string
}

/** 맛집: 가게 내부·분위기 등 추가 사진 */
export interface FoodGalleryPhoto {
  id: string
  imageUrl: string
  caption: string
}

/** 지도 장소 검색 결과 */
export interface PlaceSearchResult {
  placeId: string
  name: string
  address: string
  latitude: number | null
  longitude: number | null
  /**
   * Google이 상호(가게·식당 등)로 분류한 결과 — 맛집 글쓰기에서 상호명 자동 입력에 쓴다.
   * 주소·지오코드·OSM 결과는 false. 예전 캐시 값에는 없을 수 있다.
   */
  isEstablishment?: boolean
  /** 상호 결과의 대표 업종 (Google types 중 첫 구체 타입, 예: restaurant, cafe) */
  category?: string | null
}

/** 댓글/대댓글 — parentId가 있으면 대댓글(1단만 허용) */
export type CommunityCommentStatus = 'open' | 'deleted'

export interface CommunityComment extends TranslationFields {
  id: string
  postId: string
  /** null = 댓글, string = 해당 댓글에 대한 대댓글 */
  parentId: string | null
  body: string
  authorUid: string
  authorEmail: string
  authorNickname: string | null
  /** 응답에만: 이메일 아이디로 채운 임시 이름 */
  authorNicknameTemporary?: boolean
  authorPhotoURL: string | null
  authorSchoolId: string | null
  /** 작성자 인증 배지 (응답에만 있음) */
  authorWorkplaceVerified?: boolean
  /** 직장 인증 전인 직장인 계정 → "직장 미인증" (응답에만, owner 12-24) */
  authorWorkplaceUnverified?: boolean
  /** 학교 인증 전인 학생 계정 → "학교 미인증" (응답에만, owner 12-24) */
  authorSchoolUnverified?: boolean
  authorInstagramVerified?: boolean
  authorParent?: boolean
  /** 익명 게시판 댓글: 작성 시점 배지 종류 (1.0.7부터. 예전 댓글은 없음 = 완전 익명) */
  anonBadgeKind?: AnonBadgeKind | null
  /** 보는 사람이 쓴 댓글인지 (GET 응답에만 있음) */
  isMine?: boolean
  /** 질문 글의 채택된 답변인지 (GET 응답에만 있음) */
  adopted?: boolean
  /**
   * 질문·자유 feed (owner 2026-12-10): stored true on comments written since comments show the writer's nickname.
   * Comments without it on the 'anonymous' board stay anonymous (privacy).
   */
  showAuthor?: boolean
  /** Response only: the shown writer ({ nickname, avatarUrl }), null for anonymous comments */
  author?: { nickname: string; avatarUrl: string | null } | null
  /** Response only: the commenter wrote the post (only when both the post and the comment show their author) */
  isPostAuthor?: boolean
  /** The author deleted their account (src/lib/account) */
  authorDeleted?: boolean
  createdAt: number
  updatedAt: number
  status: CommunityCommentStatus
  /** Reports / ERP moderation. Absent = visible */
  moderation?: ContentModeration | null
  /** 보는 언어로 바꾼 결과 (API 응답에만 있음, src/lib/translations) */
  i18n?: ContentI18n
}

export type CommunityCommentInput = {
  postId: string
  parentId?: string | null
  body: string
  authorNickname?: string | null
  authorPhotoURL?: string | null
  authorSchoolId?: string | null
}

export type CommunityCommentThread = CommunityComment & {
  replies: CommunityComment[]
}

export type CommunityPostInput = Omit<
  CommunityPost,
  | 'id'
  | 'authorUid'
  | 'authorEmail'
  | 'authorSchoolId'
  | 'authorSchoolName'
  | 'createdAt'
  | 'updatedAt'
  | 'status'
  | 'viewCount'
  | 'beenThereCount'
>

/** 추천·신고 대상 (게시글 / 댓글) — Misaeng ERP Web 모더레이션과 공유 */
export type CommunityEngagementTargetType = 'post' | 'comment'

/** 게시글·댓글 추천(업보트) */
export interface CommunityRecommend {
  id: string
  targetType: CommunityEngagementTargetType
  targetId: string
  postId: string
  boardId: string
  authorUid: string
  createdAt: number
}

export type CommunityRecommendSummary = {
  count: number
  recommendedByMe: boolean
}

/** 맛집: 나도 가봤어요 */
export interface CommunityBeenThere {
  id: string
  postId: string
  boardId: string
  authorUid: string
  createdAt: number
}

export type CommunityBeenThereSummary = {
  count: number
  beenThereByMe: boolean
}

/**
 * 신고 사유 — ERP 관리 화면에서도 동일 코드 사용
 * spam | abuse | inappropriate | misinformation | privacy | other
 */
export type CommunityReportReason =
  | 'spam'
  /** 허위 사실 · 명예훼손 (12-15) */
  | 'defamation'
  /** 회사 기밀 (12-15) */
  | 'confidential'
  | 'abuse'
  | 'inappropriate'
  | 'misinformation'
  | 'privacy'
  | 'other'

/**
 * 신고 처리 상태 — 웹은 주로 open 생성, ERP에서 이후 상태 전환
 * open → reviewed → resolved | dismissed
 */
export type CommunityReportStatus =
  | 'open'
  | 'reviewed'
  | 'resolved'
  | 'dismissed'

export interface CommunityReport {
  id: string
  targetType: CommunityEngagementTargetType
  targetId: string
  postId: string
  boardId: string
  reason: CommunityReportReason
  detail: string | null
  reporterUid: string
  reporterEmail: string
  status: CommunityReportStatus
  createdAt: number
  updatedAt: number
  /** ERP 모더레이터 처리 시각 */
  reviewedAt: number | null
  /** ERP 담당자 uid/이메일 */
  reviewedBy: string | null
  /** ERP 조치 메모 */
  resolutionNote: string | null
}

export type CommunityReportInput = {
  targetType: CommunityEngagementTargetType
  targetId: string
  postId: string
  boardId: string
  reason: CommunityReportReason
  detail?: string | null
}

export interface NycUserProfile {
  uid: string
  email: string
  /** Google 등 계정 표시 이름 (참고용) */
  displayName: string | null
  firstName: string | null
  lastName: string | null
  /** 커뮤니티에서 쓰는 닉네임 */
  nickname: string | null
  /** MBTI (예: ENFP) */
  mbti: string | null
  gender: string | null
  occupationType: string | null
  /** 미생에 직접 등록한 프로필 사진 (Google 사진과 별개) */
  photoURL: string | null
  roommatePostId: string | null
  /** 학교 이메일 인증 */
  schoolEmail: string | null
  schoolEmailVerified: boolean
  /** 인증된 학교 (예: nyu → New York University) */
  verifiedSchoolId: string | null
  verifiedSchoolName: string | null
  /** 직장 이메일 1차 인증 + 미생 팀 2차 컨펌 */
  workEmail: string | null
  workEmailVerified: boolean
  workplaceCompanyName: string | null
  workplaceStatus: 'none' | 'pending' | 'approved' | 'rejected'
  workplaceRequestId: string | null
  workplaceRejectReason: string | null
  workplaceReviewedAt: number | null
  workplaceReviewedByEmail: string | null
  /** 직장 인증 종류: 현재 직장 / 전 직장 (1.0.7) */
  workplaceKind: 'current' | 'former' | null
  /** 직장 인증 방법: 회사 이메일 / 재직·전 직장 서류 */
  workplaceMethod: 'email' | 'documents' | null
  /** 'parent' = 학생 초대 링크로 가입한 학부모 계정 (src/lib/parents) */
  accountType: 'member' | 'parent'
  /** 학부모: 초대한 학생 uid */
  invitedByUid: string | null
  /** 온보딩 퀴즈 완료 시각 (ms) */
  onboardingQuizCompletedAt: number | null
  /** 휴대폰 인증 */
  phone: string | null
  phoneVerified: boolean
  /** 인증한 학교 전부 (최대 3개, 대표 학교가 맨 앞) */
  verifiedSchools: VerifiedSchoolEntry[]
  /** 인스타그램 DM 인증 — 아이디는 본인만 본다 */
  instagramHandle: string | null
  instagramVerified: boolean
  instagram: InstagramVerificationState
  /** 선호 언어 (가입·마이페이지·언어 메뉴에서 고름) */
  preferredLocale: Locale | null
  /** ERP 관리 상태 */
  status: 'active' | 'suspended' | null
  /** 인증 발송 쿼터 (비용 방지) */
  otpQuota: {
    dayKey: string
    schoolSendCount: number
    phoneSendCount: number
    schoolLastSentAt: number
    phoneLastSentAt: number
  } | null
  createdAt: number
  updatedAt: number
}
