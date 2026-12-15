import { NextResponse } from 'next/server'

import { getRequestContentLocale, getRequestLocale, getT } from '@lib/i18n/server'
import { personalInfoResponse, personalInfoScopeForBoard } from '@lib/protect/personalInfoGuard.server'
import { qualityBoardOf, reviewQualityError, runQualityCheck, type ReviewDraftSource } from '@lib/reviewQuality/score.server'
import { resolveAuthenticatedUser } from '../../../agent-auth/lib/authHelpers'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

/**
 * AI review check right before posting (owner 2026-12-15) — misaeng-app's "검토 중" step.
 * POST { categoryId: 'job-review' | 'status', title, location, jobReviewType, jobReviewOutcome, jobReviewTimeline,
 *        jobReviewTips, cptOptType, cptOptTimeline, cptOptTips }  (the create body's review fields)
 *   400 { error, code: PERSONAL_INFO, kinds, samples } — the personal-info guard (src/lib/protect), checked first
 *   400 { error, code: REVIEW_TOO_SHORT | REVIEW_FILLER | REVIEW_DUPLICATE_TEXT | REVIEW_NOT_CONCRETE, problem }
 *       — the minimum bar, same as POST /api/community (the app checks it first, so this is rare)
 *   200 { ok: true, checkId, score (1–5), suggestions (1–2, app language), specificity (0–5 meter) }
 *   200 { ok: false, skipped: true, reason } — Claude unavailable / too long / rate limited: post right away (the
 *       review is scored in the background after it is saved). Never blocks posting.
 * Send `reviewQualityCheckId: checkId` with POST /api/community: the score is reused when the text is unchanged.
 * The score is stored on the server only (supabase/review_rewards.sql) and never shown publicly.
 */
export async function POST(request: Request) {
  const t = await getT(await getRequestLocale(request), 'api')
  const user = await resolveAuthenticatedUser()
  if (!user?.uid) return NextResponse.json({ error: t('common.loginRequired') }, { status: 401 })

  const body = ((await request.json().catch(() => null)) || {}) as Record<string, unknown>
  const categoryId = String(body.categoryId || '').trim()
  if (!qualityBoardOf(categoryId)) return NextResponse.json({ error: t('community.invalidBoard') }, { status: 400 })
  const source = { ...body, categoryId } as ReviewDraftSource
  const locale = await getRequestContentLocale(request)

  // Same order as POST /api/community: personal info → minimum bar → AI score
  const personalInfo = personalInfoResponse(
    t,
    personalInfoScopeForBoard(categoryId),
    body.title,
    body.cptOptTimeline,
    body.cptOptTips,
    body.jobReviewTimeline,
    body.jobReviewTips,
  )
  if (personalInfo) return personalInfo

  const quality = reviewQualityError(source, locale)
  if (quality) return NextResponse.json(quality, { status: 400 })

  const answer = await runQualityCheck({ uid: user.uid, source, locale })
  return NextResponse.json(answer, { headers: { 'Cache-Control': 'private, no-store' } })
}
