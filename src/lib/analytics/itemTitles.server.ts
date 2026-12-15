import { agentHousingListing } from '@lib/agents/listings.server'
import { inList, pointsRest } from '@lib/points/rest.server'
import { getCommunityPostsByIds } from '@lib/supabase/community.server'
import { getStoredHousingListing, listAllStoredHousingListings } from '@lib/supabase/housing.server'
import { getPublishedVisaNews } from '@lib/visaNews/visaNews.server'
import type { HousingListing } from '@/types/nyc'

import { firstLine, itemKey, joinParts, type ItemRef, type ItemTitle } from './communities'

/*
 * ERP analytics (owner 12-15): the title of what a member opened — housing listing address, posting company + title,
 * company name, food spot / market item / feed post first line, visa news headline — resolved here from the ids in
 * the events. Read-only; titles are cached 10 minutes per item. Unknown / deleted items get no title (the ERP shows
 * the id).
 */

const TTL_MS = 10 * 60_000
const cache = new Map<string, { at: number; value: ItemTitle | null }>()
/** At most this many single-file Storage reads per request (listings / posts missing from the cached lists). */
const MAX_SINGLE_READS = 25

const BOARD_NAMES: Record<string, string> = {
  feed: 'Feed',
  anonymous: 'Q&A',
  food: 'Food',
  marketplace: 'Market',
  roommate: 'Roommate',
  sublet: 'Sublet',
  status: 'Visa · status',
  'job-review': 'Job review',
  'cpt-opt': 'CPT · OPT',
  visa: 'Visa',
  'green-card': 'Green card',
  events: 'Events',
}

const money = (n: number | null | undefined) => (typeof n === 'number' && n > 0 ? `$${Math.round(n).toLocaleString('en-US')}` : null)

function housingTitle(listing: HousingListing): ItemTitle {
  const p = listing.property
  const u = listing.unit
  const address = p?.displayedAddress || p?.address || p?.buildingName || 'Housing listing'
  const rooms = u ? (u.bedrooms === 0 ? 'Studio' : `${u.bedrooms}B${u.bathrooms || 1}B`) : null
  return {
    title: joinParts(address, u?.unitNumber ? `#${u.unitNumber}` : null),
    subtitle: joinParts(rooms, money(u?.price) ? `${money(u?.price)}/mo` : null, p?.area, listing.agentListing ? 'Agent listing' : null) || null,
    type: 'housing',
  }
}

async function resolveHousing(ids: string[], budget: { reads: number }) {
  const out = new Map<string, ItemTitle | null>()
  const plain = ids.filter((id) => !id.startsWith('agent-'))
  if (plain.length) {
    const all = await listAllStoredHousingListings().catch(() => [] as HousingListing[])
    const byId = new Map(all.map((l) => [l.id, l]))
    for (const id of plain) {
      const hit = byId.get(id)
      if (hit) out.set(id, housingTitle(hit))
      else if (budget.reads-- > 0) {
        const one = await getStoredHousingListing(id).catch(() => null)
        out.set(id, one ? housingTitle(one) : null)
      }
    }
  }
  for (const id of ids.filter((x) => x.startsWith('agent-'))) {
    if (budget.reads-- <= 0) break
    const listing = await agentHousingListing(id, null).catch(() => null)
    out.set(id, listing ? housingTitle(listing) : null)
  }
  return out
}

async function resolvePosts(ids: string[]) {
  const out = new Map<string, ItemTitle | null>()
  const posts = await getCommunityPostsByIds(ids).catch(() => new Map())
  for (const id of ids) {
    const post = posts.get(id)
    if (!post) {
      out.set(id, null)
      continue
    }
    const board = BOARD_NAMES[post.categoryId] ?? post.categoryId
    const price = post.categoryId === 'marketplace' && typeof post.price === 'number' ? (post.price === 0 ? 'Free' : money(post.price)) : null
    out.set(id, {
      title: firstLine(post.title, post.description, post.contentHtml) ?? 'Post',
      subtitle: joinParts(board, post.location, price, post.space && post.categoryId === 'feed' ? post.space : null) || null,
      type: post.categoryId,
    })
  }
  return out
}

