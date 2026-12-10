import { NextResponse } from 'next/server'

import { listAnswerAdoptions, reviewAnswerAdoption, settleAnswerAdoptions, type AdoptionStatus } from '@lib/community/answers.server'
import { internalActor, internalErrorResponse, isInternalAuthorized, UNAUTHORIZED_INTERNAL } from '@lib/points/http.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const STATUSES: AdoptionStatus[] = ['pending', 'paid', 'cancelled', 'unpaid']

/**
 * Feed 답변 채택 records for the ERP (header x-internal-secret, x-admin-id). supabase/community_answers.sql.
 *   GET  ?status=pending|paid|cancelled|unpaid&flagged=1&limit=&before=<created_at> → { adoptions }
 *   POST { action: 'settle' }                         → { paid, cancelled, waiting } (ERP button / optional cron)
 *   POST { action: 'review', id, note?, cancel? }     → { ok } (marks a flagged row as looked at; cancel = no payout)
 */
export async function GET(request: Request) {
  if (!isInternalAuthorized(request)) return UNAUTHORIZED_INTERNAL()
  try {
    const { searchParams } = new URL(request.url)
    const status = searchParams.get('status') as AdoptionStatus | null
    const adoptions = await listAnswerAdoptions({
      status: status && STATUSES.includes(status) ? status : null,
      flagged: searchParams.get('flagged') === '1',
      limit: Number(searchParams.get('limit') || 50) || 50,
      before: searchParams.get('before'),
    })
    return NextResponse.json({ adoptions })
  } catch (error) {
    return internalErrorResponse(error)
  }
}

export async function POST(request: Request) {
  if (!isInternalAuthorized(request)) return UNAUTHORIZED_INTERNAL()
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  try {
    if (body?.action === 'review') {
      const id = typeof body.id === 'string' ? body.id.trim() : ''
      if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })
      await reviewAnswerAdoption({
        id,
        actor: internalActor(request, body),
        note: typeof body.note === 'string' ? body.note : null,
        cancel: body.cancel === true,
      })
      return NextResponse.json({ ok: true })
    }
    return NextResponse.json(await settleAnswerAdoptions({ limit: 200 }))
  } catch (error) {
    return internalErrorResponse(error)
  }
}
