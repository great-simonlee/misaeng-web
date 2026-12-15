import type { CityId } from '@lib/constants/cities'
import type { Locale } from '@lib/i18n/locales'
import { getT } from '@lib/i18n/server'
import { agentHousingListing, agentHousingListings } from '@lib/agents/listings.server'
import { getListingDisplayPhotos, getListingLayoutImage, getListingUnitRent } from '@lib/housing/listing'
import { foodCategoriesOf, getFoodCategoryLabel, resolveCommunityThumbnail } from '@lib/community/food'
import { companyMatchesQuery } from '@lib/company/companyRules'
import { isHeldPost } from '@lib/community/heldPosts'
import { isModerationHidden } from '@lib/community/moderation'
import { getCommunityPostsByIds, listStoredOpenBoardPosts } from '@lib/supabase/community.server'
import { listAllStoredHousingListings, getStoredHousingListing } from '@lib/supabase/housing.server'
import { getPublicPosting, listPublicPostings, type StoredPosting } from '@lib/supabase/jobPostings.server'
import { forCommunitySpace } from '@lib/jobs/postingSpace'
import type { CommunitySpace } from '@lib/community/space'
import { getViewerBlockedUids } from '@lib/community/blocks.server'
import { getViewerReportedKeys } from '@lib/community/reports.server'
import { reportKey } from '@lib/community/moderation'
import { CPT_OPT_TYPES } from '@lib/community/cptOpt'
import {
  getActiveCompanyById,
  industryLabelFrom,
  listActiveCompanies,
  listIndustriesFor,
  type CompanyIndustryItem,
  type PublicCompany,
} from '@lib/supabase/companies.server'
import type { CommunityPost, HousingListing } from '@/types/nyc'
import { TtlCache } from '@lib/supabase/listCache.server'
import {
  attachmentDeepLink,
  isShareToFeedBoard,
  normalizeStoredAttachment,
  type ShareToFeedBoard,
  type AttachmentKind,
  type AttachmentView,
  type StoredAttachment,
} from './attachment'

/*
 * Feed attachments, server side (see attachment.ts): checks that a new attachment exists, expands stored ones into
 * the card snapshot on read, and searches the four kinds for the composer's "미생에서 첨부" sheet. All lookups go
 * through the existing (cached) loaders: housing Storage listings + licensed agents' listings, public job postings,
 * active companies, open 맛집 posts.
 */

const NO_BROKER_FEE: Record<Locale, string> = { ko: '중개비 무료', en: 'No broker fee', vi: 'Không phí môi giới' }
const PER_MONTH: Record<Locale, string> = { ko: '/mo', en: '/mo', vi: '/tháng' }

type FoodLabels = (id: string) => string | null

function shortArea(area: string): string {
  // ERP areas are free text like "LIC - Queensborough" → "LIC"
  return (area || '').split(/\s[-–]\s/)[0]?.trim() || area?.trim() || ''
}

function housingView(listing: HousingListing, locale: Locale): AttachmentView {
  const { bedrooms } = listing.unit
  const beds = bedrooms <= 0 ? 'Studio' : `${bedrooms}BR`
  const area = shortArea(listing.property.area) || listing.property.buildingName?.trim() || 'New York'
  const rent = getListingUnitRent(listing)
  const parts: string[] = []
  if (rent > 0) parts.push(`$${Math.round(rent).toLocaleString('en-US')}${PER_MONTH[locale]}`)
  if ((listing.tenantFees?.brokerFee ?? 0) === 0) parts.push(NO_BROKER_FEE[locale])
  return {
    kind: 'housing',
    id: listing.id,
    title: `${area} ${beds}`,
    subtitle: parts.join(' · '),
    imageUrl: getListingDisplayPhotos(listing)[0] ?? getListingLayoutImage(listing) ?? null,
    deepLink: attachmentDeepLink('housing', listing.id),
  }
}

