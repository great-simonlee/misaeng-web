import { NextResponse } from 'next/server'

import { feedPicksAuth, feedPicksError } from '@lib/push/popularPostsHttp.server'
import { cancelQuestionPick, listQuestionCandidates, questionPickHistory, scheduleQuestionPick } from '@lib/push/questionPicks.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * ERP → Feed picks → 오늘의 질문 (owner 12-11):
 *   GET    → open questions / polls per community space + what is scheduled (?history=1: past picks)
 *   POST   { postId, title, body } → schedule for the next 8–9 PM ET (replaces that evening's pick) — Super Admin only
 *   DELETE ?id= → cancel a scheduled pick — Super Admin only
 */
export async function GET(request: Request) {
  const auth = feedPicksAuth(request)
  if (auth instanceof NextResponse) return auth
  try {
    if (new URL(request.url).searchParams.get('history') === '1') return NextResponse.json(await questionPickHistory())
    return NextResponse.json(await listQuestionCandidates())
  } catch (error) {
    return feedPicksError(error)
  }
}

export async function POST(request: Request) {
  const auth = feedPicksAuth(request, { superAdmin: true })
  if (auth instanceof NextResponse) return auth
  const body = ((await request.json().catch(() => null)) || {}) as Record<string, unknown>
  try {
    return NextResponse.json(
      await scheduleQuestionPick({
        postId: String(body.postId || ''),
        title: String(body.title || ''),
        body: String(body.body || ''),
        pickedBy: auth.email,
      }),
    )
  } catch (error) {
    return feedPicksError(error)
  }
}

export async function DELETE(request: Request) {
  const auth = feedPicksAuth(request, { superAdmin: true })
  if (auth instanceof NextResponse) return auth
  try {
    return NextResponse.json(await cancelQuestionPick(new URL(request.url).searchParams.get('id') || ''))
  } catch (error) {
    return feedPicksError(error)
  }
}
