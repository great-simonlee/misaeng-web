import { adminFindUserByEmail } from '@lib/auth/supabaseAuth.server'
import { postCommunitySpace, COMMUNITY_SPACES, type CommunitySpace } from '@lib/community/space'
import { enrichStoredCommunityPostCounts, getStoredCommunityPost, listStoredCommunityPostsRaw } from '@lib/supabase/community.server'
import { tallyPolls } from '@lib/supabase/pollVotes.server'
import { SUPER_ADMIN_EMAIL } from '@lib/support/staffPush.server'
import type { CommunityPost } from '@/types/nyc'
import { notifyUsersInChunks, previewText } from './notify.server'
import { feedTitle, localizeFeedTitle } from './pushTexts'
import {
  computeAudience,
  ineligibleReason,
  isPopularPushLive,
  MissingTable,
  PopularPushError,
  rest,
} from './popularPosts.server'

/*
 * 오늘의 질문 (owner 2026-12-11): an admin picks one feed question per community space in ERP → Feed picks, and it is
 * pushed that evening between 8 and 9 PM New York time so members drop in and answer. No question that day → a poll
 * can be picked instead. At most one per space per day (the unique index on feed_question_picks), nothing is chosen
 * automatically. The ERP cron calls dispatch every evening (Misaeng ERP Web vercel.json); a pick made after 9 PM goes out
 * the next evening.
 *
 * Audience = computeAudience() with the member switch 질문·투표 알림 (push_preferences.feed_question) and no cooldown
 * (it is once a day anyway): members of the space with an app device, minus the author, who turned it off, who already
 * viewed the post, who blocked the author, and who already have 2+ notifications today.
 * Same test gate as the popular post: while POPULAR_PUSH_LIVE is off a send goes only to the Super Admin.
 */

export const QUESTION_PUSH_KIND = 'feed_question'
const AUDIENCE = { kind: QUESTION_PUSH_KIND, pref: 'feed_question', cooldownMs: 0 } as const

const HOUR = 3_600_000
const WINDOW_HOURS = 72
const PER_SPACE = 15
/** 8:00–8:59 PM New York */
const SEND_HOUR = 20
const SEND_END_HOUR = 21

type PickRow = {
  id: string
  space: string
  post_id: string
  title: string
  body: string
  send_on: string
  status: 'scheduled' | 'sent' | 'cancelled' | 'failed'
  picked_by: string | null
  send_id: string | null
  note: string | null
  created_at: string
  sent_at: string | null
}

// No Chinese / Japanese / Thai push text yet: suggestions in English (owner 12-11, th 12-14)
const SPACE_LOCALE: Record<CommunitySpace, 'ko' | 'vi' | 'en'> = { ko: 'ko', vi: 'vi', cn: 'en', tw: 'en', ja: 'en', th: 'en', global: 'en' }
const SPACE_LABEL: Record<CommunitySpace, string> = { ko: 'Korean', vi: 'Vietnamese', cn: 'China', tw: 'Taiwan', ja: 'Japanese', th: 'Thai', global: 'Global' }

const plain = (html: string) =>
  String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

function nyParts(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now)
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00'
  return { date: `${get('year')}-${get('month')}-${get('day')}`, hour: Number(get('hour')) }
}

/** The NY date (YYYY-MM-DD) a pick made now goes out on: today until 9 PM, else tomorrow. */
export function sendDateFor(now = new Date()) {
  const { date, hour } = nyParts(now)
  if (hour < SEND_END_HOUR) return date
  return nyParts(new Date(now.getTime() + 6 * HOUR)).date
}

function suggestText(locale: 'ko' | 'vi' | 'en', post: CommunityPost, isPoll: boolean) {
  const body = previewText(post.title ? `${post.title} ${plain(post.contentHtml)}` : post.description || plain(post.contentHtml), 80)
  return { title: feedTitle(isPoll ? 'questionPoll' : 'question', locale), body }
}