function jobView(posting: StoredPosting): AttachmentView {
  const place = posting.summary?.location?.trim() || posting.regions?.[0] || ''
  return {
    kind: 'job',
    id: posting.id,
    title: posting.title,
    subtitle: [posting.company.name, place].filter(Boolean).join(' · '),
    imageUrl: posting.company.logoUrl ?? null,
    deepLink: attachmentDeepLink('job', posting.id),
  }
}

function companyView(company: PublicCompany, industries: CompanyIndustryItem[]): AttachmentView {
  return {
    kind: 'company',
    id: company.slug,
    title: company.name,
    subtitle: company.industry ? industryLabelFrom(industries, company.industry) : '',
    imageUrl: company.logoUrl ?? null,
    deepLink: attachmentDeepLink('company', company.slug),
  }
}

function foodView(post: CommunityPost, labels: FoodLabels): AttachmentView {
  const category = foodCategoriesOf(post)
    .map((id) => labels(id))
    .find(Boolean)
  return {
    kind: 'food',
    id: post.id,
    title: post.title || post.placeName || '',
    subtitle: [post.location?.trim(), category].filter(Boolean).join(' · '),
    imageUrl: resolveCommunityThumbnail(post),
    deepLink: attachmentDeepLink('food', post.id),
  }
}

// MARK: kind post ("피드에도 공유", owner 12-10)

const POST_LABELS: Record<ShareToFeedBoard, Record<Locale, string>> = {
  food: { ko: '미생 맛집 후기', en: 'Misaeng food review', vi: 'Review quán ăn Misaeng' },
  marketplace: { ko: '미생 중고거래', en: 'Misaeng marketplace', vi: 'Chợ đồ cũ Misaeng' },
  'job-review': { ko: '미생 면접 후기', en: 'Misaeng interview review', vi: 'Review phỏng vấn Misaeng' },
  status: { ko: '미생 비자 후기', en: 'Misaeng visa review', vi: 'Review visa Misaeng' },
  'cpt-opt': { ko: '미생 비자 후기', en: 'Misaeng visa review', vi: 'Review visa Misaeng' },
}
const FREE_ITEM: Record<Locale, string> = { ko: '나눔', en: 'Free', vi: 'Miễn phí' }
const CASE_TYPE_LABELS: Record<string, Record<Locale, string>> = {
  visa: { ko: '비자', en: 'Visa', vi: 'Visa' },
  'green-card': { ko: '영주권', en: 'Green card', vi: 'Thẻ xanh' },
}
const JOB_TYPE_LABELS: Record<string, Record<Locale, string>> = {
  intern: { ko: '인턴', en: 'Intern', vi: 'Thực tập' },
  'new-grad': { ko: '신입', en: 'New grad', vi: 'Mới tốt nghiệp' },
  experienced: { ko: '경력', en: 'Experienced', vi: 'Có kinh nghiệm' },
  'job-change': { ko: '이직', en: 'Job change', vi: 'Chuyển việc' },
  contract: { ko: '계약', en: 'Contract', vi: 'Hợp đồng' },
}

function daysLabel(days: number, locale: Locale): string {
  if (locale === 'ko') return `${days}일`
  if (locale === 'vi') return `${days} ngày`
  return days === 1 ? '1 day' : `${days} days`
}

/** Days from the first to the last dated step of a visa timeline (null with fewer than 2 dates). */
function timelineDays(entries: Array<{ date?: string | null }> | null | undefined): number | null {
  const times = (entries ?? [])
    .map((entry) => Date.parse(String(entry.date || '').trim()))
    .filter((time) => Number.isFinite(time))
    .sort((a, b) => a - b)
  if (times.length < 2) return null
  return Math.max(0, Math.round((times[times.length - 1] - times[0]) / 86_400_000))
}

/** The original's board (null when it isn't one of the share boards). */
function postShareBoard(post: CommunityPost): ShareToFeedBoard | null {
  return isShareToFeedBoard(post.categoryId) ? post.categoryId : null
}

