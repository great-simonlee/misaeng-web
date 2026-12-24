import { BRAND_CONFIG } from '@lib/brand'
import { resolvePostCity } from '@lib/constants/cities'
import { getListingDisplayAddress, getListingImages, getListingSharedPhotos } from '@lib/housing/listing'
import { ROOMMATE_LOOKING_FOR_OPTIONS } from '@lib/community/roommate'
import { normalizeMbti } from '@lib/constants/mbti'
import { postSegments, segmentsHash, type StoredTranslation } from '@lib/translations/content'
import {
  deleteStoredCommunityPost,
  getStoredCommunityPost,
  patchStoredCommunityPost,
  saveStoredCommunityPost,
} from '@lib/supabase/community.server'
import { getStoredHousingListing } from '@lib/supabase/housing.server'
import type { CommunityPost, HousingListing } from '@/types/nyc'

import { findMisaengUidByEmail } from './agentAccount.server'
import {
  AGENT_POST_LOCALES,
  agentRoommateDescription,
  agentRoommateListingHref,
  buildAgentRoommatePostTexts,
  type AgentRoommateListing,
  type AgentRoommateProfileInput,
} from './agentRoommatePost'

/**
 * Agent roommate posts on the 룸메이트 · 서블렛 board, written for the ERP (POST /api/internal/roommate-posts).
 * Rules + texts: agentRoommatePost.ts. Storage = the usual community/<id>.json objects, existing fields only (an
 * ordinary roommate post, roommateLookingFor 'together' = "같이 입주할 방 찾을 룸메 구해요").
 */

export class AgentRoommatePostError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status = 400,
  ) {
    super(message)
  }
}

export type AgentRoommateUpsertInput = {
  postId?: string | null
  ref: string
  agent: { email?: string | null; name?: string | null; licenseType?: string | null }
  profile: AgentRoommateProfileInput
  /** listing ids the client waits on (+ the room they wait for, a listing room key) */
  listings: { listingId: string; roomType?: string | null }[]
  moveInDate?: string | null
  budget?: number | null
  expiresAt: number
}

const TOGETHER_LABEL = ROOMMATE_LOOKING_FOR_OPTIONS.find((o) => o.id === 'together')?.label ?? ''

function cleanProfile(raw: AgentRoommateProfileInput): AgentRoommateProfileInput {
  const s = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
  const translations: Record<string, string> = {}
  for (const [key, value] of Object.entries(raw?.introTranslations ?? {})) {
    const text = s(value, 2000)
    if (text && (AGENT_POST_LOCALES as readonly string[]).includes(key)) translations[key] = text
  }
  const type = raw?.type === 'student' || raw?.type === 'professional' ? raw.type : null
  return {
    type,
    school: type === 'student' ? s(raw?.school, 160) || null : null,
    field: type === 'professional' ? s(raw?.field, 40).toLowerCase() || null : null,
    gender: raw?.gender === 'female' || raw?.gender === 'male' ? raw.gender : null,
    country: /^[A-Z]{2}$/.test(s(raw?.country, 2).toUpperCase()) ? s(raw?.country, 2).toUpperCase() : null,
    mbti: normalizeMbti(s(raw?.mbti, 4)) || null,
    intro: s(raw?.intro, 2000),
    introTranslations: translations,
  }
}