async function picksFrom(dateFrom: string): Promise<PickRow[] | null> {
  try {
    return (await rest<PickRow[]>(`feed_question_picks?send_on=gte.${dateFrom}&select=*&order=send_on.desc,created_at.desc&limit=200`)) ?? []
  } catch (error) {
    if (error instanceof MissingTable) return null
    throw error
  }
}

// MARK: candidates

export type QuestionCandidate = {
  postId: string
  kind: 'question' | 'poll'
  title: string
  preview: string
  authorNickname: string | null
  topic: string | null
  createdAt: string
  counts: { comments: number; pollVoters: number; likes: number; views: number }
  suggested: { title: string; body: string }
}

/** Open questions (not resolved, fewest answers first), then polls, per space — posts of the last 72 hours. */
export async function listQuestionCandidates() {
  const now = Date.now()
  const today = sendDateFor()
  const [posts, picks] = await Promise.all([listStoredCommunityPostsRaw('feed'), picksFrom(nyParts().date)])
  const picked = new Set((picks ?? []).filter((p) => p.status !== 'cancelled').map((p) => p.post_id))
  const recent = posts.filter((p) => (p.createdAt || 0) >= now - WINDOW_HOURS * HOUR && (p.isQuestion || p.poll) && !picked.has(p.id))
  const eligible: CommunityPost[] = []
  for (let i = 0; i < recent.length; i += 20) {
    const chunk = recent.slice(i, i + 20)
    const reasons = await Promise.all(chunk.map((p) => ineligibleReason(p, now, 0)))
    chunk.forEach((p, index) => {
      if (!reasons[index] && !(p.isQuestion && p.adoptedCommentId)) eligible.push(p)
    })
  }
  const [withCounts, tallies] = await Promise.all([
    Promise.all(eligible.map((p) => enrichStoredCommunityPostCounts(p).catch(() => p))),
    tallyPolls(eligible.filter((p) => p.poll).map((p) => p.id)),
  ])
  const bySpace = new Map<CommunitySpace, QuestionCandidate[]>()
  for (const post of withCounts) {
    const space = postCommunitySpace(post)
    const kind = post.isQuestion ? 'question' : 'poll'
    const candidate: QuestionCandidate = {
      postId: post.id,
      kind,
      title: previewText(post.title || '', 80),
      preview: previewText(post.description || plain(post.contentHtml) || post.title || '', 160),
      authorNickname: post.authorNickname || null,
      topic: post.location?.trim() || null,
      createdAt: new Date(post.createdAt).toISOString(),
      counts: {
        comments: post.commentCount || 0,
        pollVoters: tallies.get(post.id)?.voters ?? 0,
        likes: post.recommendCount || 0,
        views: post.viewCount || 0,
      },
      suggested: suggestText(SPACE_LOCALE[space], post, kind === 'poll'),
    }
    bySpace.set(space, [...(bySpace.get(space) ?? []), candidate])
  }
  const order = (a: QuestionCandidate, b: QuestionCandidate) =>
    a.kind !== b.kind
      ? a.kind === 'question'
        ? -1
        : 1
      : a.kind === 'question'
        ? a.counts.comments - b.counts.comments || b.createdAt.localeCompare(a.createdAt)
        : b.createdAt.localeCompare(a.createdAt)
  return {
    live: isPopularPushLive(),
    testRecipientEmail: SUPER_ADMIN_EMAIL,
    setupRequired: picks === null,
    sendWindow: '8–9 PM ET',
    nextSendDate: today,
    spaces: COMMUNITY_SPACES.map((space) => ({
      space,
      label: SPACE_LABEL[space],
      locale: SPACE_LOCALE[space],
      scheduled: (picks ?? []).filter((p) => p.space === space && p.status === 'scheduled').map(pickView),
      candidates: (bySpace.get(space) ?? []).sort(order).slice(0, PER_SPACE),
    })),
  }
}

