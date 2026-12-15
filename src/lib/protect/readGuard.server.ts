import { NextResponse } from 'next/server'

import { isMisaengEmail } from '@lib/constants/nyc'
import { getClientIp, getClientUserAgent } from '@lib/consent/requestMeta'
import { isAlwaysVerifiedEmail } from '@lib/verification/memberGate.server'

import {
  DistinctCounter,
  isHeadlessUserAgent,
  looksMachineTimed,
  READ_LIMITS,
  retryAfterSeconds,
  SIGNAL_RULES,
  SLOWDOWN_MS,
  SLOWED_LIMITS,
  WindowCounter,
  type ReadKind,
  type ScrapeSignal,
} from './readGuard'
import { recordScrapeFlag } from './securityFlags.server'

/**
 * Anti-scraping guard for review-type reads (owner 2026-12-15). Rules and limits: readGuard.ts.
 *
 *   const limited = guardContentRead(request, { kind: 'detail', user, postId })
 *   if (limited) return limited
 *
 * → null (go ahead) or a 429 { error, code: 'RATE_LIMITED', retryAfter } with a Retry-After header.
 * The team (@misaeng.com) and the App Store review account are never limited. Synchronous apart from the flag write,
 * which runs in the background and never fails the request.
 */

export const RATE_LIMITED_CODE = 'RATE_LIMITED'

const DAY = 24 * 60 * 60 * 1000

const counters = new WindowCounter(DAY)
const signalHits = new WindowCounter(DAY)
const distinct = new DistinctCounter(DAY)
const detailTimes = new WindowCounter(60 * 60 * 1000)
/** subject → slowed down until (ms) */
const slowedUntil = new Map<string, number>()
const slowedCounter = new WindowCounter(60_000)

type Viewer = { uid: string; email?: string | null } | null | undefined

export type GuardInput = {
  kind: ReadKind
  user?: Viewer
  /** detail reads: the post id (distinct-post counting) */
  postId?: string | null
}

const RATE_MESSAGES: Record<string, string> = {
  ko: '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.',
  en: 'Too many requests. Please try again in a moment.',
  vi: 'Quá nhiều yêu cầu. Vui lòng thử lại sau giây lát.',
  ja: 'リクエストが多すぎます。しばらくしてからもう一度お試しください。',
  'zh-Hans': '请求过多，请稍后再试。',
  'zh-Hant': '請求過多，請稍後再試。',
  th: 'มีคำขอมากเกินไป โปรดลองอีกครั้งในอีกสักครู่',
}

function rateMessage(request: Request): string {
  const locale = (request.headers.get('x-locale') || '').trim()
  if (RATE_MESSAGES[locale]) return RATE_MESSAGES[locale]
  const accept = (request.headers.get('accept-language') || '').toLowerCase()
  if (accept.startsWith('ko')) return RATE_MESSAGES.ko
  if (accept.startsWith('vi')) return RATE_MESSAGES.vi
  return RATE_MESSAGES.en
}

function tooMany(request: Request, retryMs: number): NextResponse {
  const retryAfter = retryAfterSeconds(retryMs)
  return NextResponse.json(
    { error: rateMessage(request), code: RATE_LIMITED_CODE, retryAfter },
    { status: 429, headers: { 'Retry-After': String(retryAfter), 'Cache-Control': 'no-store' } },
  )
}

function isExempt(user: Viewer): boolean {
  const email = user?.email ?? null
  return isMisaengEmail(email) || isAlwaysVerifiedEmail(email)
}

function subjectsOf(request: Request, user: Viewer) {
  const ip = getClientIp(request) || 'unknown'
  return { member: user?.uid ? `uid:${user.uid}` : null, ip: `ip:${ip}`, ipValue: ip }
}

function noteSignals(
  request: Request,
  user: Viewer,
  subject: string,
  signals: ScrapeSignal[],
  extra: Record<string, unknown> = {},
) {
  if (signals.length === 0) return
  const now = Date.now()
  slowedUntil.set(subject, now + SLOWDOWN_MS)
  if (slowedUntil.size > 20_000) {
    for (const [key, until] of slowedUntil) if (until < now) slowedUntil.delete(key)
  }
  const { ipValue } = subjectsOf(request, user)
  console.warn('[read-guard] scraping signals', subject, signals.join(','), JSON.stringify(extra).slice(0, 300))
  void recordScrapeFlag({
    subject,
    uid: user?.uid ?? null,
    email: user?.email ?? null,
    ip: ipValue,
    signals,
    detail: {
      ...extra,
      userAgent: getClientUserAgent(request),
      path: new URL(request.url).pathname,
      distinct10m: distinct.count(subject, SIGNAL_RULES.burstDistinct.windowMs),
      distinct24h: distinct.count(subject, SIGNAL_RULES.bulkDistinct.windowMs),
      samplePostIds: distinct.sample(subject),
    },
  }).catch((error) => console.error('[read-guard] flag write failed:', error?.message || error))
}

