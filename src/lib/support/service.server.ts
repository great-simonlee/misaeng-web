import { after } from 'next/server'

import { markThreadRead } from '@lib/push/inbox.server'
import { getStoredHousingListing } from '@lib/supabase/housing.server'
import { loadWaitingRoommates } from '@lib/housing/waitingRoommates.server'
import { listingCanHaveWaitingRoommates } from '@lib/housing/waitingRoommates'
import { profileCommunitySpace } from '@lib/community/space'
import { getSupabaseProfile } from '@lib/supabase/profile.server'

import { SUPPORT_BRAND } from './brand'
import { broadcastSignals, staffTopic, userTopic, type SupportSignal } from './realtime.server'
import { redactSensitive } from './redact'
import { resolveRoommateRef, roommateInfoLine, roommatePushLine, type WaitingRoommateRef } from './roommateInquiry'
import { spaceAssigneeFor } from './routing'
import { eq, inList, supportRest } from './rest.server'
import { getSupportSettings, normalizeEmail, supportFeatureOn } from './settings.server'
import { housingLeadPush, pushPreview, sendStaffPush, SUPER_ADMIN_EMAIL } from './staffPush.server'
import { notifyTeamOfNewConversation, notifyUserOfStaffReply } from './userNotify.server'
import type {
  ConversationRow,
  HousingProfile,
  ListingSnapshot,
  MessageRow,
  StaffRow,
  SupportKind,
} from './types'

export class SupportError extends Error {
  constructor(
    readonly key: string,
    readonly status = 400,
    readonly code = 'SUPPORT_ERROR',
  ) {
    super(key)
  }
}

export const MESSAGE_MAX = 2000
const PER_MINUTE = 10
const PER_HOUR = 60

const runAfter = (task: () => Promise<unknown>) => {
  const run = () => task().catch((error) => console.error('Support background task failed:', error))
  try {
    after(run)
  } catch {
    void run()
  }
}

// MARK: users

export async function userInboxKey(uid: string): Promise<string> {
  const rows = await supportRest<{ inbox_key: string }[]>(`support_user_state?uid=${eq(uid)}&select=inbox_key`)
  if (rows?.[0]?.inbox_key) return rows[0].inbox_key
  const created = await supportRest<{ inbox_key: string }[]>('support_user_state?on_conflict=uid', {
    method: 'POST',
    prefer: 'resolution=ignore-duplicates,return=representation',
    body: JSON.stringify({ uid }),
  })
  if (created?.[0]?.inbox_key) return created[0].inbox_key
  const again = await supportRest<{ inbox_key: string }[]>(`support_user_state?uid=${eq(uid)}&select=inbox_key`)
  const key = again?.[0]?.inbox_key
  if (!key) throw new Error('support inbox key missing')
  return key
}

async function userInboxKeyIfAny(uid: string): Promise<string | null> {
  const rows = await supportRest<{ inbox_key: string }[]>(`support_user_state?uid=${eq(uid)}&select=inbox_key`).catch(() => [])
  return rows?.[0]?.inbox_key ?? null
}

// MARK: staff

export async function staffRows(emails?: string[]): Promise<StaffRow[]> {
  const filter = emails ? `&email=in.${encodeURIComponent(inList(emails.map(normalizeEmail).filter(Boolean)))}` : ''
  if (emails && emails.length === 0) return []
  return (await supportRest<StaffRow[]>(`support_staff?select=*${filter}&order=rotation_order.asc,email.asc`)) ?? []
}

/** Staff channels that should hear about a conversation: its assignee and every admin. */
async function staffTopicsFor(assignee: string | null) {
  const settings = await getSupportSettings()
  const emails = [...new Set([normalizeEmail(assignee), ...settings.admins.map(normalizeEmail)].filter(Boolean))]
  const rows = await staffRows(emails).catch(() => [])
  return rows.filter((r) => r.active).map((r) => staffTopic(r.inbox_key))
}

export async function signalConversation(
  row: Pick<ConversationRow, 'id' | 'user_uid' | 'assignee_email'>,
  kind: SupportSignal['k'],
) {
  const [userKey, staff] = await Promise.all([userInboxKeyIfAny(row.user_uid), staffTopicsFor(row.assignee_email)])
  await broadcastSignals([...(userKey ? [userTopic(userKey)] : []), ...staff], { c: row.id, k: kind })
}

