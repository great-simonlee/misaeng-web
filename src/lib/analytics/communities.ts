/*
 * Community spaces in analytics (owner 12-15) — pure helpers, no server imports (tested by communities.test.mjs).
 * The SQL side is supabase/analytics_communities.sql; communities.server.ts reads it and uses these to shape the ERP
 * answers: KPI cards per space, the item ids an event points at, a readable label per event, and one member's
 * activity grouped by New York day and session.
 */

/** Same list and order as COMMUNITY_SPACES (src/lib/community/space.ts; checked at compile time in communities.server.ts). */
export const ANALYTICS_SPACES = ['ko', 'vi', 'cn', 'tw', 'ja', 'th', 'global'] as const
export type AnalyticsSpace = (typeof ANALYTICS_SPACES)[number]

export function parseSpaceFilter(value: string | null | undefined): AnalyticsSpace | 'all' {
  const v = String(value ?? '').trim().toLowerCase()
  return (ANALYTICS_SPACES as readonly string[]).includes(v) ? (v as AnalyticsSpace) : 'all'
}

// MARK: dates (New York days as YYYY-MM-DD)

export const addDay = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export const nyDay = (iso: string | number | Date) =>
  new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/New_York' })

// MARK: KPI cards per space

export type SpaceMemberRow = { space: string; members: number; unpicked: number; verified: number; new_1d: number; new_7d: number; new_30d: number }
export type SpacePremiumRow = { space: string; paid: number; any: number }
export type SpaceMetricRow = { day: string; space: string; metric: string; value: number | string }

/** People counted over a window: the value on the window's last day. */
const LEVEL = ['dau', 'wau', 'mau', 'active_wau', 'engaged_wau'] as const
/** Things that happen: summed over the window. */
export const SPACE_COUNT_METRICS = [
  'signups', 'verifications', 'new_posts', 'feed_posts', 'comments', 'likes', 'saves', 'inquiries', 'reviews',
  'purchases', 'push_opens', 'coffee_chats', 'job_views', 'job_applies', 'company_views', 'listing_views',
  'post_views', 'screen_views', 'searches',
] as const
const RATES = ['d1_retention', 'd7_retention', 'd30_retention'] as const

export type SpaceCard = {
  space: AnalyticsSpace
  members: number
  /** members who have not picked a space yet (they see the Korean feed, so they are counted in ko) */
  unpicked: number
  verified: number
  /** verified / members, 0–1, null without members */
  verifiedRate: number | null
  premiumPaid: number
  premiumAny: number
  newMembers: { d1: number; d7: number; d30: number }
  /** dau = today, the rest = window */
  kpis: Record<string, number | null>
  prev: Record<string, number | null>
  /** oldest → newest, one point per day of the last 30 */
  series: { day: string; dau: number; wau: number; engaged_wau: number; signups: number }[]
}

const num = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

/**
 * One card per space (every space, even an empty one), from the analytics_communities_page() answer. `days` = the
 * window for counts (7 or 28); `prev` = the window before it. Retention = average of the daily values in the window.
 */