/** Signals that do not depend on counts: scripted user agent, Bearer token without the apps' header. */
function requestSignals(request: Request): ScrapeSignal[] {
  const signals: ScrapeSignal[] = []
  if (isHeadlessUserAgent(request.headers.get('user-agent'))) signals.push('headless_ua')
  const bearer = /^Bearer\s+\S+/i.test(request.headers.get('authorization') || '')
  if (bearer && !request.headers.get('x-locale')) signals.push('no_app_headers')
  return signals
}

export function guardContentRead(request: Request, input: GuardInput): NextResponse | null {
  const { kind, user } = input
  if (isExempt(user)) return null
  const now = Date.now()
  const { member, ip } = subjectsOf(request, user)
  // the member when signed in (flags name the account), else the IP
  const subject = member ?? ip

  const staticSignals = requestSignals(request)
  if (staticSignals.length) {
    // once per subject per 10 minutes, so a busy script does not write a row per request
    if (signalHits.add(`${subject}|static`, 10 * 60 * 1000, now) === 1) noteSignals(request, user, subject, staticSignals)
    else slowedUntil.set(subject, now + SLOWDOWN_MS)
  }

  // Slowed down (flagged within the last hour): one read per SLOWED_LIMITS window
  const slowed = [member, ip].some((key) => key && (slowedUntil.get(key) ?? 0) > now)
  if (slowed) {
    const wait = slowedCounter.check(`${subject}|${kind}`, [SLOWED_LIMITS[kind]], now)
    if (wait != null) return tooMany(request, wait)
  }

  const limits = READ_LIMITS[kind]
  const memberWait = member ? counters.check(`${member}|${kind}`, limits.member, now) : null
  const ipWait = memberWait == null ? counters.check(`${ip}|${kind}`, limits.ip, now) : null
  const wait = memberWait ?? ipWait
  if (wait != null) {
    const limitedCount = signalHits.add(`${subject}|limited`, SIGNAL_RULES.limited.windowMs, now)
    if (limitedCount === SIGNAL_RULES.limited.max) noteSignals(request, user, subject, ['rate_limited'], { kind })
    return tooMany(request, wait)
  }

  if (kind === 'detail' && input.postId) {
    distinct.add(subject, input.postId, now)
    detailTimes.add(subject, 60 * 60 * 1000, now)
    const signals: ScrapeSignal[] = []
    const burst = distinct.count(subject, SIGNAL_RULES.burstDistinct.windowMs, now)
    const bulk = distinct.count(subject, SIGNAL_RULES.bulkDistinct.windowMs, now)
    // flag exactly when a threshold is crossed (not on every later request)
    if (burst === SIGNAL_RULES.burstDistinct.max + 1) signals.push('burst_details')
    if (bulk === SIGNAL_RULES.bulkDistinct.max + 1) signals.push('bulk_details')
    const times = detailTimes.times(subject, now)
    if (times.length % SIGNAL_RULES.timing.runs === 0 && looksMachineTimed(times)) signals.push('machine_timing')
    if (signals.length) noteSignals(request, user, subject, signals, { kind })
  }
  return null
}

/**
 * A detail request for a post id that does not exist (id guessing). Counted per IP and member; crossing
 * SIGNAL_RULES.misses flags the subject. Returns a 429 while the subject is slowed down, else null (the route
 * answers its own 404).
 */
export function noteMissingContent(request: Request, user?: Viewer): NextResponse | null {
  if (isExempt(user)) return null
  const now = Date.now()
  const { member, ip } = subjectsOf(request, user)
  const subject = member ?? ip
  const misses = signalHits.add(`${subject}|miss`, SIGNAL_RULES.misses.windowMs, now)
  if (misses === SIGNAL_RULES.misses.max + 1) noteSignals(request, user, subject, ['id_enumeration'], { misses })
  if ((slowedUntil.get(subject) ?? 0) > now) {
    const wait = slowedCounter.check(`${subject}|detail`, [SLOWED_LIMITS.detail], now)
    if (wait != null) return tooMany(request, wait)
  }
  return null
}

/** For tests / the ERP "clear slowdown" later: forget a subject's slowdown. */
export function clearSlowdown(subject: string) {
  slowedUntil.delete(subject)
}
