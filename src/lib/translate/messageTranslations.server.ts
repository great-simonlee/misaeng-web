import { getConversation } from '@lib/support/service.server'
import { supportBrand, SERVER_SUPPORT_BRAND } from '@lib/support/brand'
import { sendStaffPush, SUPER_ADMIN_EMAIL } from '@lib/support/staffPush.server'
import { enc, pointsRest } from '@lib/points/rest.server'

import type { TranslateKind, TranslateTarget } from './translate'

/*
 * Message translate (owner 12-13): the member sends only { kind, id }; the text comes from the database and only a
 * message the viewer RECEIVED can be translated — so the route can't be used as a free translator.
 * Translations are stored in message_translations (supabase/message_translations.sql) and reused by everyone.
 */

/** The text of a message the viewer received, or null (not found / not theirs / their own message). */
export async function receivedMessageText(uid: string, kind: TranslateKind, id: string): Promise<string | null> {
  if (kind === 'support') {
    const rows = await pointsRest<{ conversation_id: string; sender_type: string; body: string }[]>(
      `support_messages?id=eq.${enc(id)}&select=conversation_id,sender_type,body&limit=1`,
    )
    const message = rows?.[0]
    // The member's own lines are sender_type 'user'; staff / system lines are the ones they receive
    if (!message || message.sender_type === 'user') return null
    const conversation = await getConversation(message.conversation_id)
    if (!conversation || conversation.user_uid !== uid || supportBrand(conversation.brand) !== SERVER_SUPPORT_BRAND) return null
    return message.body
  }
  const rows = await pointsRest<{ inquiry_id: string; sender_id: string; body: string }[]>(
    `marketplace_inquiry_messages?id=eq.${enc(id)}&select=inquiry_id,sender_id,body&limit=1`,
  )
  const message = rows?.[0]
  if (!message || message.sender_id === uid) return null
  const threads = await pointsRest<{ seller_id: string; buyer_id: string }[]>(
    `marketplace_inquiries?id=eq.${enc(message.inquiry_id)}&select=seller_id,buyer_id&limit=1`,
  )
  const thread = threads?.[0]
  if (!thread || (thread.seller_id !== uid && thread.buyer_id !== uid)) return null
  return message.body
}

/** A stored translation, or null. Never throws (a missing table only means no reuse yet). */
export async function storedTranslation(kind: TranslateKind, id: string, target: TranslateTarget): Promise<string | null> {
  try {
    const rows = await pointsRest<{ translated: string }[]>(
      `message_translations?kind=eq.${enc(kind)}&message_id=eq.${enc(id.toLowerCase())}&target=eq.${enc(target)}&select=translated&limit=1`,
    )
    return rows?.[0]?.translated || null
  } catch (error) {
    console.error('Translate: stored lookup failed (run supabase/message_translations.sql?)', (error as Error)?.message)
    return null
  }
}

/** Stores a fresh translation (first one wins). Never throws. */
export async function storeTranslation(kind: TranslateKind, id: string, target: TranslateTarget, translated: string, model: string) {
  try {
    await pointsRest('message_translations?on_conflict=kind,message_id,target', {
      method: 'POST',
      prefer: 'resolution=ignore-duplicates,return=minimal',
      body: JSON.stringify({ kind, message_id: id.toLowerCase(), target, translated, model }),
    })
  } catch (error) {
    console.error('Translate: store failed (run supabase/message_translations.sql?)', (error as Error)?.message)
  }
}

let lastBreakerAlert = 0

/** Circuit breaker tripped: one staff push to the Super Admin per hour at most. */
export async function alertTranslatePaused(limit: number) {
  const now = Date.now()
  if (now - lastBreakerAlert < 60 * 60 * 1000) return
  lastBreakerAlert = now
  await sendStaffPush([SUPER_ADMIN_EMAIL], {
    title: 'Message translation paused',
    body: `More than ${limit} new translations in the last hour. New translations are paused until the hour passes; saved ones still show.`,
  }).catch((error) => console.error('Translate: breaker alert failed', error))
}
