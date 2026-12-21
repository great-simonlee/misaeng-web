import { NextResponse } from 'next/server'

import { getRequestT } from '@lib/i18n/server'
import { resolveAuthenticatedUser } from '../../../agent-auth/lib/authHelpers'
import { requireVerifiedMember } from '@lib/verification/memberGate.server'
import { getPublicProgram, ProgramStoreError, setProgramFollow } from '@lib/supabase/programs.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Context = { params: Promise<{ id: string }> }

/**
 * POST follow / DELETE unfollow → { following }. "Notify me when it opens": followers get one push when the program
 * opens (Misaeng ERP Web → /api/internal/push type program_open). Same rules as company follows: login, and following needs
 * a verified member when the verification gate is on (unfollowing never does).
 */
async function set(request: Request, context: Context, follow: boolean) {
  const t = await getRequestT(request, 'api')
  const user = await resolveAuthenticatedUser()
  if (!user?.uid) return NextResponse.json({ error: t('common.loginRequired') }, { status: 401 })
  const { id } = await context.params
  const program = await getPublicProgram(id)
  if (!program) return NextResponse.json({ error: t('programs.notFound') }, { status: 404 })
  if (follow) {
    const gate = await requireVerifiedMember(user, t)
    if (gate) return gate
  }
  try {
    await setProgramFollow(user.uid, program.id, follow)
    return NextResponse.json({ following: follow })
  } catch (error) {
    const setup = error instanceof ProgramStoreError && error.setupRequired
    return NextResponse.json({ error: t('common.requestFailed') }, { status: setup ? 503 : 500 })
  }
}

export const POST = (request: Request, context: Context) => set(request, context, true)
export const DELETE = (request: Request, context: Context) => set(request, context, false)
