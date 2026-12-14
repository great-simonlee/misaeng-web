import { resolveAuthenticatedUser } from '@/app/api/agent-auth/lib/authHelpers'
import { getSupabaseProfile } from '@lib/supabase/profile.server'
import { viewerSpaceCache } from '@lib/supabase/listCache.server'
import {
  DEFAULT_COMMUNITY_SPACE,
  isPostVisibleInSpace,
  isSpaceScopedBoard,
  viewerCommunitySpace,
  type CommunitySpace,
} from '@lib/community/space'

/**
 * The feed space the viewer sees (guests → ko). Not the 5-minute list profile cache: a 15-second cache of just the
 * space (cleared at once when the profile is saved on this server, e.g. a space switch), so a feed request doesn't
 * download the whole profile JSON every time.
 */
export async function getViewerCommunitySpace(uid: string | null | undefined): Promise<CommunitySpace> {
  const id = String(uid || '').trim()
  if (!id) return DEFAULT_COMMUNITY_SPACE
  const space = await viewerSpaceCache.get(id, async () => {
    const profile = await getSupabaseProfile(id).catch(() => null)
    return profile ? viewerCommunitySpace(profile) : null
  })
  return viewerCommunitySpace({ communitySpace: space })
}

/**
 * 질문·자유 posts of another community space are "not found" for the viewer (detail, comments, report, view …).
 * Other boards and the author's own posts always pass; only 질문·자유 posts cost a profile read.
 */
export async function isPostInViewerSpace(
  post: { categoryId: string; space?: string | null; authorUid?: string | null },
  uid: string | null | undefined,
): Promise<boolean> {
  if (!isSpaceScopedBoard(post.categoryId)) return true
  if (uid && post.authorUid && uid === post.authorUid) return true
  return isPostVisibleInSpace(post, { uid, space: await getViewerCommunitySpace(uid) })
}

/** The space of whoever sent this request (app Bearer token or web session; guests → ko). Job postings use it. */
export async function getRequestViewerSpace(): Promise<CommunitySpace> {
  const user = await resolveAuthenticatedUser().catch(() => null)
  return getViewerCommunitySpace(user?.uid)
}
