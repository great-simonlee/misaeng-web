import { NextResponse } from 'next/server'

import { isInternalAuthorized, UNAUTHORIZED_INTERNAL } from '@lib/points/http.server'
import { listAllOpenCommunityPosts } from '@lib/supabase/community.server'
import { AUTO_TRANSLATE_MAX_CHARS, COPIED_SEGMENT_KEYS, estimateCostUsd } from '@lib/translations/autoTranslate'
import {
  autoTranslateEnabled,
  needsAutoTranslation,
  translateCommunityPost,
  type AutoTranslateResult,
} from '@lib/translations/autoTranslate.server'
import { postSegments } from '@lib/translations/content'
import { isStatusCommunityBoard } from '@lib/constants/nyc'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

const MAX_PER_CALL = 30

/** Rough tokens of one post's call: the prompt (~1.5k) + text in, six translations + thinking out. */
function estimate(chars: number) {
  const textTokens = Math.ceil(chars * 0.9)
  return estimateCostUsd(1500 + textTokens, textTokens * 6 * 1.2 + 2000)
}

/**
 * POST /api/internal/translations/backfill (x-internal-secret; ERP or the server's cron) — translates the
 * 맛집 · 중고거래 posts and 면접·취업 / 비자 reviews (owner 12-15) that still miss a language, oldest first, one at a time (owner 12-15).
 * Body: { dryRun?: boolean, limit?: number (≤ 30, default 10), ids?: string[] }.
 * → { pending, estimatedCostUsd, results: [{ id, …AutoTranslateResult }], remaining }
 * Run again until `remaining` is 0; a post that failed stays pending and is tried again on the next run.
 */
export async function POST(request: Request) {
  if (!isInternalAuthorized(request)) return UNAUTHORIZED_INTERNAL()
  const body = ((await request.json().catch(() => null)) || {}) as { dryRun?: unknown; limit?: unknown; ids?: unknown }
  const dryRun = body.dryRun === true
  const limit = Math.min(MAX_PER_CALL, Math.max(1, Math.floor(Number(body.limit) || 10)))
  const ids = Array.isArray(body.ids) ? new Set(body.ids.filter((id): id is string => typeof id === 'string')) : null

  const pending = (await listAllOpenCommunityPosts())
    .filter((post) => (!ids || ids.has(post.id)) && needsAutoTranslation(post))
    .sort((a, b) => a.createdAt - b.createdAt)
  const sizes = pending.map((post) =>
    Object.entries(postSegments(post))
      .filter(([key]) => !COPIED_SEGMENT_KEYS.includes(key))
      .reduce((sum, [, value]) => sum + value.length, 0),
  )
  const estimatedCostUsd = Number(sizes.reduce((sum, chars) => sum + estimate(chars), 0).toFixed(2))
  const summary = {
    pending: pending.length,
    byBoard: {
      food: pending.filter((post) => post.categoryId === 'food').length,
      marketplace: pending.filter((post) => post.categoryId === 'marketplace').length,
      'job-review': pending.filter((post) => post.categoryId === 'job-review').length,
      status: pending.filter((post) => isStatusCommunityBoard(post.categoryId)).length,
    },
    tooLong: sizes.filter((chars) => chars > AUTO_TRANSLATE_MAX_CHARS).length,
    estimatedCostUsd,
  }
  if (dryRun) return NextResponse.json({ ...summary, dryRun: true })
  if (!autoTranslateEnabled()) return NextResponse.json({ ...summary, error: 'Auto translation is off.' }, { status: 503 })

  const results: Array<{ id: string } & AutoTranslateResult> = []
  for (const post of pending.slice(0, limit)) {
    results.push({ id: post.id, ...(await translateCommunityPost(post.id)) })
  }
  const spent = results.reduce((sum, result) => sum + (result.status === 'translated' ? result.costUsd : 0), 0)
  return NextResponse.json({
    ...summary,
    results,
    costUsd: Number(spent.toFixed(4)),
    remaining: Math.max(0, pending.length - results.filter((result) => result.status === 'translated').length),
  })
}