async function loadListings(input: AgentRoommateUpsertInput['listings']) {
  const out: { listing: HousingListing; card: AgentRoommateListing }[] = []
  const seen = new Set<string>()
  for (const item of (input ?? []).slice(0, 10)) {
    const id = String(item?.listingId ?? '').trim()
    if (!/^[A-Za-z0-9_-]{1,120}$/.test(id) || seen.has(id)) continue
    seen.add(id)
    const listing = await getStoredHousingListing(id).catch(() => null)
    if (!listing || listing.status === 'closed') continue
    const image = [...getListingImages(listing), ...getListingSharedPhotos(listing)].find((url) => /^https:\/\//.test(String(url || '')))
    out.push({
      listing,
      card: {
        id,
        title: getListingDisplayAddress(listing),
        area: String(listing.property?.area ?? '').trim(),
        unitNumber: String(listing.unit?.unitNumber ?? '').trim() || null,
        roomType: String(item?.roomType ?? '').trim() || null,
        image: image ? String(image).trim() : null,
      },
    })
  }
  return out
}

/**
 * Create or rewrite the post. Keeps counts, moderation and createdAt of an existing post; reopens it (an extension
 * after expiry). → { post, agentAccount }
 * Throws AgentRoommatePostError NO_LIVE_LISTING when none of the listings is open on Misaeng.
 */
export async function upsertAgentRoommatePost(input: AgentRoommateUpsertInput) {
  const ref = String(input.ref ?? '').trim()
  if (!/^rm_[0-9a-f]{16}$/.test(ref)) throw new AgentRoommatePostError('Invalid roommate ref.', 'INVALID_REF')
  const expiresAt = Number(input.expiresAt)
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    throw new AgentRoommatePostError('expiresAt must be in the future.', 'INVALID_EXPIRY')
  }
  const profile = cleanProfile(input.profile)
  if (!profile.type || !profile.gender) throw new AgentRoommatePostError('Profile type and gender are required.', 'PROFILE_INCOMPLETE')

  const listings = await loadListings(input.listings)
  if (!listings.length) {
    throw new AgentRoommatePostError('None of the listings is open on Misaeng.', 'NO_LIVE_LISTING', 409)
  }
  const city = resolvePostCity(listings[0].listing.city)
  const cards = listings.map((l) => l.card)

  const agentEmail = String(input.agent?.email ?? '').trim().toLowerCase()
  const agentName = String(input.agent?.name ?? '').trim().slice(0, 80)
  const account = await findMisaengUidByEmail(agentEmail)

  const existingId = String(input.postId ?? '').trim()
  const existing = existingId ? await getStoredCommunityPost(existingId).catch(() => null) : null
  if (existing && existing.categoryId !== 'roommate') {
    throw new AgentRoommatePostError('That post is not this roommate’s post.', 'POST_MISMATCH', 409)
  }

  const site = BRAND_CONFIG.siteUrl
  const texts = buildAgentRoommatePostTexts({
    profile,
    listings: cards,
    agentName,
    listingHref: (card) => agentRoommateListingHref(site, city, card.id),
  })
  const now = Date.now()
  const budget = Number(input.budget)
  const moveIn = /^\d{4}-\d{2}-\d{2}$/.test(String(input.moveInDate ?? '')) ? String(input.moveInDate) : null
  const photos = cards.map((card) => card.image).filter((url): url is string => Boolean(url))

  const base: CommunityPost = {
    // Kept from the existing post: reports / ERP hiding (moderation) — never undone by an ERP rewrite
    ...(existing?.moderation ? { moderation: existing.moderation } : {}),
    id: existing?.id ?? `c_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    categoryId: 'roommate',
    city,
    sourceLocale: 'en',
    title: texts.en.title,
    contentHtml: texts.en.contentHtml,
    description: agentRoommateDescription(texts.en.contentHtml),
    location: cards[0].area,
    detail: TOGETHER_LABEL,
    authorUid: account?.uid ?? '',
    authorEmail: '',
    // No linked account: the agent's name is the author (an account's own nickname / photo come from its profile)
    authorNickname: account ? (existing?.authorUid === account.uid ? existing.authorNickname : null) : agentName || null,
    authorPhotoURL: account && existing?.authorUid === account.uid ? existing.authorPhotoURL : null,
    authorSchoolId: null,
    authorSchoolName: null,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    status: 'open',
    viewCount: existing?.viewCount ?? 0,
    recommendCount: existing?.recommendCount ?? 0,
    commentCount: existing?.commentCount ?? 0,
    beenThereCount: 0,
    thumbnailUrl: photos[0] ?? null,
    partySize: null,
    totalSpend: null,
    tipIncluded: null,
    waitMinutes: null,
    foodCategory: null,
    menuItems: [],
    galleryPhotos: photos.slice(0, 6).map((imageUrl, index) => ({ id: `listing_${index}`, imageUrl, caption: '' })),
    placeId: null,
    placeName: null,
    latitude: null,
    longitude: null,
    cptOptType: null,
    cptOptTimeline: [],
    cptOptTips: null,
    jobReviewType: null,
    jobReviewTimeline: [],
    jobReviewTips: null,
    jobReviewIndustry: null,
    jobReviewOutcome: null,
    companyId: null,
    roommateLookingFor: 'together',
    roommateBudgetMax: Number.isFinite(budget) && budget > 0 ? Math.min(Math.floor(budget), 20_000) : null,
    roommateMoveInDate: moveIn,
    roommateMoveOutDate: null,
    ...(profile.mbti ? { roommateMbti: profile.mbti } : { roommateMbti: null }),
    guestAuthor: null,
    proxyAuthor: null,
  }
  // Every other app language from the same templates (+ the ERP's intro translations): fresh for this exact text
  const sourceHash = segmentsHash(postSegments(base))
  const at = new Date(now).toISOString()
  const translations: Partial<Record<string, StoredTranslation>> = {}
  for (const locale of AGENT_POST_LOCALES) {
    if (locale === 'en') continue
    translations[locale] = { segments: { title: texts[locale].title, contentHtml: texts[locale].contentHtml }, sourceHash, by: 'erp-roommate-post', at }
  }
  const post = { ...base, translations, translationReview: null } as CommunityPost
  await saveStoredCommunityPost(post)
  return { post, agentAccount: account }
}

/** Close (hide) the post: expiry, the client left Waiting for Roommate, consent removed. Missing post → false. */
export async function closeAgentRoommatePost(postId: string, reason: string): Promise<boolean> {
  const id = String(postId ?? '').trim()
  if (!id) return false
  const post = await getStoredCommunityPost(id).catch(() => null)
  if (!post || post.categoryId !== 'roommate') return false
  if (post.status === 'closed') return true
  void reason
  // status 'closed' = hidden everywhere (lists, detail) in every existing client
  return patchStoredCommunityPost(id, { status: 'closed' })
}

/** Delete the post (the agent's Delete in the ERP). Roommate posts only. Missing → true. */
export async function deleteAgentRoommatePost(postId: string): Promise<boolean> {
  const id = String(postId ?? '').trim()
  if (!id) return false
  const post = await getStoredCommunityPost(id).catch(() => null)
  if (!post) return true
  if (post.categoryId !== 'roommate') throw new AgentRoommatePostError('Not a roommate post.', 'NOT_ROOMMATE_POST', 409)
  return deleteStoredCommunityPost(id)
}
