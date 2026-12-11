import { NextResponse } from 'next/server'

import { feedPicksAuth, feedPicksError } from '@lib/push/popularPostsHttp.server'
import { dispatchQuestionPicks } from '@lib/push/questionPicks.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * POST /api/internal/feed-picks/dispatch — the ERP cron, every evening: sends today's scheduled 오늘의 질문 picks.
 * Does nothing outside 8–9 PM New York time, and a pick is never sent twice.
 */
export async function POST(request: Request) {
  const auth = feedPicksAuth(request)
  if (auth instanceof NextResponse) return auth
  try {
    // Local testing only: `?at=<ISO time>` pretends it is that time (ignored in production builds)
    const at = process.env.NODE_ENV !== 'production' ? new URL(request.url).searchParams.get('at') : null
    return NextResponse.json(await dispatchQuestionPicks(at ? new Date(at) : undefined))
  } catch (error) {
    return feedPicksError(error)
  }
}
