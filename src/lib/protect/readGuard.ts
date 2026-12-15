/**
 * Anti-scraping read guard (owner 2026-12-15) — the pure part (no I/O), so it can be unit tested.
 * readGuard.server.ts wraps it for the routes (429 responses, flag rows, team alert).
 *
 * Every read of review-type content (GET /api/community list / search / detail, /api/companies/{slug}/reviews) is
 * counted per member (uid) AND per IP — the stricter one wins. misaeng.com runs as one pm2 process, so in-memory
 * windows are enough (same as /api/contact and /api/translate).
 *
 * Limits are set for people: someone reading reviews opens maybe 5–10 a minute and a few hundred on a very long day.
 * IPs get double the member limit (campus / office NAT share one address).
 *
 * Scraping signals (any one → the subject is slowed down for an hour + flagged for the Super Admin, never banned):
 *   burst_details   > 40 distinct posts opened in 10 minutes
 *   bulk_details    > 400 distinct posts opened in 24 hours
 *   id_enumeration  > 15 unknown post ids in 10 minutes (guessing ids)
 *   machine_timing  20+ detail opens in a row at a near-constant pace (< 6 s apart, spread < 15 % of the mean)
 *   headless_ua     a scripted / headless user agent (curl, python-requests, HeadlessChrome, puppeteer …)
 *   no_app_headers  a Bearer token (only the apps send one) without the apps' x-locale header
 *   rate_limited    hit a hard limit 5+ times in 10 minutes
 * Slowed down = 1 detail per 15 s and 1 list / search per 5 s, for an hour after the last signal.
 */

export type ReadKind = 'detail' | 'list' | 'search'

export type Limit = { max: number; windowMs: number }

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

export const READ_LIMITS: Record<ReadKind, { member: Limit[]; ip: Limit[] }> = {
  detail: {
    member: [
      { max: 30, windowMs: MINUTE },
      { max: 400, windowMs: HOUR },
      { max: 1500, windowMs: DAY },
    ],
    ip: [
      { max: 60, windowMs: MINUTE },
      { max: 800, windowMs: HOUR },
      { max: 3000, windowMs: DAY },
    ],
  },
  list: {
    member: [
      { max: 60, windowMs: MINUTE },
      { max: 1200, windowMs: HOUR },
    ],
    ip: [
      { max: 120, windowMs: MINUTE },
      { max: 2400, windowMs: HOUR },
    ],
  },
  search: {
    member: [
      { max: 30, windowMs: MINUTE },
      { max: 400, windowMs: HOUR },
    ],
    ip: [
      { max: 60, windowMs: MINUTE },
      { max: 800, windowMs: HOUR },
    ],
  },
}

/** While flagged: one detail per 15 s, one list / search per 5 s */
export const SLOWED_LIMITS: Record<ReadKind, Limit> = {
  detail: { max: 1, windowMs: 15_000 },
  list: { max: 1, windowMs: 5_000 },
  search: { max: 1, windowMs: 5_000 },
}
export const SLOWDOWN_MS = HOUR

export const SIGNAL_RULES = {
  burstDistinct: { max: 40, windowMs: 10 * MINUTE },
  bulkDistinct: { max: 400, windowMs: DAY },
  misses: { max: 15, windowMs: 10 * MINUTE },
  timing: { runs: 20, maxGapMs: 6_000, maxSpread: 0.15 },
  limited: { max: 5, windowMs: 10 * MINUTE },
}

export type ScrapeSignal =
  | 'burst_details'
  | 'bulk_details'
  | 'id_enumeration'
  | 'machine_timing'
  | 'headless_ua'
  | 'no_app_headers'
  | 'rate_limited'

