import { pointsRest, PointsStoreError } from '@lib/points/rest.server'

import {
  ACTIVITY_FILTERS,
  addDay,
  buildSpaceCards,
  eventRef,
  groupActivity,
  itemKey,
  type ActivityFilter,
  type AnalyticsSpace,
  type ItemRef,
  type RawActivityRow,
  type SpaceMemberRow,
  type SpaceMetricRow,
  type SpacePremiumRow,
} from './communities'
import { resolveItemTitles } from './itemTitles.server'
import { maskEmail } from './kpi.server'
import { BRAND, nyToday } from './reports.server'
import { userSpaceRow } from './userSpace.server'
import { getSupabaseProfile } from '@lib/supabase/profile.server'

/*
 * ERP Analytics → Communities (owner 12-15): KPIs per community space, one space's detail, its members and one
 * member's readable activity. SQL: supabase/analytics_communities.sql. Member lists and activity are Super Admin only
 * (checked in the routes); every activity view is logged in analytics_timeline_views like the timeline.
 */

/** Same as pointsRpc but with a longer timeout (these read raw events). */
async function rpc<T>(name: string, args: Record<string, unknown>, timeoutMs = 45_000): Promise<T> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!url || !key) throw new PointsStoreError('Supabase is not configured.', true)
  let res: Response
  try {
    res = await fetch(`${url}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch (error) {
    throw new PointsStoreError(`Analytics store unreachable: ${(error as Error)?.message || 'network error'}`)
  }
  const text = await res.text()
  const data = (() => {
    try {
      return text ? (JSON.parse(text) as unknown) : null
    } catch {
      return null
    }
  })()
  if (!res.ok) {
    const code = (data as { code?: string } | null)?.code ?? null
    if (code && ['PGRST202', 'PGRST205', '42P01', '42883'].includes(code)) {
      throw new PointsStoreError('Run supabase/analytics_communities.sql in the Supabase SQL Editor.', true, res.status, code)
    }
    const message = (data as { message?: string } | null)?.message ?? ''
    throw new PointsStoreError(`Analytics request failed (${res.status} ${code ?? ''} ${message})`.trim(), false, res.status, code)
  }
  return data as T
}

// stale-while-revalidate cache per key (same idea as kpi.server.ts)
const cache = new Map<string, { at: number; data: unknown }>()
const inflight = new Map<string, Promise<unknown>>()
async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key)
  const age = hit ? Date.now() - hit.at : Infinity
  const load = () => {
    let run = inflight.get(key) as Promise<T> | undefined
    if (!run) {
      run = fn()
        .then((data) => {
          cache.set(key, { at: Date.now(), data })
          if (cache.size > 200) cache.delete(cache.keys().next().value as string)
          return data
        })
        .finally(() => inflight.delete(key))
      inflight.set(key, run)
    }
    return run
  }
  if (hit && age < ttlMs) return hit.data as T
  if (hit && age < 30 * 60_000) {
    load().catch((error) => console.error(`[analytics] background reload ${key}`, error))
    return hit.data as T
  }
  return load()
}

// Today's space rows: rebuilt in the background at most every 10 minutes (never awaited by a request).
let liveAt = 0
let liveRun: Promise<void> | null = null
function refreshTodaySpaces() {
  if (Date.now() - liveAt < 10 * 60_000 || liveRun) return
  liveAt = Date.now()
  liveRun = rpc<void>('analytics_rollup_spaces', { p_day: nyToday() }, 5 * 60_000)
    .then(() => {
      liveAt = Date.now()
      cache.delete('communities:7')
      cache.delete('communities:28')
    })
    .catch((error) => console.error('[analytics] live space rollup', error))
    .finally(() => {
      liveRun = null
    })
}

// MARK: overview (all spaces)

export function communitiesOverview(days: 7 | 28) {
  refreshTodaySpaces()
  return cached(`communities:${days}`, 3 * 60_000, async () => {
    const page = await rpc<{ today: string; members: SpaceMemberRow[]; premium: SpacePremiumRow[]; metrics: SpaceMetricRow[] }>(
      'analytics_communities_page',
      { p_brand: BRAND },
    )
    const today = String(page.today).slice(0, 10)
    const spaces = buildSpaceCards({ today, days, members: page.members ?? [], premium: page.premium ?? [], metrics: page.metrics ?? [] })
    const members = spaces.reduce((s, c) => s + c.members, 0)
    return {
      asOf: today,
      days,
      spaces,
      totals: {
        members,
        verified: spaces.reduce((s, c) => s + c.verified, 0),
        premiumPaid: spaces.reduce((s, c) => s + c.premiumPaid, 0),
        newMembers7d: spaces.reduce((s, c) => s + c.newMembers.d7, 0),
      },
      // the mirror is empty until scripts/analytics/backfill-user-spaces.mjs has run (or members save / use the app)
      mirrorReady: members > 0,
      hasMetrics: (page.metrics ?? []).length > 0,
    }
  })
}

// MARK: one space

type DetailContent = { type: string; id: string; views: number; people: number; avg_dwell_ms: number | null }
type Detail = {
  space: string
  days: number
  totals: { events: number; members: number; sessions: number }
  platforms: { platform: string; members: number; events: number }[]
  screens: { screen: string; people: number; views: number }[]
  content_types: { type: string; views: number; people: number; items: number }[]
  top_content: DetailContent[]
  actions: Record<string, number>
  posts_by_board: { board: string; posts: number }[]
  searches: { query: string; board: string; searches: number }[]
}

const CONTENT_KIND: Record<string, ItemRef['kind']> = { company: 'company', job: 'job', housing: 'housing', visa_news: 'visa_news' }

export function communityDetail(space: AnalyticsSpace, days: number) {
  return cached(`community:${space}:${days}`, 3 * 60_000, async () => {
    const d = await rpc<Detail>('analytics_community_detail', { p_space: space, p_days: days, p_brand: BRAND })
    const refs: ItemRef[] = (d.top_content ?? []).map((c) => ({ kind: CONTENT_KIND[c.type] ?? 'post', id: c.id, postType: c.type }))
    const titles = await resolveItemTitles(refs)
    const groups = new Map<string, { type: string; items: unknown[] }>()
    for (const [i, c] of (d.top_content ?? []).entries()) {
      const t = titles.get(itemKey(refs[i]))
      const g = groups.get(c.type) ?? { type: c.type, items: [] }
      g.items.push({
        id: c.id,
        title: t?.title ?? null,
        subtitle: t?.subtitle ?? null,
        views: Number(c.views),
        people: Number(c.people),
        avgDwellMs: c.avg_dwell_ms,
      })
      groups.set(c.type, g)
    }
    return {
      space,
      days: d.days,
      totals: d.totals,
      platforms: d.platforms ?? [],
      screens: (d.screens ?? []).map((s) => ({ screen: s.screen, people: Number(s.people), views: Number(s.views) })),
      contentTypes: d.content_types ?? [],
      topContent: [...groups.values()],
      actions: Object.fromEntries(Object.entries(d.actions ?? {}).map(([k, v]) => [k, Number(v)])),
      postsByBoard: d.posts_by_board ?? [],
      searches: d.searches ?? [],
    }
  })
}

// MARK: members of a space (Super Admin)

export type SpaceMembersSort = 'last_seen' | 'signup' | 'events' | 'nickname'
export const SPACE_MEMBER_SORTS: readonly SpaceMembersSort[] = ['last_seen', 'signup', 'events', 'nickname']

type SqlSpaceMember = {
  uid: string
  nickname: string | null
  email: string | null
  signup_at: string | null
  last_seen: string | null
  verified: boolean
  unpicked: boolean
  account_type: string | null
  events_7d: number
  premium: boolean
}

export async function spaceMembers(input: { space: AnalyticsSpace; q: string; sort: SpaceMembersSort; offset: number; limit: number }) {
  const r = await rpc<{ total: number; members: SqlSpaceMember[] }>('analytics_space_members', {
    p_space: input.space,
    p_q: input.q,
    p_sort: input.sort,
    p_offset: input.offset,
    p_limit: input.limit,
    p_brand: BRAND,
  })
  return {
    space: input.space,
    sort: input.sort,
    offset: input.offset,
    limit: input.limit,
    total: Number(r.total ?? 0),
    members: (r.members ?? []).map((m) => ({
      uid: m.uid,
      nickname: m.nickname,
      email: maskEmail(m.email),
      signupAt: m.signup_at,
      lastSeen: m.last_seen,
      verified: Boolean(m.verified),
      unpicked: Boolean(m.unpicked),
      parent: m.account_type === 'parent',
      premium: Boolean(m.premium),
      events7d: Number(m.events_7d ?? 0),
    })),
  }
}

// MARK: one member's activity (Super Admin, logged)

export function parseActivityFilter(value: string | null): ActivityFilter {
  return (ACTIVITY_FILTERS as readonly string[]).includes(value ?? '') ? (value as ActivityFilter) : 'all'
}

/** Start of a New York day as an ISO instant (DST-safe: probes the offset at noon). */
function nyDayStart(day: string) {
  const name =
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', timeZoneName: 'shortOffset' })
      .formatToParts(new Date(`${day}T12:00:00Z`))
      .find((p) => p.type === 'timeZoneName')?.value ?? 'GMT-5'
  const m = /GMT([+-])(\d{1,2})(?::(\d{2}))?/.exec(name)
  const offset = m ? `${m[1]}${m[2].padStart(2, '0')}:${m[3] ?? '00'}` : '-05:00'
  return new Date(`${day}T00:00:00${offset}`).toISOString()
}

export async function memberActivity(
  uid: string,
  viewer: string,
  opts: { days: number; filter: ActivityFilter; itemType: string | null; before: string | null; limit: number },
) {
  await pointsRest('analytics_timeline_views', {
    method: 'POST',
    body: JSON.stringify({ viewer_email: viewer.toLowerCase(), target_uid: uid }),
    prefer: 'return=minimal',
  })
  const today = nyToday()
  const from = nyDayStart(addDay(today, -(opts.days - 1)))
  const [rows, profile] = await Promise.all([
    rpc<RawActivityRow[]>('analytics_activity', { p_uid: uid, p_from: from, p_before: opts.before, p_limit: opts.limit }),
    getSupabaseProfile(uid).catch(() => null),
  ])
  const refs = rows.map((r) => eventRef(r.event, r.props)).filter((r): r is ItemRef => r !== null)
  const titles = await resolveItemTitles(refs)
  const wanted = opts.itemType
  const kept = wanted
    ? rows.filter((r) => {
        const ref = eventRef(r.event, r.props)
        return Boolean(ref && (ref.kind === wanted || ref.postType === wanted))
      })
    : rows
  const days = groupActivity(kept, titles, opts.filter)
  // counts over the loaded rows (before the filter) for the filter chips
  const counts: Record<string, number> = {}
  for (const r of rows) {
    const ref = eventRef(r.event, r.props)
    if (ref) counts[ref.postType ?? ref.kind] = (counts[ref.postType ?? ref.kind] ?? 0) + 1
  }
  const member = profile ? userSpaceRow(profile) : null
  return {
    uid,
    from,
    days,
    loaded: rows.length,
    // more rows exist before this page: pass nextBefore as ?before=
    nextBefore: rows.length >= opts.limit ? rows.at(-1)?.ts ?? null : null,
    itemCounts: counts,
    member: member
      ? { nickname: member.nickname, space: member.space, verified: member.verified, parent: member.account_type === 'parent', status: member.status }
      : null,
  }
}
