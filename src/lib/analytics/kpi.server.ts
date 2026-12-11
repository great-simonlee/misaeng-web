import { inList, pointsRest, pointsRpc, PointsStoreError } from '@lib/points/rest.server'
import { getSupabaseProfile } from '@lib/supabase/profile.server'

import { addDays, BRAND, nyToday, refreshToday } from './reports.server'

/*
 * The simple ERP "KPI" page (owner 12-10): a few headline numbers, the most used screens, and a per-member summary
 * (Super Admin only). Headline numbers come from the nightly tables (metrics_daily, cohort_retention); screens and
 * members from supabase/analytics_users_summary.sql. Until that file is run here, the same answers are computed from
 * the raw events (bounded), so the page works either way.
 */

type MetricRow = { day: string; metric: string; value: number | string }

export type KpiCard = {
  key: string
  value: number | null
  prev: number | null
  /** oldest → newest */
  series: number[]
  /** 'day' | 'week' — what one sparkline point is */
  step: 'day' | 'week'
  unit?: 'percent'
}

export type ScreenRow = { screen: string; people: number; views: number }

export type MemberRow = {
  uid: string
  nickname: string | null
  email: string | null
  platform: string | null
  lastSeen: string
  sessions: number
  screens: number
  events: number
  activeDays: number
  topScreens: { screen: string; n: number }[]
  actions: Record<string, number>
}

const ACTION_EVENTS: Record<string, string> = {
  post_created: 'posts',
  comment_created: 'comments',
  post_liked: 'likes',
  post_saved: 'saves',
  listing_inquiry_sent: 'inquiries',
  review_created: 'reviews',
  job_apply_clicked: 'applies',
  coffee_chat_requested: 'coffee_chats',
  search_performed: 'searches',
  purchase_completed: 'purchases',
}

const cache = new Map<string, { at: number; data: unknown }>()
async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < ttlMs) return hit.data as T
  const data = await load()
  cache.set(key, { at: Date.now(), data })
  return data
}

const isMissingFunction = (error: unknown) => error instanceof PointsStoreError && error.setupRequired

/** Same rule as analytics_screen_key() in SQL: web paths lose their ids. */
export function screenKey(screen: string | null | undefined) {
  const s = (screen ?? '').trim() || 'unknown'
  return s.replace(/\/([0-9a-fA-F]{8}-[0-9a-fA-F-]{27,}|[0-9]{3,}|[A-Za-z0-9_-]{20,})(?=\/|$)/g, '/:id').slice(0, 120)
}

export function maskEmail(email: string | null | undefined) {
  const e = (email ?? '').trim()
  const at = e.indexOf('@')
  if (at < 1) return null
  const name = e.slice(0, at)
  return `${name.slice(0, Math.min(2, name.length))}${'*'.repeat(Math.max(1, Math.min(6, name.length - 2)))}${e.slice(at)}`
}

// MARK: raw-event fallback (before analytics_users_summary.sql is run)

type RawEvent = {
  user_id: string | null
  anonymous_id: string
  event: string
  platform: string
  session_id: string | null
  ts: string
  screen: string | null
  pscreen: string | null
}

const RAW_SELECT = 'user_id,anonymous_id,event,platform,session_id,ts,screen,pscreen:props->>screen'
const RAW_PAGE = 5000
const RAW_MAX = 50000

async function rawEvents(filter: string) {
  const out: RawEvent[] = []
  for (let offset = 0; offset < RAW_MAX; offset += RAW_PAGE) {
    const rows = await pointsRest<RawEvent[]>(
      `analytics_events?${filter}&brand=eq.${BRAND}&platform=neq.server&select=${RAW_SELECT}&order=ts.desc&limit=${RAW_PAGE}&offset=${offset}`,
    )
    out.push(...rows)
    if (rows.length < RAW_PAGE) break
  }
  return out
}

