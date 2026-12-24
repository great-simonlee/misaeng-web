import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'

import {
  AgentRoommatePostError,
  closeAgentRoommatePost,
  deleteAgentRoommatePost,
  upsertAgentRoommatePost,
  type AgentRoommateUpsertInput,
} from '@lib/community/agentRoommatePost.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Agent roommate posts (owner 2026-12-24, src/lib/community/agentRoommatePost.ts) — called by Misaeng ERP Web only.
 * Writes an ordinary 룸메이트 · 서블렛 post in the existing structure (no new fields; apps and web unchanged).
 * Header `x-internal-secret` (INTERNAL_POINTS_SECRET or INTERNAL_PUSH_SECRET, like /api/internal/push).
 *
 * POST { action: 'upsert', postId?, ref, agent: { email, name, licenseType }, profile: { type, school, field, gender,
 *        country, mbti, intro, introTranslations }, listings: [{ listingId, roomType }], moveInDate?, budget?, expiresAt }
 *      → 200 { postId, authorUid, agentAccount (true = the agent's own Misaeng account is the author), accountVia, city }
 *        409 { code: 'NO_LIVE_LISTING' } when none of the listings is open on Misaeng
 * POST { action: 'close', postId, reason }  → { ok }   (status 'closed' = hidden: expiry, client left Waiting for Roommate, consent off)
 * POST { action: 'delete', postId }         → { ok }   (the agent's Delete in the ERP)
 */
function authorized(request: Request) {
  const given = request.headers.get('x-internal-secret')?.trim() || ''
  if (!given) return false
  return [process.env.INTERNAL_PUSH_SECRET, process.env.INTERNAL_POINTS_SECRET]
    .map((value) => value?.trim() || '')
    .some((secret) => {
      const a = Buffer.from(given)
      const b = Buffer.from(secret)
      return secret.length > 0 && a.length === b.length && timingSafeEqual(a, b)
    })
}

export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = ((await request.json().catch(() => null)) || {}) as Record<string, unknown>
  try {
    if (body.action === 'upsert') {
      const { post, agentAccount } = await upsertAgentRoommatePost(body as unknown as AgentRoommateUpsertInput)
      return NextResponse.json({
        postId: post.id,
        authorUid: post.authorUid || null,
        agentAccount: Boolean(agentAccount),
        accountVia: agentAccount?.via ?? null,
        city: post.city,
      })
    }
    if (body.action === 'close') {
      return NextResponse.json({ ok: await closeAgentRoommatePost(String(body.postId ?? ''), String(body.reason ?? 'closed')) })
    }
    if (body.action === 'delete') {
      return NextResponse.json({ ok: await deleteAgentRoommatePost(String(body.postId ?? '')) })
    }
    return NextResponse.json({ error: 'Unknown action.' }, { status: 400 })
  } catch (error) {
    if (error instanceof AgentRoommatePostError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status })
    }
    console.error('Agent roommate post error:', error)
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Failed.' }, { status: 500 })
  }
}