// MARK: events

export async function logEvent(conversationId: string | null, type: string, actor: string, data: Record<string, unknown> = {}) {
  await supportRest('support_events', {
    method: 'POST',
    prefer: 'return=minimal',
    body: JSON.stringify({ conversation_id: conversationId, type, actor, data }),
  }).catch((error) => console.error('Support event log failed:', error))
}

// MARK: conversations

export async function getConversation(id: string): Promise<ConversationRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const rows = await supportRest<ConversationRow[]>(`support_conversations?id=${eq(id)}&select=*`)
  return rows?.[0] ?? null
}

/** A user's Misaeng conversations (rows of a retired brand are never listed). */
export async function listUserConversations(uid: string, kinds: SupportKind[]) {
  return (
    (await supportRest<ConversationRow[]>(
      `support_conversations?user_uid=${eq(uid)}&brand=${eq(SUPPORT_BRAND)}&kind=in.${encodeURIComponent(inList(kinds))}&select=*&order=last_message_at.desc&limit=100`,
    )) ?? []
  )
}

export async function listMessages(conversationId: string, after?: string | null): Promise<MessageRow[]> {
  const since = after && !Number.isNaN(Date.parse(after)) ? `&created_at=gt.${encodeURIComponent(new Date(after).toISOString())}` : ''
  return (
    (await supportRest<MessageRow[]>(
      `support_messages?conversation_id=${eq(conversationId)}${since}&select=*&order=created_at.asc&limit=1000`,
    )) ?? []
  )
}

export async function markUserRead(row: ConversationRow) {
  runAfter(() => markThreadRead(row.user_uid, `support-${row.id}`))
  if (row.user_unread === 0 && row.user_email_due_at === null) return
  await supportRest(`support_conversations?id=${eq(row.id)}`, {
    method: 'PATCH',
    prefer: 'return=minimal',
    body: JSON.stringify({ user_unread: 0, user_last_read_at: new Date().toISOString(), user_email_due_at: null }),
  })
  runAfter(() => signalConversation(row, 'read'))
}

export async function userUnreadTotal(uid: string) {
  const rows = await supportRest<{ user_unread: number }[]>(
    `support_conversations?user_uid=${eq(uid)}&brand=${eq(SUPPORT_BRAND)}&user_unread=gt.0&select=user_unread`,
  ).catch(() => [])
  return (rows ?? []).reduce((sum, r) => sum + (r.user_unread || 0), 0)
}

async function assertRateLimit(uid: string) {
  const since = (ms: number) => encodeURIComponent(new Date(Date.now() - ms).toISOString())
  const [minute, hour] = await Promise.all([
    supportRest<{ id: string }[]>(`support_messages?sender_uid=${eq(uid)}&created_at=gt.${since(60_000)}&select=id&limit=${PER_MINUTE}`),
    supportRest<{ id: string }[]>(`support_messages?sender_uid=${eq(uid)}&created_at=gt.${since(3_600_000)}&select=id&limit=${PER_HOUR}`),
  ])
  if ((minute?.length ?? 0) >= PER_MINUTE || (hour?.length ?? 0) >= PER_HOUR) {
    throw new SupportError('support.tooMany', 429, 'RATE_LIMITED')
  }
}

function cleanBody(body: unknown) {
  const text = String(body ?? '').replace(/\r\n/g, '\n').trim()
  if (!text) throw new SupportError('support.emptyMessage', 400, 'EMPTY_MESSAGE')
  if (text.length > MESSAGE_MAX) throw new SupportError('support.tooLong', 400, 'MESSAGE_TOO_LONG')
  return redactSensitive(text)
}

async function addMessage(input: {
  conversationId: string
  senderType: 'user' | 'staff' | 'system'
  senderUid?: string | null
  senderEmail?: string | null
  senderDisplay?: string | null
  body: string
  redactions?: number
}): Promise<MessageRow> {
  const rows = await supportRest<MessageRow[]>('rpc/support_add_message', {
    method: 'POST',
    body: JSON.stringify({
      p_conversation: input.conversationId,
      p_sender_type: input.senderType,
      p_sender_uid: input.senderUid ?? null,
      p_sender_email: input.senderEmail ?? null,
      p_sender_display: input.senderDisplay ?? null,
      p_body: input.body,
      p_redactions: input.redactions ?? 0,
    }),
  })
  return rows[0]
}