const internalUids = () =>
  cached('internal', 10 * 60_000, async () =>
    new Set((await pointsRest<{ uid: string }[]>('analytics_internal_uids?select=uid&limit=10000')).map((r) => r.uid)),
  )

/** UTC offset of New York on that day, e.g. "-05:00" (EST) / "-04:00" (EDT). */
function nyOffset(day: string) {
  const name =
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', timeZoneName: 'shortOffset' })
      .formatToParts(new Date(`${day}T12:00:00Z`))
      .find((p) => p.type === 'timeZoneName')?.value ?? 'GMT-5'
  const m = /GMT([+-])(\d{1,2})(?::(\d{2}))?/.exec(name)
  return m ? `${m[1]}${m[2].padStart(2, '0')}:${m[3] ?? '00'}` : '-05:00'
}

const windowStart = (days: number) => {
  const day = addDays(nyToday(), -(days - 1))
  return `${day}T00:00:00${nyOffset(day)}`
}
const rowScreen = (e: RawEvent) => screenKey(e.pscreen || e.screen)

// MARK: KPI summary

export async function kpiSummary() {
  return cached('kpi', 5 * 60_000, async () => {
    await refreshToday()
    const today = nyToday()
    const from = addDays(today, -60)
    const [rows, cohorts, screens] = await Promise.all([
      pointsRest<MetricRow[]>(
        `metrics_daily?brand=eq.${BRAND}&platform=eq.all&day=gte.${from}&metric=in.(dau,wau,signups,push_opens,purchases)&select=day,metric,value&order=day.asc&limit=5000`,
      ),
      pointsRest<{ cohort_week: string; week_n: number; users: number; retained: number }[]>(
        `cohort_retention?brand=eq.${BRAND}&week_n=in.(0,1)&cohort_week=gte.${addDays(today, -7 * 14)}&select=cohort_week,week_n,users,retained&order=cohort_week.asc&limit=200`,
      ),
      topScreens(7, 8),
    ])
    const value = (metric: string, day: string) => {
      const row = rows.find((r) => r.metric === metric && r.day === day)
      return row ? Number(row.value) : 0
    }
    const daily = (metric: string, n = 30) => Array.from({ length: n }, (_, i) => value(metric, addDays(today, -(n - 1) + i)))
    const sum = (metric: string, endOffset: number) =>
      Array.from({ length: 7 }, (_, i) => value(metric, addDays(today, -endOffset - i))).reduce((a, b) => a + b, 0)
    const rolling7 = (metric: string, n = 30) =>
      Array.from({ length: n }, (_, i) => sum(metric, n - 1 - i))

    // Week-1 retention: of a signup week, the share active in the following week (latest complete cohort first).
    const byWeek = new Map<string, { users: number; retained: number | null }>()
    for (const c of cohorts) {
      const row = byWeek.get(c.cohort_week) ?? { users: 0, retained: null }
      if (c.week_n === 0) row.users = c.users
      if (c.week_n === 1) row.retained = c.retained
      byWeek.set(c.cohort_week, row)
    }
    const retention = [...byWeek.entries()]
      .filter(([, r]) => r.retained !== null && r.users > 0)
      .map(([week, r]) => ({ week, rate: Math.round(((r.retained as number) / r.users) * 1000) / 1000, users: r.users }))

    const cards: KpiCard[] = [
      { key: 'dau', value: value('dau', today), prev: value('dau', addDays(today, -7)), series: daily('dau'), step: 'day' },
      { key: 'wau', value: value('wau', today), prev: value('wau', addDays(today, -7)), series: daily('wau'), step: 'day' },
      { key: 'signups_7d', value: sum('signups', 0), prev: sum('signups', 7), series: rolling7('signups'), step: 'day' },
      {
        key: 'week1_retention',
        value: retention.at(-1)?.rate ?? null,
        prev: retention.at(-2)?.rate ?? null,
        series: retention.slice(-10).map((r) => r.rate),
        step: 'week',
        unit: 'percent',
      },
      { key: 'push_opens_7d', value: sum('push_opens', 0), prev: sum('push_opens', 7), series: rolling7('push_opens'), step: 'day' },
      { key: 'purchases_7d', value: sum('purchases', 0), prev: sum('purchases', 7), series: rolling7('purchases'), step: 'day' },
    ]
    return {
      asOf: today,
      dauYesterday: value('dau', addDays(today, -1)),
      dauYesterdayPrev: value('dau', addDays(today, -8)),
      retentionCohort: retention.at(-1) ?? null,
      cards,
      topScreens: screens,
      hasData: rows.length > 0 || screens.length > 0,
    }
  })
}

