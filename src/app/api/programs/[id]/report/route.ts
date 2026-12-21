import { NextResponse } from 'next/server'

import { getRequestT } from '@lib/i18n/server'
import { resolveAuthenticatedUser } from '../../../agent-auth/lib/authHelpers'
import { cleanReportUrl, createProgramReport, getPublicProgram, ProgramStoreError } from '@lib/supabase/programs.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Context = { params: Promise<{ id: string }> }

/**
 * POST /api/programs/{id}/report { url?, note? } → { ok, duplicate } — "It's open now": a member tells staff the program
 * opened (optionally with the link). Login needed; reporting is open to unverified members (verification gate: read /
 * search / report stay open). Staff confirm or dismiss in Misaeng ERP Web (Jobs → Programs → Member reports); the status
 * changes only then. One pending report per member per program, at most PROGRAM_REPORTS_PER_DAY a day.
 */
export async function POST(request: Request, context: Context) {
  const t = await getRequestT(request, 'api')
  const user = await resolveAuthenticatedUser()
  if (!user?.uid) return NextResponse.json({ error: t('common.loginRequired') }, { status: 401 })
  const { id } = await context.params
  const program = await getPublicProgram(id)
  if (!program) return NextResponse.json({ error: t('programs.notFound') }, { status: 404 })
  const body = ((await request.json().catch(() => null)) || {}) as { url?: unknown; note?: unknown }
  const url = cleanReportUrl(body.url)
  if (url === 'invalid') return NextResponse.json({ error: t('programs.reportUrlInvalid') }, { status: 400 })
  const note = String(body.note ?? '').replace(/\s+/g, ' ').trim().slice(0, 500) || null
  try {
    const result = await createProgramReport({ programId: program.id, userId: user.uid, url, note })
    if (!result.ok) return NextResponse.json({ error: t('programs.reportTooMany') }, { status: 429 })
    return NextResponse.json({ ok: true, duplicate: result.duplicate })
  } catch (error) {
    console.error('Program report error:', error)
    const setup = error instanceof ProgramStoreError && error.setupRequired
    return NextResponse.json({ error: t('common.requestFailed') }, { status: setup ? 503 : 500 })
  }
}