/** A shared post is visible while it is open, not hidden by reports / ERP and not a held (pending approval) post. */
export function isVisibleSharedPost(post: CommunityPost | null | undefined): post is CommunityPost {
  return Boolean(post && postShareBoard(post) && post.status === 'open' && !isModerationHidden(post) && !isHeldPost(post))
}

async function postView(post: CommunityPost, locale: Locale): Promise<AttachmentView> {
  const board = postShareBoard(post) ?? 'food'
  let subtitle = ''
  let imageUrl: string | null = null
  if (board === 'food') {
    const food = foodView(post, await foodLabels(locale))
    subtitle = 'subtitle' in food ? food.subtitle : ''
    imageUrl = resolveCommunityThumbnail(post)
  } else if (board === 'marketplace') {
    const price =
      post.price == null ? '' : post.price <= 0 ? FREE_ITEM[locale] : `$${Math.round(post.price).toLocaleString('en-US')}`
    subtitle = [price, post.location?.trim()].filter(Boolean).join(' · ')
    imageUrl = resolveCommunityThumbnail(post) ?? post.galleryPhotos?.find((photo) => photo.imageUrl)?.imageUrl ?? null
  } else if (board === 'job-review') {
    const steps = [...(post.jobReviewTimeline ?? [])].sort((a, b) => String(a.date).localeCompare(String(b.date)))
    const stage = steps[steps.length - 1]?.stageLabel?.trim() || (post.jobReviewType ? JOB_TYPE_LABELS[post.jobReviewType]?.[locale] : '')
    subtitle = [post.location?.trim(), stage].filter(Boolean).join(' · ')
    const company = post.companyId ? await getActiveCompanyById(post.companyId).catch(() => null) : null
    imageUrl = company?.logoUrl ?? null
  } else {
    const type = post.cptOptType
      ? CASE_TYPE_LABELS[post.cptOptType]?.[locale] ?? CPT_OPT_TYPES.find((item) => item.id === post.cptOptType)?.label ?? ''
      : ''
    const days = timelineDays(post.cptOptTimeline)
    subtitle = [type, days != null ? daysLabel(days, locale) : ''].filter(Boolean).join(' · ')
  }
  return {
    kind: 'post',
    id: post.id,
    title: post.title || post.placeName || post.location || '',
    subtitle,
    imageUrl,
    deepLink: attachmentDeepLink('post', post.id, board),
    board,
    label: POST_LABELS[board][locale] ?? POST_LABELS[board].ko,
  }
}

function isVisibleFoodPost(post: CommunityPost | null | undefined): post is CommunityPost {
  return Boolean(post && post.categoryId === 'food' && post.status === 'open' && !isModerationHidden(post) && !isHeldPost(post))
}

async function foodLabels(locale: Locale): Promise<FoodLabels> {
  const t = await getT(locale, 'food')
  return (id) => getFoodCategoryLabel(id as Parameters<typeof getFoodCategoryLabel>[0], t)
}

async function findHousing(id: string): Promise<HousingListing | null> {
  if (id.startsWith('agent-')) return agentHousingListing(id, null).catch(() => null)
  const cached = (await listAllStoredHousingListings()).find((listing) => listing.id === id)
  const listing = cached ?? (await getStoredHousingListing(id).catch(() => null))
  return listing && listing.status !== 'closed' ? listing : null
}

/**
 * Card snapshots of public items (매물 / 채용 / 회사 / 맛집) for 60 s per server: an agent listing alone is 3 Supabase
 * queries (~0.8 s), and every feed page / detail with that card asked again. Shared community posts (kind post) are
 * not cached here: they come from the 60-second post list cache already and must disappear as soon as they are hidden.
 */
const ATTACHMENT_VIEW_TTL_MS = 60_000
const attachmentViewCache = new TtlCache<AttachmentView | null>(ATTACHMENT_VIEW_TTL_MS, 2000)

