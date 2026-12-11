/**
 * 질문 + 답변 채택 on the 질문·자유 feed (owner 2026-12-10). Pure helpers shared by the routes and the store.
 *
 * Stored on the post JSON: `isQuestion` (set once at creation, never with a poll), `adoptedCommentId`, `adoptedAt`.
 * One adopted answer per question, top-level comments only, never the asker's own comment. Undo only within
 * ADOPT_UNDO_MS of adopting; after that the adoption is final. No points (owner 2026-12-11: the feed is separate).
 */

export const ADOPT_UNDO_MS = 10 * 60 * 1000

export const ADOPT_ERROR_CODES = {
  notQuestion: 'NOT_QUESTION',
  notAuthor: 'NOT_QUESTION_AUTHOR',
  ownComment: 'ADOPT_OWN_COMMENT',
  replyComment: 'ADOPT_REPLY',
  commentGone: 'ADOPT_COMMENT_NOT_FOUND',
  alreadyAdopted: 'ALREADY_ADOPTED',
  notAdopted: 'NOT_ADOPTED',
  locked: 'ADOPT_LOCKED',
} as const

export type QuestionFields = { isQuestion: boolean; adoptedCommentId: string | null; adoptedAt: number | null }

/** Read back from the stored post (feed posts only). An adoption only counts on a question. */
export function normalizeQuestionFields(data: Record<string, unknown>): QuestionFields {
  const isQuestion = data.isQuestion === true
  const adoptedCommentId =
    isQuestion && typeof data.adoptedCommentId === 'string' && data.adoptedCommentId.trim()
      ? data.adoptedCommentId.trim()
      : null
  const at = Number(data.adoptedAt)
  return {
    isQuestion,
    adoptedCommentId,
    adoptedAt: adoptedCommentId && Number.isFinite(at) && at > 0 ? at : null,
  }
}

/** Whether the asker may still take the adoption back. */
export function canUndoAdoption(adoptedAt: number | null | undefined, now = Date.now()): boolean {
  return typeof adoptedAt === 'number' && adoptedAt > 0 && now - adoptedAt <= ADOPT_UNDO_MS
}