function listingSnapshotFrom(listing: Awaited<ReturnType<typeof getStoredHousingListing>>): ListingSnapshot | null {
  if (!listing) return null
  const unit = listing.unit
  const address = listing.property?.displayedAddress || listing.property?.address || ''
  return {
    title: [address, unit?.unitNumber ? `#${unit.unitNumber}` : ''].filter(Boolean).join(' '),
    address,
    area: listing.property?.area || '',
    price: unit?.netPrice || unit?.price || null,
    photo: unit?.images?.[0] || null,
    propertyId: listing.sourcePropertyId ?? null,
    unitId: listing.sourceUnitId ?? null,
  }
}

async function displayNameFor(uid: string, fallback?: string | null) {
  const profile = await getSupabaseProfile(uid).catch(() => null)
  const name = profile?.nickname || [profile?.firstName, profile?.lastName].filter(Boolean).join(' ')
  return (name || fallback || '').trim() || null
}

/** Next staff in the housing rotation (moves the rotation cursor). */
async function takeNextAssignee(): Promise<string | null> {
  return supportRest<string | null>('rpc/support_take_next_assignee', { method: 'POST', body: '{}' })
}

/**
 * The community owner for this member (Misaeng, owner 2026-12-17): housing.space_assignees[their space] when that
 * staff row is active (accepting / rotation don't matter: she owns her community's leads). Null when nobody is set,
 * she is inactive or the profile can't be read (never blocks an inquiry).
 */
async function spaceAssigneeOf(uid: string, settings: Awaited<ReturnType<typeof getSupportSettings>>): Promise<string | null> {
  if (Object.keys(settings['housing.space_assignees']).length === 0) return null
  try {
    const space = profileCommunitySpace(await getSupabaseProfile(uid))
    const email = spaceAssigneeFor(settings, space)
    if (!email) return null
    const [row] = await staffRows([email])
    return row?.active ? row.email : null
  } catch (error) {
    console.error('Support community assignee lookup failed:', error)
    return null
  }
}

/**
 * Assignee for a new housing lead (listing chats and 전문가 상담 alike): the member's community owner first
 * (housing.space_assignees); then a returning user goes back to their last housing assignee (if still active,
 * accepting and in the rotation); otherwise the rotation; nobody available → the final escalation contact.
 */
async function pickHousingAssignee(uid: string): Promise<{ email: string; reason: string }> {
  const settings = await getSupportSettings()
  const owner = await spaceAssigneeOf(uid, settings)
  if (owner) return { email: normalizeEmail(owner), reason: 'space' }
  const previous = await supportRest<{ assignee_email: string | null }[]>(
    `support_conversations?user_uid=${eq(uid)}&kind=eq.housing&brand=${eq(SUPPORT_BRAND)}&assignee_email=not.is.null&select=assignee_email&order=created_at.desc&limit=1`,
  )
  const last = normalizeEmail(previous?.[0]?.assignee_email)
  if (last) {
    const [row] = await staffRows([last])
    if (row?.active && row.accepting && row.in_rotation === true) return { email: last, reason: 'returning_user' }
  }
  const next = await takeNextAssignee()
  if (next) return { email: normalizeEmail(next), reason: 'round_robin' }
  return { email: normalizeEmail(settings['escalation.final']), reason: 'no_staff' }
}

export type StartUser = { uid: string; email: string | null; displayName?: string | null }

export async function saveHousingProfile(uid: string, profile: HousingProfile, skipConfirmDays?: number) {
  const body: Record<string, unknown> = { uid, profile, updated_at: new Date().toISOString() }
  if (skipConfirmDays !== undefined) {
    body.skip_confirm_until = skipConfirmDays > 0 ? new Date(Date.now() + skipConfirmDays * 86_400_000).toISOString() : null
  }
  await supportRest('support_housing_profiles?on_conflict=uid', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates,return=minimal',
    body: JSON.stringify(body),
  })
}

export async function getHousingProfile(uid: string) {
  const rows = await supportRest<{ profile: HousingProfile; skip_confirm_until: string | null; updated_at: string }[]>(
    `support_housing_profiles?uid=${eq(uid)}&select=profile,skip_confirm_until,updated_at`,
  )
  return rows?.[0] ?? null
}