/** The snapshot of one item, or null when it doesn't exist / isn't public any more. */
export async function resolveOne(item: StoredAttachment, locale: Locale): Promise<AttachmentView | null> {
  if (item.kind === 'post') return resolveOneFresh(item, locale)
  return attachmentViewCache.get(`${item.kind}:${item.id}:${locale}`, () => resolveOneFresh(item, locale))
}

async function resolveOneFresh(item: StoredAttachment, locale: Locale): Promise<AttachmentView | null> {
  switch (item.kind) {
    case 'housing': {
      const listing = await findHousing(item.id)
      return listing ? housingView(listing, locale) : null
    }
    case 'job': {
      const posting = await getPublicPosting(item.id).catch(() => null)
      return posting ? jobView(posting) : null
    }
    case 'company': {
      const [companies, industries] = await Promise.all([listActiveCompanies(), listIndustriesFor(locale)])
      const company = companies.find((c) => c.slug === item.id)
      return company ? companyView(company, industries) : null
    }
    case 'food': {
      const post = (await getCommunityPostsByIds([item.id])).get(item.id)
      return isVisibleFoodPost(post) ? foodView(post, await foodLabels(locale)) : null
    }
    case 'post': {
      const post = (await getCommunityPostsByIds([item.id])).get(item.id)
      return isVisibleSharedPost(post) ? postView(post, locale) : null
    }
  }
}

/** POST /api/community: the attachment from the body, checked to exist. `undefined` = none sent. */
export async function parseAttachmentInput(
  raw: unknown,
  locale: Locale,
): Promise<{ ok: true; attachment: StoredAttachment | null } | { ok: false; reason: string }> {
  if (raw == null) return { ok: true, attachment: null }
  const attachment = normalizeStoredAttachment(raw)
  if (!attachment) return { ok: false, reason: 'Invalid attachment.' }
  // kind post is only made by "피드에도 공유" on the server (shareToFeed.server.ts)
  if (attachment.kind === 'post') return { ok: false, reason: 'Invalid attachment.' }
  const view = await resolveOne(attachment, locale).catch(() => null)
  if (!view) return { ok: false, reason: 'The attached item could not be found.' }
  return { ok: true, attachment }
}

/**
 * Snapshots for every post that has a stored attachment (by post id). Lookups run once per item.
 * `viewerUid`: a shared community post (kind post) whose writer the viewer blocked, or that the viewer reported, reads
 * as missing for them (the same rules as the boards' own lists).
 */
export async function attachmentViewsFor(
  posts: Array<{ id: string; attachment?: unknown }>,
  locale: Locale,
  viewerUid?: string | null,
): Promise<Map<string, AttachmentView>> {
  const views = new Map<string, AttachmentView>()
  const withAttachment = posts
    .map((post) => ({ post, item: normalizeStoredAttachment(post.attachment) }))
    .filter((entry): entry is { post: (typeof posts)[number]; item: StoredAttachment } => entry.item != null)
  if (withAttachment.length === 0) return views
  const resolved = new Map<string, AttachmentView | null>()
  const sharedIds = withAttachment.filter(({ item }) => item.kind === 'post').map(({ item }) => item.id)
  const [blocked, reported, sharedPosts] =
    sharedIds.length > 0
      ? await Promise.all([
          getViewerBlockedUids(viewerUid),
          getViewerReportedKeys(viewerUid),
          getCommunityPostsByIds(sharedIds),
        ])
      : [new Set<string>(), new Set<string>(), new Map<string, CommunityPost>()]
  const hiddenForViewer = (item: StoredAttachment) => {
    if (item.kind !== 'post') return false
    const original = sharedPosts.get(item.id)
    return Boolean(
      reported.has(reportKey('post', item.id)) || (original?.authorUid && blocked.has(original.authorUid)),
    )
  }
  await Promise.all(
    [...new Map(withAttachment.map(({ item }) => [`${item.kind}:${item.id}`, item])).entries()].map(async ([key, item]) => {
      resolved.set(key, await resolveOne(item, locale).catch(() => null))
    }),
  )
  for (const { post, item } of withAttachment) {
    const view = hiddenForViewer(item) ? null : resolved.get(`${item.kind}:${item.id}`)
    views.set(post.id, view ?? { kind: item.kind, id: item.id, missing: true })
  }
  return views
}

