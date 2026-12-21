import { NextResponse } from 'next/server'

import { isInternalAuthorized } from '@lib/points/http.server'
import { runPrepReminders } from '@lib/programs/prepReminders.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

/**
 * Internship prep reminders (owner 2026-12-15, Premium): the daily run, ~10:00 New York, from Vercel Cron
 * (/api/cron/prep-reminders) or by hand. Header `x-internal-secret: $INTERNAL_POINTS_SECRET` (or
 * INTERNAL_PUSH_SECRET, same as the other internal routes). Rules: src/lib/programs/prepReminders.ts.
 * Body (all optional): { dryRun: true } — who would get what today, nothing claimed or sent;
 * { today: 'YYYY-MM-DD' } — another New York day (with dryRun, for checks); { force: true } — run again today
 * (members never get the same program twice per cycle either way).
 * Safe to call many times a day: after the first run it answers { already: true }.
 */
export async function POST(request: Request) {
  if (!isInternalAuthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = ((await request.json().catch(() => null)) || {}) as Record<string, unknown>
  const today = typeof body.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.today) ? body.today : undefined
  const dryRun = body.dryRun === true
  // Another day only as a dry run: a real send for a made-up day would burn that day's run key
  if (today && !dryRun) return NextResponse.json({ error: 'today is only allowed with dryRun.' }, { status: 400 })
  try {
    return NextResponse.json(await runPrepReminders({ today, dryRun, force: body.force === true }))
  } catch (error) {
    console.error('[program-prep] run failed', error)
    return NextResponse.json({ error: (error as Error)?.message || 'Prep reminders failed.' }, { status: 500 })
  }
}
