import { parseCommunitySpace, profileCommunitySpace } from '@lib/community/space'
import { getSupabaseProfile } from '@lib/supabase/profile.server'
import { SERVER_SUPPORT_BRAND } from '@lib/support/brand'
import { supportJson } from '@lib/support/http.server'
import { spaceContactFor } from '@lib/support/staffCard.server'

import { resolveAuthenticatedUser } from '../../agent-auth/lib/authHelpers'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * GET → { contact: { name, title, avatar, licensedAgentEmail, licensedAgentEmails } | null } (owner 2026-12-17): the
 * member's community assignee (housing.space_assignees + staff.roles), shown on a listing under the licensed agent
 * when that listing's agent is one of `licensedAgentEmails`. Signed in → the member's profile space (any `?space=` is
 * ignored); signed out → `?space=` (ko, vi, …). Misaeng only; never an error (null when anything is missing).
 */
export async function GET(request: Request) {
  if (SERVER_SUPPORT_BRAND !== 'misaeng') return supportJson({ contact: null })
  try {
    const user = await resolveAuthenticatedUser().catch(() => null)
    const space = user?.uid
      ? profileCommunitySpace(await getSupabaseProfile(user.uid))
      : parseCommunitySpace(new URL(request.url).searchParams.get('space'))
    return supportJson({ contact: await spaceContactFor(space) })
  } catch (error) {
    console.error('Support space contact route failed:', error)
    return supportJson({ contact: null })
  }
}
