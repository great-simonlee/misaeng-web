import { timingSafeEqual } from 'node:crypto'

import { NextResponse } from 'next/server'

import { runFamilyDaily } from '@lib/family/daily.server'
import { FamilyError } from '@lib/family/store.server'
import { runPrepReminders } from '@lib/programs/prepReminders.server'
import { runReviewRewards } from '@lib/reviewQuality/rewards.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

/**
 * Vercel Cron (vercel.json, owner 2026-12-21 — replaces the misaeng.com server crontab). Header
 * `Authorization: Bearer $CRON_SECRET`. Cron times are UTC; each job decides itself what is due.
 *   family-daily    every hour — email request expiry, renewals, parent digests (~09:00 KST); idempotent per day
 *   prep-reminders  every 15 minutes, 10:00–16:00 New York — internship prep pushes, once a New York day
 *   review-rewards  every 15 minutes, 10:00–16:00 New York — reward payouts / bonuses / clawbacks; idempotent
 * (postings / visa-news run in Misaeng ERP Web's own cron.)
 */
const JOBS = {
  'family-daily': { window: null },
  'prep-reminders': { window: [10, 16] },
  'review-rewards': { window: [10, 16] },
} as const

type Job = keyof typeof JOBS

function fromVercelCron(request: Request) {
  const secret = process.env.CRON_SECRET?.trim()
  if (!secret) return false
  const given = Buffer.from(request.headers.get('authorization') || '')
  const expected = Buffer.from(`Bearer ${secret}`)
  return given.length === expected.length && timingSafeEqual(given, expected)
}

function newYorkHour(at = new Date()) {
  const hour = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(at)
  return Number(hour)
}

async function run(job: Job) {
  if (job === 'family-daily') return runFamilyDaily()
  if (job === 'prep-reminders') return runPrepReminders({})
  return runReviewRewards({})
}

export async function GET(request: Request, { params }: { params: Promise<{ job: string }> }) {
  if (!fromVercelCron(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { job } = await params
  if (!(job in JOBS)) return NextResponse.json({ error: 'Unknown job' }, { status: 404 })
  const window = JOBS[job as Job].window
  const hour = newYorkHour()
  if (window && (hour < window[0] || hour >= window[1])) {
    return NextResponse.json({ skipped: `Outside ${window[0]}:00–${window[1]}:00 New York (${hour}:00).` })
  }
  try {
    return NextResponse.json(await run(job as Job))
  } catch (error) {
    if (error instanceof FamilyError && error.code === 'SETUP_REQUIRED') {
      return NextResponse.json({ error: 'parent_links tables missing (run supabase/parent_links.sql).', code: error.code }, { status: 503 })
    }
    console.error(`[cron] ${job} failed`, error)
    return NextResponse.json({ error: (error as Error)?.message || 'Cron job failed.' }, { status: 500 })
  }
}