/**
 * The waiting roommate the member picked (owner 2026-12-23), resolved against the listing's private roommates object.
 * A storage hiccup never blocks the inquiry: the id is kept and staff resolve it in the ERP.
 */
async function waitingRoommateRef(listingId: string | null, roommateId: string | null | undefined): Promise<WaitingRoommateRef | null> {
  if (!roommateId || !listingId) return null
  const stored = listingCanHaveWaitingRoommates(listingId) ? await loadWaitingRoommates(listingId).catch(() => null) : null
  return resolveRoommateRef(roommateId, stored?.roommates)
}

/**
 * Staff-only info line in the chat ("Wants to live with a waiting roommate: …"). Inserted directly (not through
 * support_add_message): it must not count as unread, move the preview or change the status; the member APIs drop
 * `system` lines, the ERP shows them as a centred note.
 */
async function addRoommateInfoLine(conversationId: string, ref: WaitingRoommateRef) {
  await supportRest('support_messages', {
    method: 'POST',
    prefer: 'return=minimal',
    body: JSON.stringify({ conversation_id: conversationId, sender_type: 'system', sender_display: 'Misaeng', body: roommateInfoLine(ref) }),
  }).catch((error) => console.error('Support roommate info line failed:', error))
}

/** Housing chat from a listing. An open chat about the same listing continues instead of starting a second one. */
export async function startHousingConversation(input: {
  user: StartUser
  listingId: string | null
  message: string
  profile: HousingProfile
  city?: string | null
  /** 전문가 상담 from the Housing tab (owner 12-14): no listing; the staff push says so. */
  consult?: boolean
  /**
   * "이 룸메이트와 함께 살고 싶어요" (owner 2026-12-23): the waiting roommate's opaque id (ERP client hash) the member picked.
   * Kept on the chat's listing snapshot (`waitingRoommateId`) and in the event log, so staff know which roommate it was.
   */
  roommateId?: string | null
}) {
  const settings = await getSupportSettings()
  if (!supportFeatureOn(settings, 'support.enabled', input.user.email)) throw new SupportError('support.disabled', 403, 'SUPPORT_DISABLED')
  const { text, redactions } = cleanBody(input.message)
  await assertRateLimit(input.user.uid)

  if (input.listingId) {
    const existing = await supportRest<ConversationRow[]>(
      `support_conversations?user_uid=${eq(input.user.uid)}&brand=${eq(SUPPORT_BRAND)}&kind=eq.housing&listing_id=${eq(input.listingId)}&status=neq.closed&select=*&order=created_at.desc&limit=1`,
    )
    if (existing?.[0]) {
      const row = existing[0]
      // The chat continues: the newly picked roommate replaces the one on the snapshot, and staff get the info line,
      // a lead-style alert and the team mail (a plain follow-up message would only reach the assignee as chat text).
      const ref = await waitingRoommateRef(input.listingId, input.roommateId)
      if (ref) {
        const snapshot = { ...(row.listing_snapshot ?? {}), waitingRoommateId: ref.id, waitingRoommate: ref }
        await supportRest(`support_conversations?id=${eq(row.id)}`, {
          method: 'PATCH',
          prefer: 'return=minimal',
          body: JSON.stringify({ listing_snapshot: snapshot }),
        }).catch((error) => console.error('Support roommate ref failed:', error))
        await logEvent(row.id, 'waiting_roommate', 'user', { roommateId: ref.id, summary: ref.summary, found: ref.found })
        await addRoommateInfoLine(row.id, ref)
      }
      await addUserMessage(input.user, { ...row, listing_snapshot: ref ? { ...(row.listing_snapshot ?? {}), waitingRoommateId: ref.id, waitingRoommate: ref } : row.listing_snapshot }, text, redactions, true, ref
        ? { settings, ref }
        : undefined)
      const conversation = (await getConversation(row.id))!
      if (ref) runAfter(() => notifyTeamOfNewConversation(conversation, text, { roommate: roommatePushLine(ref) }))
      return { conversation, created: false }
    }
  }

  const listing = input.listingId ? await getStoredHousingListing(input.listingId).catch(() => null) : null
  const roommate = await waitingRoommateRef(input.listingId, input.roommateId)
  const assignee = await pickHousingAssignee(input.user.uid)
  const now = new Date().toISOString()
  const userName = input.profile.name?.trim() || (await displayNameFor(input.user.uid, input.user.displayName))
  const [row] = await supportRest<ConversationRow[]>('support_conversations', {
    method: 'POST',
    prefer: 'return=representation',
    body: JSON.stringify({
      brand: SUPPORT_BRAND,
      kind: 'housing',
      city: input.city || listing?.city || 'nyc',
      user_uid: input.user.uid,
      user_email: input.user.email,
      user_name: userName,
      listing_id: input.listingId,
      listing_snapshot: roommate ? { ...(listingSnapshotFrom(listing) ?? {}), waitingRoommateId: roommate.id, waitingRoommate: roommate } : listingSnapshotFrom(listing),
      housing_snapshot: input.profile,
      assignee_email: assignee.email,
      assigned_at: now,
    }),
  })
  // The roommate line first: staff read "wants to live with …" above the member's own words
  if (roommate) await addRoommateInfoLine(row.id, roommate)
  await addMessage({
    conversationId: row.id,
    senderType: 'user',
    senderUid: input.user.uid,
    senderDisplay: userName,
    body: text,
    redactions,
  })
  await logEvent(row.id, 'assign', 'system', { to: assignee.email, reason: assignee.reason })
  if (roommate) await logEvent(row.id, 'waiting_roommate', 'user', { roommateId: roommate.id, summary: roommate.summary, found: roommate.found })
  const conversation = (await getConversation(row.id))!
  runAfter(async () => {
    await Promise.all([
      signalConversation(conversation, 'message'),
      // Owner 12-11: every new housing lead also alerts the support admins and always the Super Admin (ERP app push)
      sendStaffPush([assignee.email, ...(settings.admins ?? []), SUPER_ADMIN_EMAIL], {
        ...housingLeadPush({
          userName,
          listingTitle: input.consult ? 'Expert consult (Housing tab)' : conversation.listing_snapshot?.title,
          profile: input.profile,
          message: text,
          roommate: roommate ? roommatePushLine(roommate) : null,
        }),
        data: { type: 'support', conversationId: conversation.id },
        threadId: `support-${conversation.id}`,
        sound: 'lead',
      }),
      notifyTeamOfNewConversation(conversation, text, roommate ? { roommate: roommatePushLine(roommate) } : undefined),
    ])
  })
  return { conversation, created: true }
}

