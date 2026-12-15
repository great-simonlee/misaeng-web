import { notifyUsers } from '@lib/push/notify.server'
import { getStoredCommunityPost, patchStoredCommunityPost } from '@lib/supabase/community.server'
import type { ContentModeration } from '@/types/nyc'

import { logModeration } from './moderationLog.server'

/**
 * ERP "edit request" (owner 2026-12-15). The ERP stores moderation.editRequest on the post and calls
 * POST /api/internal/support { event: 'edit_request', postId, authorUid, reason, … }; this sends the author an
 * inbox item + push in their app language that opens the post. Reasons without their own text use "other".
 *
 * markEditedAfterRequest: the author's PATCH of a post with an open edit request stamps editRequest.editedAt and logs
 * 'author_edited', so the ERP queue shows "edited — review again". The post stays as the team left it (hidden or not);
 * the team restores it after checking the edit.
 */

const REASON_KEYS = new Set(['defamation', 'confidential', 'personal_info', 'other'])

export async function notifyAuthorOfEditRequest(input: {
  postId: string
  authorUid?: string | null
  reason?: string | null
}): Promise<boolean> {
  const post = await getStoredCommunityPost(input.postId).catch(() => null)
  const authorUid = String(input.authorUid || post?.authorUid || '').trim()
  if (!post || !authorUid) return false
  const reasonKey = REASON_KEYS.has(String(input.reason)) ? String(input.reason) : 'other'
  const title = String(post.title || '').slice(0, 60)
  notifyUsers({
    type: 'account',
    userIds: [authorUid],
    build: (t) => ({
      title: t('api.support.push.editRequestTitle'),
      body: t('api.support.push.editRequestBody', {
        title,
        reason: t(`api.support.push.editRequestReasons.${reasonKey}`),
      }),
      data: { type: 'comment', postId: post.id, boardId: post.categoryId },
    }),
  })
  return true
}

export async function markEditedAfterRequest(
  postId: string,
  moderation: ContentModeration | null | undefined,
  actor: string,
): Promise<void> {
  const request = moderation?.editRequest
  if (!moderation || !request || request.editedAt) return
  const next: ContentModeration = { ...moderation, editRequest: { ...request, editedAt: Date.now() } }
  await patchStoredCommunityPost(postId, { moderation: next }).catch((error) =>
    console.error('[edit request] editedAt save failed:', error),
  )
  await logModeration({
    targetType: 'post',
    targetId: postId,
    postId,
    action: 'author_edited',
    reason: request.reason ?? null,
    actor,
  })
}
