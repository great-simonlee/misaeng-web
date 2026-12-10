import { getSupabaseProfile } from '@lib/supabase/profile.server'
import {
  DEFAULT_COMMUNITY_SPACE,
  isPostVisibleInSpace,
  isSpaceScopedBoard,
  viewerCommunitySpace,
  type CommunitySpace,
} from '@lib/community/space'

/**
 * The 질문·자유 feed the viewer sees (guests → ko). Reads the profile fresh (not the 5-minute list cache, which is per
 * server instance) so switching spaces shows the new feed at once.
 */
export async function getViewerCommunitySpace(uid: string | null | undefined): Promise<CommunitySpace> {
  const id = String(uid || '').trim()
  if (!id) return DEFAULT_COMMUNITY_SPACE
  const profile = await getSupabaseProfile(id).catch(() => null)
  return viewerCommunitySpace(profile)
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