export function buildSpaceCards(input: {
  today: string
  days: number
  members: SpaceMemberRow[]
  premium: SpacePremiumRow[]
  metrics: SpaceMetricRow[]
}): SpaceCard[] {
  const { today, days } = input
  const by = new Map<string, number>()
  for (const r of input.metrics) by.set(`${r.space}|${r.metric}|${String(r.day).slice(0, 10)}`, num(r.value))
  const has = (space: string, metric: string, day: string) => by.has(`${space}|${metric}|${day}`)
  const val = (space: string, metric: string, day: string) => by.get(`${space}|${metric}|${day}`) ?? 0

  const windowOf = (space: string, end: string) => {
    const out: Record<string, number | null> = {}
    const start = addDay(end, -(days - 1))
    for (const m of LEVEL) {
      // today's row can be missing until the live rollup has run: fall back to the day before
      out[m] = has(space, m, end) ? val(space, m, end) : val(space, m, addDay(end, -1))
    }
    for (const m of SPACE_COUNT_METRICS) {
      let sum = 0
      for (let d = start; d <= end; d = addDay(d, 1)) sum += val(space, m, d)
      out[m] = sum
    }
    for (const m of RATES) {
      const values: number[] = []
      for (let d = start; d <= end; d = addDay(d, 1)) if (has(space, m, d)) values.push(val(space, m, d))
      out[m] = values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 1000) / 1000 : null
    }
    out.stickiness = out.mau ? Math.round(((out.dau ?? 0) / out.mau) * 1000) / 1000 : null
    return out
  }

  return ANALYTICS_SPACES.map((space) => {
    const m = input.members.find((r) => r.space === space)
    const p = input.premium.find((r) => r.space === space)
    const members = num(m?.members)
    const verified = num(m?.verified)
    const series: SpaceCard['series'] = []
    for (let i = 29; i >= 0; i--) {
      const day = addDay(today, -i)
      series.push({ day, dau: val(space, 'dau', day), wau: val(space, 'wau', day), engaged_wau: val(space, 'engaged_wau', day), signups: val(space, 'signups', day) })
    }
    return {
      space,
      members,
      unpicked: num(m?.unpicked),
      verified,
      verifiedRate: members ? Math.round((verified / members) * 1000) / 1000 : null,
      premiumPaid: num(p?.paid),
      premiumAny: num(p?.any),
      newMembers: { d1: num(m?.new_1d), d7: num(m?.new_7d), d30: num(m?.new_30d) },
      kpis: windowOf(space, today),
      prev: windowOf(space, addDay(today, -days)),
      series,
    }
  })
}

// MARK: what an event points at

export type ItemKind = 'post' | 'housing' | 'company' | 'job' | 'visa_news'
export type ItemRef = { kind: ItemKind; id: string; postType?: string }

export const itemKey = (ref: { kind: string; id: string }) => `${ref.kind}:${ref.id}`

const POST_KINDS: Record<string, ItemKind> = { housing: 'housing', visa_news: 'visa_news' }
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : null)

/** The listing / post / company / job an event is about (props come from shared/tracking/events.json). */
export function eventRef(event: string, props: Record<string, unknown> | null | undefined): ItemRef | null {
  const p = props ?? {}
  switch (event) {
    case 'post_viewed':
    case 'post_saved': {
      const id = str(p.post_id)
      if (!id) return null
      const postType = str(p.post_type) ?? 'community'
      return { kind: POST_KINDS[postType] ?? 'post', id, postType }
    }
    case 'comment_created':
    case 'post_liked': {
      const id = str(p.post_id)
      return id ? { kind: 'post', id } : null
    }
    case 'review_unlocked': {
      const id = str(p.review_id)
      return id ? { kind: 'post', id, postType: 'review' } : null
    }
    case 'listing_inquiry_sent': {
      const id = str(p.listing_id)
      if (!id) return null
      return p.listing_type === 'market' ? { kind: 'post', id, postType: 'market' } : { kind: 'housing', id, postType: 'housing' }
    }
    case 'company_viewed':
    case 'company_followed': {
      const id = str(p.company_id)
      return id ? { kind: 'company', id } : null
    }
    case 'job_viewed':
    case 'job_apply_clicked': {
      const id = str(p.job_id)
      return id ? { kind: 'job', id } : null
    }
    default:
      return null
  }
}

// MARK: readable events

export type ActivityKind = 'view' | 'action' | 'screen' | 'visit' | 'other'

const TYPE_NAMES: Record<string, string> = {
  community: 'post',
  housing: 'housing listing',
  roommate: 'roommate post',
  sublet: 'sublet post',
  market: 'market item',
  review: 'review',
  visa_news: 'visa news',
  food: 'food spot',
}

