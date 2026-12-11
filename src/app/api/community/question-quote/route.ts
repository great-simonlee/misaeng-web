import { NextResponse } from 'next/server'

import { resolveAuthenticatedUser } from '../../agent-auth/lib/authHelpers'
import { feedQuestionQuote } from '@lib/community/feedQuestionCharge.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * 피드 질문 비용 (owner 12-11), for the composer's 질문 toggle:
 *   GET /api/community/question-quote → { enabled, cost, freeMonthly, freeLeft, available, charge }
 * enabled false = questions are free right now (points ledger off / table missing). Signed out → 401.
 */
export async function GET() {
  const user = await resolveAuthenticatedUser()
  if (!user?.uid) return NextResponse.json({ error: 'Login required' }, { status: 401 })
  try {
    return NextResponse.json(await feedQuestionQuote(user.uid))
  } catch (error) {
    console.error('Feed question quote error:', error)
    return NextResponse.json({ enabled: false, cost: 0, freeMonthly: 0, freeLeft: 0, available: null, charge: 0 })
  }
}