export type WithAttachmentView<T> = Omit<T, 'attachment'> & { attachment?: AttachmentView }

/** The post with its stored `{ kind, id }` replaced by the snapshot (posts without one are unchanged). */
export function withAttachmentView<T extends { id: string; attachment?: unknown }>(
  post: T,
  views: Map<string, AttachmentView>,
): WithAttachmentView<T> {
  const { attachment: _stored, ...rest } = post
  void _stored
  const view = views.get(post.id)
  return view ? { ...rest, attachment: view } : rest
}

const SEARCH_LIMIT = 30

function matches(query: string, ...fields: Array<string | null | undefined>): boolean {
  if (!query) return true
  const q = query.toLowerCase()
  return fields.some((field) => (field || '').toLowerCase().includes(q))
}

/** "미생에서 첨부" sheet: up to 30 items of one kind matching `q` (empty q = newest / featured first). */
export async function searchAttachables(input: {
  kind: AttachmentKind
  q: string
  locale: Locale
  city?: CityId
  /** The writer's community space: job postings of other countries' spaces are left out (lib/jobs/postingSpace.ts) */
  space?: CommunitySpace
}): Promise<Extract<AttachmentView, { title: string }>[]> {
  const { kind, locale, city, space } = input
  if (kind === 'post') return []
  const q = input.q.trim().slice(0, 80)
  const out: AttachmentView[] = []
  if (kind === 'housing') {
    const [stored, agents] = await Promise.all([listAllStoredHousingListings(), agentHousingListings(city)])
    const open = [...agents, ...stored.filter((l) => l.status === 'open' && (!city || !l.city || l.city === city))]
    for (const listing of open) {
      if (
        matches(
          q,
          listing.property.area,
          listing.property.buildingName,
          listing.property.displayedAddress,
          listing.property.address,
          listing.unit.bedrooms <= 0 ? 'studio' : `${listing.unit.bedrooms}br`,
        )
      ) {
        out.push(housingView(listing, locale))
      }
      if (out.length >= SEARCH_LIMIT) break
    }
  } else if (kind === 'job') {
    const all = await listPublicPostings().catch(() => [] as StoredPosting[])
    const postings = space ? forCommunitySpace(all, space) : all
    for (const posting of [...postings].sort((a, b) => b.postedAt - a.postedAt)) {
      if (matches(q, posting.title, posting.company.name, posting.company.slug, posting.summary?.location)) {
        out.push(jobView(posting))
      }
      if (out.length >= SEARCH_LIMIT) break
    }
  } else if (kind === 'company') {
    const [companies, industries] = await Promise.all([listActiveCompanies(), listIndustriesFor(locale)])
    for (const company of companies) {
      if (companyMatchesQuery(company, q)) out.push(companyView(company, industries))
      if (out.length >= SEARCH_LIMIT) break
    }
  } else if (kind === 'food') {
    const [posts, labels] = await Promise.all([listStoredOpenBoardPosts('food', city), foodLabels(locale)])
    const visible = posts
      .filter((post) => isVisibleFoodPost(post))
      .sort((a, b) => b.createdAt - a.createdAt)
    for (const post of visible) {
      if (matches(q, post.title, post.placeName, post.location)) out.push(foodView(post, labels))
      if (out.length >= SEARCH_LIMIT) break
    }
  }
  return out.filter((view): view is Extract<AttachmentView, { title: string }> => !('missing' in view))
}