const BOT_UA =
  /headlesschrome|phantomjs|puppeteer|playwright|selenium|webdriver|python-requests|python-urllib|aiohttp|httpx|scrapy|curl\/|wget|go-http-client|axios\/|node-fetch|undici|got \(|libwww-perl|java\/\d|httpclient|postmanruntime|insomnia|bot\b|crawler|spider|scraper/i

/** A scripted or headless client (the apps send CFNetwork / okhttp user agents, browsers a normal one). */
export function isHeadlessUserAgent(userAgent: string | null | undefined): boolean {
  const ua = String(userAgent || '').trim()
  if (!ua) return true
  return BOT_UA.test(ua)
}

/** Sliding-window counter keyed by string. `check` counts the hit only when it is allowed. */
export class WindowCounter {
  private readonly hits = new Map<string, number[]>()
  private readonly longestMs: number
  constructor(longestMs: number) {
    this.longestMs = longestMs
  }

  /** null = allowed (and counted); otherwise ms until the oldest hit in the full window expires. */
  check(key: string, limits: Limit[], now = Date.now()): number | null {
    const list = (this.hits.get(key) || []).filter((at) => now - at < this.longestMs)
    for (const limit of limits) {
      const inWindow = list.filter((at) => now - at < limit.windowMs)
      if (inWindow.length >= limit.max) {
        this.hits.set(key, list)
        return Math.max(1000, limit.windowMs - (now - inWindow[0]))
      }
    }
    list.push(now)
    this.hits.set(key, list)
    this.sweep(now)
    return null
  }

  /** Counts a hit without a limit (signals). Returns how many hits are in `windowMs`. */
  add(key: string, windowMs: number, now = Date.now()): number {
    const list = (this.hits.get(key) || []).filter((at) => now - at < this.longestMs)
    list.push(now)
    this.hits.set(key, list)
    this.sweep(now)
    return list.filter((at) => now - at < windowMs).length
  }

  times(key: string, now = Date.now()): number[] {
    return (this.hits.get(key) || []).filter((at) => now - at < this.longestMs)
  }

  private sweep(now: number) {
    if (this.hits.size <= 20_000) return
    for (const [k, list] of this.hits) {
      if (!list.some((at) => now - at < this.longestMs)) this.hits.delete(k)
    }
  }
}

/** Distinct ids opened per subject, with the time each was first opened. */
export class DistinctCounter {
  private readonly seen = new Map<string, Map<string, number>>()
  private readonly windowMs: number
  constructor(windowMs: number) {
    this.windowMs = windowMs
  }

  add(subject: string, id: string, now = Date.now()): void {
    let ids = this.seen.get(subject)
    if (!ids) {
      ids = new Map()
      this.seen.set(subject, ids)
    }
    if (!ids.has(id)) ids.set(id, now)
    for (const [key, at] of ids) if (now - at >= this.windowMs) ids.delete(key)
    if (this.seen.size > 20_000) {
      for (const [key, map] of this.seen) {
        if (![...map.values()].some((at) => now - at < this.windowMs)) this.seen.delete(key)
      }
    }
  }

  count(subject: string, withinMs: number, now = Date.now()): number {
    const ids = this.seen.get(subject)
    if (!ids) return 0
    let n = 0
    for (const at of ids.values()) if (now - at < withinMs) n += 1
    return n
  }

  sample(subject: string, n = 5): string[] {
    return [...(this.seen.get(subject)?.keys() ?? [])].slice(-n)
  }
}

/** True when the last `runs` detail opens came at a near-constant pace (a script with a fixed delay). */
export function looksMachineTimed(times: number[], rule = SIGNAL_RULES.timing): boolean {
  if (times.length < rule.runs) return false
  const recent = times.slice(-rule.runs)
  const gaps: number[] = []
  for (let i = 1; i < recent.length; i += 1) gaps.push(recent[i] - recent[i - 1])
  const mean = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length
  if (mean <= 0 || mean > rule.maxGapMs) return false
  const variance = gaps.reduce((sum, gap) => sum + (gap - mean) ** 2, 0) / gaps.length
  return Math.sqrt(variance) / mean < rule.maxSpread
}

export function retryAfterSeconds(ms: number): number {
  return Math.max(1, Math.ceil(ms / 1000))
}
