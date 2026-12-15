import { protectRest, ProtectTableMissing } from './supabaseRest.server'

/**
 * Moderation action log (owner 2026-12-15): table community_moderation_log (supabase/review_protection.sql). misaeng-web
 * writes auto_hide (reports), takedown_hide (company takedown request) and author_edited (an edit after the team's
 * edit request); the ERP writes keep / edit_request / remove / hide / restore. Never throws.
 */

export type ModerationAction =
  | 'auto_hide'
  | 'takedown_hide'
  | 'author_edited'
  | 'keep'
  | 'edit_request'
  | 'remove'
  | 'hide'
  | 'restore'

export async function logModeration(entry: {
  targetType: 'post' | 'comment'
  targetId: string
  postId: string
  action: ModerationAction
  reason?: string | null
  note?: string | null
  actor?: string
  reportId?: string | null
  takedownId?: string | null
}): Promise<void> {
  try {
    await protectRest('community_moderation_log', {
      method: 'POST',
      prefer: 'return=minimal',
      body: JSON.stringify({
        target_type: entry.targetType,
        target_id: entry.targetId,
        post_id: entry.postId,
        action: entry.action,
        reason: entry.reason ?? null,
        note: entry.note ? entry.note.slice(0, 2000) : null,
        actor: entry.actor || 'system',
        report_id: entry.reportId && /^[0-9a-f-]{36}$/i.test(entry.reportId) ? entry.reportId : null,
        takedown_id: entry.takedownId && /^[0-9a-f-]{36}$/i.test(entry.takedownId) ? entry.takedownId : null,
      }),
    })
  } catch (error) {
    if (!(error instanceof ProtectTableMissing)) console.error('[moderation log] write failed:', error)
    console.info('[moderation log]', entry.action, entry.targetType, entry.targetId, entry.reason ?? '')
  }
}