/** "Viewed housing listing", "Opened a job application" … (English: the ERP is English-only). */
export function describeEvent(event: string, props: Record<string, unknown> | null | undefined): { kind: ActivityKind; label: string } {
  const p = props ?? {}
  const typeName = TYPE_NAMES[String(p.post_type ?? '')] ?? 'post'
  switch (event) {
    case 'post_viewed':
      return { kind: 'view', label: `Viewed ${typeName}` }
    case 'company_viewed':
      return { kind: 'view', label: 'Viewed company' }
    case 'job_viewed':
      return { kind: 'view', label: 'Viewed job posting' }
    case 'screen_viewed':
      return { kind: 'screen', label: 'Opened screen' }
    case 'tab_switched':
      return { kind: 'screen', label: 'Switched tab' }
    case 'app_opened':
      return { kind: 'visit', label: p.source === 'push' ? 'Opened the app from a push' : p.source === 'link' ? 'Opened the app from a link' : 'Opened the app' }
    case 'push_opened':
      return { kind: 'visit', label: 'Opened a push' }
    case 'login_completed':
      return { kind: 'visit', label: 'Logged in' }
    case 'signup_completed':
      return { kind: 'action', label: 'Signed up' }
    case 'verification_completed':
      return { kind: 'action', label: p.type === 'work' ? 'Verified workplace' : 'Verified school' }
    case 'job_apply_clicked':
      return { kind: 'action', label: 'Opened a job application' }
    case 'company_followed':
      return { kind: 'action', label: 'Followed company' }
    case 'post_created':
      return { kind: 'action', label: `Posted${p.board ? ` in ${String(p.board)}` : ''}` }
    case 'comment_created':
      return { kind: 'action', label: 'Commented' }
    case 'post_liked':
      return { kind: 'action', label: 'Liked' }
    case 'post_saved':
      return { kind: 'action', label: `Saved ${typeName}` }
    case 'listing_inquiry_sent':
      return { kind: 'action', label: p.listing_type === 'market' ? 'Asked about market item' : 'Sent housing inquiry' }
    case 'review_created':
      return { kind: 'action', label: 'Wrote a review' }
    case 'review_unlocked':
      return { kind: 'action', label: 'Unlocked a review' }
    case 'coffee_chat_requested':
      return { kind: 'action', label: 'Requested a coffee chat' }
    case 'points_earned':
      return { kind: 'other', label: 'Earned points' }
    case 'points_spent':
      return { kind: 'action', label: 'Spent points' }
    case 'search_performed':
      return { kind: 'action', label: 'Searched' }
    case 'filter_applied':
      return { kind: 'action', label: 'Filtered' }
    case 'purchase_completed':
      return { kind: 'action', label: 'Bought Premium' }
    case 'paywall_viewed':
      return { kind: 'other', label: 'Saw the Premium paywall' }
    case 'push_permission':
      return { kind: 'other', label: 'Push permission' }
    case 'error_shown':
      return { kind: 'other', label: 'Saw an error' }
    default:
      return { kind: 'other', label: event }
  }
}

/** Small extra line (search text, filter, points …), never message bodies. */
export function eventDetail(event: string, props: Record<string, unknown> | null | undefined): string | null {
  const p = props ?? {}
  switch (event) {
    case 'search_performed':
      return [str(p.query) ? `“${str(p.query)}”` : null, str(p.board), p.result_count !== undefined ? `${num(p.result_count)} results` : null]
        .filter(Boolean)
        .join(' · ') || null
    case 'filter_applied':
      return [str(p.board), str(p.filter), str(p.value)].filter(Boolean).join(' · ') || null
    case 'tab_switched':
      return str(p.tab)
    case 'points_earned':
    case 'points_spent':
      return [str(p.reason), p.amount !== undefined ? `${num(p.amount)} P` : null].filter(Boolean).join(' · ') || null
    case 'purchase_completed':
      return [str(p.product), str(p.plan), str(p.source)].filter(Boolean).join(' · ') || null
    case 'push_opened':
      return str(p.push_type)
    case 'paywall_viewed':
      return str(p.from)
    case 'error_shown':
      return [str(p.screen), str(p.code)].filter(Boolean).join(' · ') || null
    case 'push_permission':
      return str(p.status)
    case 'post_viewed':
    case 'company_viewed':
    case 'job_viewed':
      return str(p.from) ? `from ${str(p.from)}` : null
    default:
      return null
  }
}

// MARK: one member's activity

export type ActivityFilter = 'all' | 'views' | 'actions' | 'screens'
export const ACTIVITY_FILTERS: readonly ActivityFilter[] = ['all', 'views', 'actions', 'screens']

export type RawActivityRow = {
  ts: string
  event: string
  platform: string
  screen: string | null
  session_id: string | null
  props: Record<string, unknown> | null
  signed_in: boolean
}

export type ItemTitle = { title: string; subtitle?: string | null; type?: string | null }