/** 문의/건의 thread (web + app). */
export async function startInquiry(input: {
  user: StartUser
  kind: 'question' | 'suggestion'
  title: string
  message: string
}) {
  const settings = await getSupportSettings()
  if (!supportFeatureOn(settings, 'inquiry.enabled', input.user.email)) throw new SupportError('support.disabled', 403, 'SUPPORT_DISABLED')
  const title = String(input.title || '').replace(/\s+/g, ' ').trim().slice(0, 120)
  if (!title) throw new SupportError('support.titleRequired', 400, 'TITLE_REQUIRED')
  const { text, redactions } = cleanBody(input.message)
  await assertRateLimit(input.user.uid)
  const assignee = normalizeEmail(settings['inquiry.assignee'])
  const userName = await displayNameFor(input.user.uid, input.user.displayName)
  const [row] = await supportRest<ConversationRow[]>('support_conversations', {
    method: 'POST',
    prefer: 'return=representation',
    body: JSON.stringify({
      brand: SUPPORT_BRAND,
      kind: input.kind,
      user_uid: input.user.uid,
      user_email: input.user.email,
      user_name: userName,
      title,
      assignee_email: assignee || null,
      assigned_at: new Date().toISOString(),
    }),
  })
  await addMessage({ conversationId: row.id, senderType: 'user', senderUid: input.user.uid, senderDisplay: userName, body: text, redactions })
  await logEvent(row.id, 'assign', 'system', { to: assignee, reason: 'inquiry' })
  const conversation = (await getConversation(row.id))!
  // New 문의/건의 → the assignee, every support admin and always the Super Admin (inquiry.assignee may point elsewhere)
  const alertTo = [assignee, ...(settings.admins ?? []), SUPER_ADMIN_EMAIL]
  runAfter(async () => {
    await Promise.all([
      sendStaffPush(alertTo, {
        title: `${input.kind === 'suggestion' ? '💡 New suggestion' : '💬 New inquiry'} · ${title}`,
        body: `${userName || 'A user'}: ${pushPreview(text, 140)}`,
        data: { type: 'inquiry', conversationId: conversation.id },
        threadId: `support-${conversation.id}`,
        sound: 'lead',
      }),
      notifyTeamOfNewConversation(conversation, text),
    ])
  })
  return conversation
}