export async function topScreens(days: number, limit: number): Promise<ScreenRow[]> {
  try {
    const rows = await pointsRpc<{ screen: string; people: number; views: number }[]>('analytics_top_screens', {
      p_days: days,
      p_limit: limit,
      p_brand: BRAND,
    })
    return rows.map((r) => ({ screen: r.screen, people: Number(r.people), views: Number(r.views) }))
  } catch (error) {
    if (!isMissingFunction(error)) throw error
  }
  const [events, internal] = await Promise.all([
    rawEvents(`event=eq.screen_viewed&ts=gte.${encodeURIComponent(windowStart(days))}`),
    internalUids(),
  ])
  const by = new Map<string, { people: Set<string>; views: number }>()
  for (const e of events) {
    if (e.user_id && internal.has(e.user_id)) continue
    const key = rowScreen(e)
    const row = by.get(key) ?? { people: new Set<string>(), views: 0 }
    row.people.add(e.user_id || `anon:${e.anonymous_id}`)
    row.views++
    by.set(key, row)
  }
  return [...by.entries()]
    .map(([screen, r]) => ({ screen, people: r.people.size, views: r.views }))
    .sort((a, b) => b.people - a.people || b.views - a.views)
    .slice(0, limit)
}

// MARK: members (Super Admin only)

type SqlMember = {
  user_id: string
  email: string | null
  platform: string | null
  last_seen: string
  sessions: number
  screens: number
  events: number
  active_days: number
  top_screens: { screen: string; n: number }[] | null
  actions: Record<string, number> | null
}

async function membersFromRaw(days: number): Promise<SqlMember[]> {
  const [events, internal] = await Promise.all([
    rawEvents(`user_id=not.is.null&ts=gte.${encodeURIComponent(windowStart(days))}`),
    internalUids(),
  ])
  const by = new Map<
    string,
    { platforms: Map<string, number>; last: string; sessions: Set<string>; screens: Map<string, number>; views: number; events: number; days: Set<string>; actions: Record<string, number> }
  >()
  for (const e of events) {
    const uid = e.user_id as string
    if (internal.has(uid)) continue
    const row = by.get(uid) ?? { platforms: new Map(), last: e.ts, sessions: new Set(), screens: new Map(), views: 0, events: 0, days: new Set(), actions: {} as Record<string, number> }
    row.events++
    if (e.ts > row.last) row.last = e.ts
    row.platforms.set(e.platform, (row.platforms.get(e.platform) ?? 0) + 1)
    if (e.session_id) row.sessions.add(e.session_id)
    row.days.add(new Date(e.ts).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }))
    if (e.event === 'screen_viewed') {
      row.views++
      const key = rowScreen(e)
      row.screens.set(key, (row.screens.get(key) ?? 0) + 1)
    }
    const action = ACTION_EVENTS[e.event]
    if (action) row.actions[action] = (row.actions[action] ?? 0) + 1
    by.set(uid, row)
  }
  const uids = [...by.keys()]
  const emails = new Map<string, string | null>()
  for (let i = 0; i < uids.length; i += 100) {
    const chunk = uids.slice(i, i + 100)
    const rows = await pointsRest<{ uid: string; email: string | null }[]>(`auth_accounts?uid=in.${inList(chunk)}&select=uid,email`)
    for (const r of rows) emails.set(r.uid, r.email)
  }
  return [...by.entries()]
    .map(([uid, r]) => ({
      user_id: uid,
      email: emails.get(uid) ?? null,
      platform: [...r.platforms.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
      last_seen: r.last,
      sessions: r.sessions.size,
      screens: r.views,
      events: r.events,
      active_days: r.days.size,
      top_screens: [...r.screens.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3).map(([screen, n]) => ({ screen, n })),
      actions: r.actions,
    }))
    .sort((a, b) => (a.last_seen < b.last_seen ? 1 : -1))
}