async function resolveJobs(ids: string[]) {
  const out = new Map<string, ItemTitle | null>()
  const valid = ids.filter((id) => /^[A-Za-z0-9_-]{1,80}$/.test(id))
  const rows = valid.length
    ? await pointsRest<{ id: string; title: string | null; company_id: string | null }[]>(
        `job_postings?id=in.${inList(valid)}&select=id,title,company_id&limit=${valid.length}`,
      ).catch(() => [])
    : []
  const companyIds = [...new Set(rows.map((r) => r.company_id).filter((v): v is string => Boolean(v)))]
  const companies = companyIds.length
    ? await pointsRest<{ id: string; name: string | null }[]>(`companies?id=in.${inList(companyIds)}&select=id,name&limit=${companyIds.length}`).catch(() => [])
    : []
  const nameOf = new Map(companies.map((c) => [c.id, c.name]))
  const byId = new Map(rows.map((r) => [String(r.id), r]))
  for (const id of ids) {
    const r = byId.get(id)
    out.set(id, r ? { title: joinParts(r.company_id ? nameOf.get(r.company_id) : null, r.title) || 'Job posting', subtitle: null, type: 'job' } : null)
  }
  return out
}

async function resolveCompanies(ids: string[]) {
  const out = new Map<string, ItemTitle | null>()
  const valid = ids.filter((id) => /^[A-Za-z0-9_.-]{1,120}$/.test(id))
  if (!valid.length) return out
  type Row = { id: string; slug: string; name: string | null }
  const uuids = valid.filter((v) => /^[0-9a-f-]{36}$/i.test(v))
  const [bySlug, byId] = await Promise.all([
    pointsRest<Row[]>(`companies?slug=in.${inList(valid)}&select=id,slug,name&limit=${valid.length}`).catch(() => [] as Row[]),
    uuids.length
      ? pointsRest<Row[]>(`companies?id=in.${inList(uuids)}&select=id,slug,name&limit=${uuids.length}`).catch(() => [] as Row[])
      : Promise.resolve([] as Row[]),
  ])
  const map = new Map<string, string | null>()
  for (const c of [...bySlug, ...byId]) {
    map.set(c.slug, c.name)
    map.set(c.id, c.name)
  }
  for (const id of ids) out.set(id, map.has(id) ? { title: map.get(id) || id, subtitle: null, type: 'company' } : null)
  return out
}

async function resolveVisaNews(ids: string[], budget: { reads: number }) {
  const out = new Map<string, ItemTitle | null>()
  for (const id of ids) {
    if (budget.reads-- <= 0) break
    const news = await getPublishedVisaNews(id).catch(() => null)
    out.set(id, news ? { title: firstLine(news.titleEn, news.titleKo) ?? 'Visa news', subtitle: news.source ?? null, type: 'visa_news' } : null)
  }
  return out
}

/** Titles for the given refs, by itemKey. Never throws; a failed lookup is simply missing. */
export async function resolveItemTitles(refs: ItemRef[]): Promise<Map<string, ItemTitle>> {
  const result = new Map<string, ItemTitle>()
  const wanted = new Map<string, ItemRef>()
  const now = Date.now()
  for (const ref of refs) {
    const key = itemKey(ref)
    const hit = cache.get(key)
    if (hit && now - hit.at < TTL_MS) {
      if (hit.value) result.set(key, hit.value)
      continue
    }
    wanted.set(key, ref)
  }
  if (!wanted.size) return result
  const idsOf = (kind: ItemRef['kind']) => [...new Set([...wanted.values()].filter((r) => r.kind === kind).map((r) => r.id))]
  const budget = { reads: MAX_SINGLE_READS }
  const [housing, posts, jobs, companies, news] = await Promise.all([
    resolveHousing(idsOf('housing'), budget).catch(() => new Map<string, ItemTitle | null>()),
    resolvePosts(idsOf('post')).catch(() => new Map<string, ItemTitle | null>()),
    resolveJobs(idsOf('job')).catch(() => new Map<string, ItemTitle | null>()),
    resolveCompanies(idsOf('company')).catch(() => new Map<string, ItemTitle | null>()),
    resolveVisaNews(idsOf('visa_news'), budget).catch(() => new Map<string, ItemTitle | null>()),
  ])
  const found: Record<ItemRef['kind'], Map<string, ItemTitle | null>> = { housing, post: posts, job: jobs, company: companies, visa_news: news }
  for (const [key, ref] of wanted) {
    const map = found[ref.kind]
    if (!map.has(ref.id)) continue // not looked up (budget): try again next time
    const value = map.get(ref.id) ?? null
    cache.set(key, { at: now, value })
    if (value) result.set(key, value)
  }
  if (cache.size > 5000) {
    for (const [key, entry] of cache) if (now - entry.at >= TTL_MS) cache.delete(key)
    while (cache.size > 5000) cache.delete(cache.keys().next().value as string)
  }
  return result
}