function pickView(row: PickRow) {
  return {
    id: row.id,
    space: row.space,
    postId: row.post_id,
    title: row.title,
    body: row.body,
    sendOn: row.send_on,
    status: row.status,
    pickedBy: row.picked_by,
    sendId: row.send_id,
    note: row.note,
    createdAt: row.created_at,
    sentAt: row.sent_at,
  }
}

// MARK: schedule

/** Schedules the post for the next 8–9 PM window of its space; replaces that day's earlier pick (one per day). */
export async function scheduleQuestionPick(input: { postId: string; title: string; body: string; pickedBy: string }) {
  const title = String(input.title || '').replace(/\s+/g, ' ').trim()
  const body = String(input.body || '').replace(/\s+/g, ' ').trim()
  if (!title || title.length > 80) throw new PopularPushError('A title (up to 80 characters) is required.')
  if (body.length > 200) throw new PopularPushError('The body can be up to 200 characters.')
  const post = await getStoredCommunityPost(String(input.postId || '').trim())
  if (!post) throw new PopularPushError('Post not found.', 404)
  if (!post.isQuestion && !post.poll) throw new PopularPushError('Only a question or a poll can be picked.', 400)
  const reason = await ineligibleReason(post, Date.now(), 0)
  if (reason) throw new PopularPushError(reason, 409, 'INELIGIBLE')
  const space = postCommunitySpace(post)
  const sendOn = sendDateFor()
  try {
    // One per space per day: the earlier pick of that day is cancelled first
    await rest(`feed_question_picks?space=eq.${space}&send_on=eq.${sendOn}&status=eq.scheduled`, {
      method: 'PATCH',
      prefer: 'return=minimal',
      body: JSON.stringify({ status: 'cancelled', note: 'Replaced by another pick' }),
    })
    const rows = await rest<PickRow[]>('feed_question_picks?select=*', {
      method: 'POST',
      prefer: 'return=representation',
      body: JSON.stringify({ space, post_id: post.id, title, body, send_on: sendOn, status: 'scheduled', picked_by: input.pickedBy.slice(0, 200) || null }),
    })
    return { ok: true, pick: rows?.[0] ? pickView(rows[0]) : null }
  } catch (error) {
    if (error instanceof MissingTable) throw new PopularPushError('Run supabase/feed_questions.sql first.', 503, 'SETUP_REQUIRED')
    if (/409|23505/.test((error as Error)?.message || '')) {
      throw new PopularPushError('A question for this evening was already sent in this community.', 409, 'ALREADY_SENT')
    }
    throw error
  }
}

export async function cancelQuestionPick(id: string) {
  const pickId = String(id || '').trim()
  if (!/^[0-9a-f-]{36}$/i.test(pickId)) throw new PopularPushError('id is required.')
  const rows = await rest<PickRow[]>(`feed_question_picks?id=eq.${pickId}&status=eq.scheduled&select=*`, {
    method: 'PATCH',
    prefer: 'return=representation',
    body: JSON.stringify({ status: 'cancelled', note: 'Cancelled in ERP' }),
  })
  if (!rows?.length) throw new PopularPushError('The pick was not found or has already been sent.', 404)
  return { ok: true }
}

// MARK: dispatch (ERP cron, every evening)