const loadMembers = (days: number) =>
  cached(`members:${days}`, 2 * 60_000, async () => {
    try {
      return await pointsRpc<SqlMember[]>('analytics_users_summary', { p_days: days, p_brand: BRAND })
    } catch (error) {
      if (!isMissingFunction(error)) throw error
      return membersFromRaw(days)
    }
  })

const nicknames = new Map<string, { at: number; nickname: string | null }>()
async function nicknameOf(uid: string) {
  const hit = nicknames.get(uid)
  if (hit && Date.now() - hit.at < 30 * 60_000) return hit.nickname
  const profile = await getSupabaseProfile(uid).catch(() => null)
  const nickname = profile?.nickname?.trim() || null
  nicknames.set(uid, { at: Date.now(), nickname })
  return nickname
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>) {
  const out: R[] = new Array(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++
        out[i] = await fn(items[i])
      }
    }),
  )
  return out
}

export type MembersSort = 'last_seen' | 'sessions' | 'screens'

export async function membersSummary(input: { days: number; sort: MembersSort; q: string; offset: number; limit: number }) {
  await refreshToday()
  const all = await loadMembers(input.days)
  let rows = all
  const q = input.q.trim().toLowerCase()
  if (q) {
    // nickname search needs every active member's nickname (cached 30 minutes)
    const names = await mapLimit(all, 16, (m) => nicknameOf(m.user_id))
    rows = all.filter((m, i) => m.user_id.toLowerCase() === q || (m.email ?? '').toLowerCase().includes(q) || (names[i] ?? '').toLowerCase().includes(q))
  }
  const sorted = [...rows].sort((a, b) => {
    if (input.sort === 'sessions') return Number(b.sessions) - Number(a.sessions) || (a.last_seen < b.last_seen ? 1 : -1)
    if (input.sort === 'screens') return Number(b.screens) - Number(a.screens) || (a.last_seen < b.last_seen ? 1 : -1)
    return a.last_seen < b.last_seen ? 1 : -1
  })
  const page = sorted.slice(input.offset, input.offset + input.limit)
  const names = await mapLimit(page, 16, (m) => nicknameOf(m.user_id))
  const members: MemberRow[] = page.map((m, i) => ({
    uid: m.user_id,
    nickname: names[i],
    email: maskEmail(m.email),
    platform: m.platform,
    lastSeen: m.last_seen,
    sessions: Number(m.sessions),
    screens: Number(m.screens),
    events: Number(m.events),
    activeDays: Number(m.active_days),
    topScreens: (m.top_screens ?? []).map((s) => ({ screen: s.screen, n: Number(s.n) })),
    actions: Object.fromEntries(Object.entries(m.actions ?? {}).map(([k, v]) => [k, Number(v)])),
  }))
  return { days: input.days, total: rows.length, activeTotal: all.length, offset: input.offset, limit: input.limit, sort: input.sort, members }
}

type SqlMemberDetail = {
  last_seen: string | null
  sessions: number
  screens: number
  events: number
  platforms: { platform: string; events: number }[]
  days: { day: string; events: number; screens: number; sessions: number }[]
  top_screens: { screen: string; n: number }[]
  recent: { ts: string; screen: string; platform: string }[]
  actions: Record<string, number> | null
}

