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
import {
  industryLabelFrom,
  listActiveCompanies,
  listIndustries,
  type CompanyIndustryItem,
  type PublicCompany,
} from '@lib/supabase/companies.server'
import type { CommunityPost, HousingListing } from '@/types/nyc'
import {
  attachmentDeepLink,
  normalizeStoredAttachment,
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

/** The snapshot of one item, or null when it doesn't exist / isn't public any more. */
export async function resolveOne(item: StoredAttachment, locale: Locale): Promise<AttachmentView | null> {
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
      const [companies, industries] = await Promise.all([listActiveCompanies(), listIndustries()])
      const company = companies.find((c) => c.slug === item.id)
      return company ? companyView(company, industries) : null
    }
    case 'food': {
      const post = (await getCommunityPostsByIds([item.id])).get(item.id)
      return isVisibleFoodPost(post) ? foodView(post, await foodLabels(locale)) : null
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
  const view = await resolveOne(attachment, locale).catch(() => null)
  if (!view) return { ok: false, reason: 'The attached item could not be found.' }
  return { ok: true, attachment }
}

/** Snapshots for every post that has a stored attachment (by post id). Lookups run once per item. */
export async function attachmentViewsFor(
  posts: Array<{ id: string; attachment?: unknown }>,
  locale: Locale,
): Promise<Map<string, AttachmentView>> {
  const views = new Map<string, AttachmentView>()
  const withAttachment = posts
    .map((post) => ({ post, item: normalizeStoredAttachment(post.attachment) }))
    .filter((entry): entry is { post: (typeof posts)[number]; item: StoredAttachment } => entry.item != null)
  if (withAttachment.length === 0) return views
  const resolved = new Map<string, AttachmentView | null>()
  await Promise.all(
    [...new Map(withAttachment.map(({ item }) => [`${item.kind}:${item.id}`, item])).entries()].map(async ([key, item]) => {
      resolved.set(key, await resolveOne(item, locale).catch(() => null))
    }),
  )
  for (const { post, item } of withAttachment) {
    views.set(post.id, resolved.get(`${item.kind}:${item.id}`) ?? { kind: item.kind, id: item.id, missing: true })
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
}): Promise<Extract<AttachmentView, { title: string }>[]> {
  const { kind, locale, city } = input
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
    const postings = await listPublicPostings().catch(() => [] as StoredPosting[])
    for (const posting of [...postings].sort((a, b) => b.postedAt - a.postedAt)) {
      if (matches(q, posting.title, posting.company.name, posting.company.slug, posting.summary?.location)) {
        out.push(jobView(posting))
      }
      if (out.length >= SEARCH_LIMIT) break
    }
  } else if (kind === 'company') {
    const [companies, industries] = await Promise.all([listActiveCompanies(), listIndustries()])
    for (const company of companies) {
      if (companyMatchesQuery(company, q)) out.push(companyView(company, industries))
      if (out.length >= SEARCH_LIMIT) break
    }
  } else {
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
