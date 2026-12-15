import { NextResponse } from 'next/server'

import { getClientIp, getClientUserAgent } from '@lib/consent/requestMeta'
import { recordTurnstileFailure, type TurnstilePage } from '@lib/turnstile/failures.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const PAGES: TurnstilePage[] = ['applicants', 'contact', 'takedown']
const EVENTS = ['error', 'timeout', 'unsupported']
/** Per-IP: a broken browser can retry many times; keep the table readable (in memory: one pm2 process). */
const WINDOW_MS = 10 * 60_000
const MAX_PER_WINDOW = 15
const recent = new Map<string, number[]>()

function limited(ip: string) {
  const now = Date.now()
  const hits = (recent.get(ip) || []).filter((at) => now - at < WINDOW_MS)
  hits.push(now)
  recent.set(ip, hits)
  if (recent.size > 5000) for (const [key, times] of recent) if (times.every((at) => now - at >= WINDOW_MS)) recent.delete(key)
  return hits.length > MAX_PER_WINDOW
}

/**
 * The Turnstile widget failed in a visitor's browser (src/widgets/TurnstileWidget.tsx).
 * POST { page: 'applicants' | 'contact', event: 'error' | 'timeout' | 'unsupported', code? } → 204
 */
export async function POST(request: Request) {
  const body = ((await request.json().catch(() => null)) || {}) as { page?: string; event?: string; code?: string }
  const page = String(body.page || '') as TurnstilePage
  const event = String(body.event || '')
  const code = String(body.code || '').slice(0, 40)
  if (!PAGES.includes(page) || !EVENTS.includes(event) || (code && !/^[A-Za-z0-9_.-]+$/.test(code))) {
    return new NextResponse(null, { status: 400 })
  }
  const ip = getClientIp(request)
  if (ip && limited(ip)) return new NextResponse(null, { status: 204 })
  await recordTurnstileFailure({ page, source: 'browser', event, codes: code || null, ip, userAgent: getClientUserAgent(request) })
  return new NextResponse(null, { status: 204 })
}