/**
 * `roommate` (a reused housing chat where the member just picked a waiting roommate, owner 2026-12-23): the alert goes
 * out like a new lead — assignee, support admins and the Super Admin — with the roommate in it.
 */
export async function addUserMessage(
  user: StartUser,
  row: ConversationRow,
  body: string,
  redactions?: number,
  preCleaned = false,
  roommate?: { settings: Awaited<ReturnType<typeof getSupportSettings>>; ref: WaitingRoommateRef },
) {
  let text = body
  let masked = redactions ?? 0
  if (!preCleaned) {
    const cleaned = cleanBody(body)
    text = cleaned.text
    masked = cleaned.redactions
    await assertRateLimit(user.uid)
  }
  const message = await addMessage({
    conversationId: row.id,
    senderType: 'user',
    senderUid: user.uid,
    senderDisplay: row.user_name,
    body: text,
    redactions: masked,
  })
  if (row.status === 'closed') await logEvent(row.id, 'reopen', `user:${user.uid}`)
  runAfter(async () => {
    const photo = (await getSupabaseProfile(row.user_uid).catch(() => null))?.photoURL?.trim()
    await Promise.all([
      signalConversation(row, 'message'),
      roommate
        ? sendStaffPush([row.assignee_email, ...(roommate.settings.admins ?? []), SUPER_ADMIN_EMAIL], {
            title: `🧑‍🤝‍🧑 Roommate interest${row.listing_snapshot?.title ? ` · ${row.listing_snapshot.title}` : ''}`,
            subtitle: row.user_name || 'A user',
            body: [roommatePushLine(roommate.ref), `“${pushPreview(text, 120)}”`].join(' — '),
            data: { type: 'support', conversationId: row.id },
            threadId: `support-${row.id}`,
            sound: 'lead',
          })
        : // A message in an open conversation: just who and what (KakaoTalk style, no listing)
          sendStaffPush([row.assignee_email], {
            title: row.user_name || 'User',
            body: pushPreview(text),
            data: { type: row.kind === 'housing' ? 'support' : 'inquiry', conversationId: row.id },
            threadId: `support-${row.id}`,
            sound: 'message',
            sender: { id: row.user_uid, name: row.user_name || 'User', avatarUrl: photo && /^https?:\/\//i.test(photo) ? photo : null },
          }),
    ])
  })
  return message
}

// MARK: staff events from the ERP (/api/internal/support)

export async function handleStaffMessage(conversationId: string) {
  const row = await getConversation(conversationId)
  if (!row) return
  const settings = await getSupportSettings()
  const due = new Date(Date.now() + Math.max(1, settings['email.delay_minutes']) * 60_000).toISOString()
  await supportRest(`support_conversations?id=${eq(row.id)}&user_unread=gt.0`, {
    method: 'PATCH',
    prefer: 'return=minimal',
    body: JSON.stringify({ user_email_due_at: due }),
  })
  await Promise.all([signalConversation(row, 'message'), notifyUserOfStaffReply(row)])
}

export async function handleAssigned(conversationId: string, by: string) {
  const row = await getConversation(conversationId)
  if (!row) return
  await Promise.all([
    signalConversation(row, 'assign'),
    sendStaffPush([row.assignee_email], {
      title: row.kind === 'housing' ? 'Housing lead assigned to you' : 'Inquiry assigned to you',
      sound: 'lead',
      body: `${row.user_name || 'A user'}${row.listing_snapshot?.title ? ` · ${row.listing_snapshot.title}` : row.title ? ` · ${row.title}` : ''}${by ? ` (by ${by})` : ''}`,
      data: { type: row.kind === 'housing' ? 'support' : 'inquiry', conversationId: row.id },
      threadId: `support-${row.id}`,
    }),
  ])
}

export { addMessage as addSupportMessage }