export type ActivityEntry = {
  ts: string
  event: string
  kind: ActivityKind
  label: string
  platform: string
  /** raw screen key (app screen name or web path) — the ERP turns it into a readable name */
  screen: string | null
  item: { kind: ItemKind; id: string; type: string | null; title: string | null; subtitle: string | null } | null
  detail: string | null
  dwellMs: number | null
  signedIn: boolean
}

export type ActivitySession = { id: string; start: string; end: string; platform: string; events: ActivityEntry[] }
export type ActivityDay = { day: string; events: number; sessions: ActivitySession[] }

/** Event matches the filter (views = listings/posts/companies/jobs opened; screens = screens/tabs; actions = the rest a member does). */
export function matchesFilter(kind: ActivityKind, filter: ActivityFilter) {
  if (filter === 'all') return true
  if (filter === 'views') return kind === 'view'
  if (filter === 'screens') return kind === 'screen'
  return kind === 'action'
}

const SESSION_GAP_MS = 30 * 60_000

export function toEntry(row: RawActivityRow, titles: Map<string, ItemTitle>): ActivityEntry {
  const props = row.props ?? {}
  const { kind, label } = describeEvent(row.event, props)
  const ref = eventRef(row.event, props)
  const t = ref ? titles.get(itemKey(ref)) : undefined
  const screen = row.event === 'screen_viewed' ? str(props.screen) ?? row.screen : row.screen
  const dwell = num(props.dwell_ms)
  return {
    ts: row.ts,
    event: row.event,
    kind,
    label,
    platform: row.platform,
    screen: screen ?? null,
    item: ref
      ? { kind: ref.kind, id: ref.id, type: ref.postType ?? t?.type ?? ref.kind, title: t?.title ?? null, subtitle: t?.subtitle ?? null }
      : null,
    detail: eventDetail(row.event, props),
    dwellMs: dwell > 0 ? Math.min(dwell, 3_600_000) : null,
    signedIn: row.signed_in,
  }
}

/**
 * Rows newest first → New York days (newest first) → sessions (newest first; the app's session id, or a 30-minute gap
 * when there is none) → events (newest first).
 */
export function groupActivity(rows: RawActivityRow[], titles: Map<string, ItemTitle>, filter: ActivityFilter = 'all'): ActivityDay[] {
  const sorted = [...rows].sort((a, b) => (a.ts < b.ts ? 1 : a.ts > b.ts ? -1 : 0))
  const days: ActivityDay[] = []
  let gapSession = 0
  let lastTs: number | null = null
  for (const row of sorted) {
    const t = Date.parse(row.ts)
    const entry = toEntry(row, titles)
    // sessions are split on the unfiltered stream so a filter never merges two visits
    if (!row.session_id && (lastTs === null || lastTs - t > SESSION_GAP_MS)) gapSession++
    lastTs = t
    if (!matchesFilter(entry.kind, filter)) continue
    const day = nyDay(t)
    let d = days.at(-1)
    if (!d || d.day !== day) {
      d = { day, events: 0, sessions: [] }
      days.push(d)
    }
    const sid = row.session_id || `gap-${gapSession}`
    let s = d.sessions.find((x) => x.id === sid)
    if (!s) {
      s = { id: sid, start: row.ts, end: row.ts, platform: row.platform, events: [] }
      d.sessions.push(s)
    }
    s.events.push(entry)
    if (row.ts < s.start) s.start = row.ts
    if (row.ts > s.end) s.end = row.ts
    d.events++
  }
  for (const d of days) d.sessions.sort((a, b) => (a.end < b.end ? 1 : a.end > b.end ? -1 : 0))
  return days
}

/** "Studio · $2,450/mo · LIC" style line from parts (empty parts dropped). */
export const joinParts = (...parts: (string | number | null | undefined | false)[]) =>
  parts.filter((p) => p !== null && p !== undefined && p !== false && String(p).trim() !== '').map(String).join(' · ')

/** First non-empty line of a post (title, else description / html), at most 80 characters. */
export function firstLine(...texts: (string | null | undefined)[]): string | null {
  for (const text of texts) {
    const plain = String(text ?? '')
      .replace(/<(br|\/p|\/div|\/li|\/h\d)\b[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .split(/\r?\n/)
      .map((l) => l.replace(/\s+/g, ' ').trim())
      .find(Boolean)
    if (plain) return plain.length > 80 ? `${plain.slice(0, 79)}…` : plain
  }
  return null
}
