/*
 * 답변 채택 (owner 2026-12-10). The feed has nothing to do with points (owner 2026-12-11): adopting only marks the
 * question 해결됨 and tells the answerer. supabase/community_answers.sql (community_answer_adoptions) is no longer used.
 */
import { getViewerBlockedUids } from '@lib/community/blocks.server'
import { notifyUsers, previewText } from '@lib/push/notify.server'
import type { CommunityComment, CommunityPost } from '@/types/nyc'

/** "내 답변이 채택됐어요" to the answerer (inbox + push under the comment switch). No word about points or rules. */
export async function notifyAnswerAdopted(post: CommunityPost, comment: CommunityComment) {
  const answerer = comment.authorUid
  if (!answerer || answerer === post.authorUid) return
  try {
    if ((await getViewerBlockedUids(answerer)).has(post.authorUid)) return
  } catch {
    // a failed block lookup never sends to someone who may have blocked the asker
    return
  }
  const preview = previewText(comment.body, 60)
  notifyUsers({
    type: 'comment',
    userIds: [answerer],
    build: (t) => ({
      title: t('api.push.answerAdopted.title'),
      body: preview ? t('api.push.answerAdopted.body', { preview }) : t('api.push.answerAdopted.bodyShort'),
      data: { type: 'comment', postId: post.id, boardId: post.categoryId },
      threadId: `post-${post.id}`,
    }),
  })
}