/** Sends today's scheduled picks, only between 8 and 9 PM New York time. Safe to call more than once. */
export async function dispatchQuestionPicks(now = new Date()) {
  const { date, hour } = nyParts(now)
  if (hour < SEND_HOUR || hour >= SEND_END_HOUR) return { ok: true, skipped: `Outside 8–9 PM ET (now ${hour}:00 ET).`, sent: [] }
  const due = (await picksFrom(date))?.filter((p) => p.send_on === date && p.status === 'scheduled') ?? []
  const sent: Array<{ pickId: string; space: string; recipients: number; testMode: boolean } | { pickId: string; error: string }> = []
  for (const pick of due) {
    // Claim it first so two cron calls never send it twice
    const claimed = await rest<PickRow[]>(`feed_question_picks?id=eq.${pick.id}&status=eq.scheduled&select=id`, {
      method: 'PATCH',
      prefer: 'return=representation',
      body: JSON.stringify({ status: 'sent', sent_at: new Date().toISOString() }),
    })
    if (!claimed?.length) continue
    try {
      const result = await sendPick(pick)
      await rest(`feed_question_picks?id=eq.${pick.id}`, { method: 'PATCH', prefer: 'return=minimal', body: JSON.stringify({ send_id: result.sendId }) })
      sent.push({ pickId: pick.id, space: pick.space, recipients: result.recipientCount, testMode: result.testMode })
    } catch (error) {
      const message = (error as Error)?.message || 'Send failed.'
      await rest(`feed_question_picks?id=eq.${pick.id}`, {
        method: 'PATCH',
        prefer: 'return=minimal',
        body: JSON.stringify({ status: 'failed', note: message.slice(0, 300) }),
      }).catch(() => null)
      sent.push({ pickId: pick.id, error: message })
    }
  }
  return { ok: true, date, sent }
}

async function sendPick(pick: PickRow) {
  const post = await getStoredCommunityPost(pick.post_id)
  if (!post) throw new PopularPushError('The post was deleted.', 404)
  const reason = await ineligibleReason(post, Date.now(), 0)
  if (reason) throw new PopularPushError(reason, 409, 'INELIGIBLE')
  const audience = await computeAudience(post, AUDIENCE)
  const live = audience.live
  let recipients = audience.userIds
  if (!live) {
    const admin = await adminFindUserByEmail(SUPER_ADMIN_EMAIL).catch(() => null)
    if (!admin?.id) throw new PopularPushError('The Super Admin account was not found.', 500)
    recipients = [admin.id]
  }
  const rows = await rest<{ id: string }[]>('push_sends?select=id', {
    method: 'POST',
    prefer: 'return=representation',
    body: JSON.stringify({
      kind: QUESTION_PUSH_KIND,
      post_id: post.id,
      space: audience.space,
      title: pick.title,
      body: pick.body,
      audience_count: audience.audience,
      recipient_count: recipients.length,
      test_mode: !live,
      sent_by: pick.picked_by,
    }),
  })
  const sendId = rows?.[0]?.id || ''
  if (!sendId) throw new PopularPushError('The send could not be recorded.', 500)
  for (let i = 0; i < recipients.length; i += 500) {
    await rest('push_send_recipients?on_conflict=send_id,user_id', {
      method: 'POST',
      prefer: 'resolution=ignore-duplicates,return=minimal',
      body: JSON.stringify(recipients.slice(i, i + 500).map((user_id) => ({ send_id: sendId, user_id, kind: QUESTION_PUSH_KIND }))),
    }).catch((error) => console.error('Question push recipients insert error:', error))
  }
  const localized = localizeFeedTitle(pick.title)
  notifyUsersInChunks({
    type: 'feed_question',
    userIds: recipients,
    // A suggested headline left as is goes out in each member's app language (owner 12-15)
    build: (_t, locale) => ({
      title: localized ? localized(locale) : pick.title,
      body: pick.body,
      data: { type: QUESTION_PUSH_KIND, postId: post.id, boardId: 'feed', board: 'feed', space: audience.space, sendId },
      threadId: 'feed-question',
    }),
  })
  return { sendId, recipientCount: recipients.length, testMode: !live }
}

/** Past picks (sent / failed / cancelled) for the ERP history. */
export async function questionPickHistory(limit = 30) {
  try {
    const rows =
      (await rest<PickRow[]>(`feed_question_picks?status=neq.scheduled&select=*&order=created_at.desc&limit=${Math.min(100, Math.max(1, limit))}`)) ?? []
    return { picks: rows.map(pickView) }
  } catch (error) {
    if (error instanceof MissingTable) return { picks: [], setupRequired: true }
    throw error
  }
}