async function memberDetailFromRaw(uid: string, days: number): Promise<SqlMemberDetail> {
  const events = await rawEvents(`user_id=eq.${encodeURIComponent(uid)}&ts=gte.${encodeURIComponent(windowStart(days))}`)
  const perDay = new Map<string, { events: number; screens: number; sessions: Set<string> }>()
  const platforms = new Map<string, number>()
  const screens = new Map<string, number>()
  const sessions = new Set<string>()
  const actions: Record<string, number> = {}
  const recent: SqlMemberDetail['recent'] = []
  for (const e of events) {
    const day = new Date(e.ts).toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
    const d = perDay.get(day) ?? { events: 0, screens: 0, sessions: new Set<string>() }
    d.events++
    if (e.session_id) {
      d.sessions.add(e.session_id)
      sessions.add(e.session_id)
    }
    platforms.set(e.platform, (platforms.get(e.platform) ?? 0) + 1)
    if (e.event === 'screen_viewed') {
      d.screens++
      const key = rowScreen(e)
      screens.set(key, (screens.get(key) ?? 0) + 1)
      if (recent.length < 20) recent.push({ ts: e.ts, screen: key, platform: e.platform }) // newest first
    }
    const action = ACTION_EVENTS[e.event]
    if (action) actions[action] = (actions[action] ?? 0) + 1
    perDay.set(day, d)
  }
  return {
    last_seen: events[0]?.ts ?? null,
    sessions: sessions.size,
    screens: [...screens.values()].reduce((a, b) => a + b, 0),
    events: events.length,
    platforms: [...platforms.entries()].sort((a, b) => b[1] - a[1]).map(([platform, n]) => ({ platform, events: n })),
    days: [...perDay.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([day, d]) => ({ day, events: d.events, screens: d.screens, sessions: d.sessions.size })),
    top_screens: [...screens.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 10).map(([screen, n]) => ({ screen, n })),
    recent,
    actions,
  }
}

/** One member's summary (Super Admin only; every view is logged like the timeline). */
export async function memberSummary(uid: string, viewer: string, days: number) {
  await pointsRest('analytics_timeline_views', {
    method: 'POST',
    body: JSON.stringify({ viewer_email: viewer.toLowerCase(), target_uid: uid }),
    prefer: 'return=minimal',
  })
  let detail: SqlMemberDetail
  try {
    detail = await pointsRpc<SqlMemberDetail>('analytics_user_summary', { p_uid: uid, p_days: days, p_brand: BRAND })
  } catch (error) {
    if (!isMissingFunction(error)) throw error
    detail = await memberDetailFromRaw(uid, days)
  }
  const [nickname, account] = await Promise.all([
    nicknameOf(uid),
    pointsRest<{ email: string | null }[]>(`auth_accounts?uid=eq.${encodeURIComponent(uid)}&select=email&limit=1`).catch(() => []),
  ])
  const today = nyToday()
  const byDay = new Map((detail.days ?? []).map((d) => [String(d.day).slice(0, 10), d]))
  return {
    uid,
    nickname,
    email: maskEmail(account[0]?.email),
    days,
    lastSeen: detail.last_seen,
    sessions: Number(detail.sessions ?? 0),
    screens: Number(detail.screens ?? 0),
    events: Number(detail.events ?? 0),
    platforms: (detail.platforms ?? []).map((p) => ({ platform: p.platform, events: Number(p.events) })),
    // every day of the window, oldest first (zeros included) — the visit heatmap
    activity: Array.from({ length: days }, (_, i) => {
      const day = addDays(today, -(days - 1) + i)
      const d = byDay.get(day)
      return { day, events: Number(d?.events ?? 0), screens: Number(d?.screens ?? 0), sessions: Number(d?.sessions ?? 0) }
    }),
    topScreens: (detail.top_screens ?? []).map((s) => ({ screen: s.screen, n: Number(s.n) })),
    recent: (detail.recent ?? []).map((r) => ({ ts: r.ts, screen: r.screen, platform: r.platform })),
    actions: Object.fromEntries(Object.entries(detail.actions ?? {}).map(([k, v]) => [k, Number(v)])),
  }
}
