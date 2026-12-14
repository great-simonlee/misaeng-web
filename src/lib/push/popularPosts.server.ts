import { adminFindUserByEmail, adminGetUser } from '@lib/auth/supabaseAuth.server'
import { readBlockedUsers } from '@lib/community/blocks.server'
import { postCommunitySpace, viewerCommunitySpace, COMMUNITY_SPACES, type CommunitySpace } from '@lib/community/space'
import { listProfileCache } from '@lib/supabase/listCache.server'
import { getSupabaseProfile, type SupabaseProfileRecord } from '@lib/supabase/profile.server'
import {
  enrichStoredCommunityPostCounts,
  getStoredCommunityPost,
  listStoredCommunityPostsRaw,
} from '@lib/supabase/community.server'
import { tallyPolls } from '@lib/supabase/pollVotes.server'
import { isModerationHidden } from '@lib/community/moderation'
import { isHeldPost } from '@lib/community/heldPosts'
import { SUPER_ADMIN_EMAIL } from '@lib/support/staffPush.server'
import type { CommunityPost } from '@/types/nyc'
import { notifyUsersInChunks, previewText } from './notify.server'
import { listPushUserIds, usersWithTypeOff } from './store.server'

/*
 * 오늘의 인기 글 (owner 2026-12-10), phase 1 = operator-approved. The ERP "Feed picks" page lists the top 5 feed posts
 * per community space, an admin edits the text and presses Send; nothing is sent automatically (no cron).
 *
 * Score (posts of the 'feed' board written in the last `hours`, default 24):
 *   raw   = comments × 3 + poll voters × 2 + likes × 1 + views × 0.1 + bonus (poll +3, resolved question +4)
 *   score = raw × decay, decay = 0.5 ^ (age in hours / 12)  — a 12-hour half-life
 * Left out: hidden / reported / held (pending) / deleted posts, deleted authors, authors whose account is < 7 days old,
 * posts with a phone number, e-mail, URL or Kakao id, and posts already sent as a popular post.
 *
 * Audience: members of the post's space with an app device, minus the author, members who turned 인기 글 알림 off
 * (push_preferences.popular_post), who already viewed the post (analytics post_viewed), who blocked the author, who got
 * a popular-post push in the last 3 days (push_send_recipients) and who already have 2+ notifications today (NY day,
 * counted from the in-app inbox app_notifications — it also holds inbox-only rows, so the cap is slightly strict).
 *
 * TEST GATE: until the feed launches, POPULAR_PUSH_LIVE is off and a send goes ONLY to the Super Admin's account
 * (simon@misaeng.com); the real audience is still computed, shown and stored. Set POPULAR_PUSH_LIVE=1 to go live.
 */

export const POPULAR_PUSH_KIND = 'popular_post'
export const isPopularPushLive = () => /^(1|true|yes|on)$/i.test(process.env.POPULAR_PUSH_LIVE?.trim() || '')

const HOUR = 3_600_000
const DAY = 24 * HOUR
const HALF_LIFE_HOURS = 12
const MIN_AUTHOR_AGE_MS = 7 * DAY
const COOLDOWN_MS = 3 * DAY
const DAILY_CAP = 2
const WARN_WITHIN_MS = 2 * DAY
const PER_SPACE = 5

export const RECOMMENDED = { window: '7–8 PM ET', perWeek: '2–3×/week' }

const SPACE_META: Record<CommunitySpace, { label: string; locale: 'ko' | 'vi' | 'en' }> = {
  ko: { label: 'Korean', locale: 'ko' },
  vi: { label: 'Vietnamese', locale: 'vi' },
  // No Chinese / Japanese / Thai push text yet: suggestions in English (owner 12-11)
  cn: { label: 'China', locale: 'en' },
  tw: { label: 'Taiwan', locale: 'en' },
  ja: { label: 'Japanese', locale: 'en' },
  th: { label: 'Thai', locale: 'en' },
  global: { label: 'Global', locale: 'en' },
}

export class PopularPushError extends Error {
  constructor(
    message: string,
    readonly status = 400,
    readonly code?: string,
  ) {
    super(message)
  }
}

// MARK: PostgREST

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  return url && key ? { url, key } : null
}

export class MissingTable extends Error {}

export async function rest<T>(path: string, init: RequestInit & { prefer?: string } = {}): Promise<T> {
  const c = config()
  if (!c) throw new PopularPushError('Supabase is not configured.', 503)
  const res = await fetch(`${c.url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: c.key,
      Authorization: `Bearer ${c.key}`,
      'Content-Type': 'application/json',
      ...(init.prefer ? { Prefer: init.prefer } : {}),
    },
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  })
  const text = await res.text()
  const data = text ? (JSON.parse(text) as unknown) : null
  if (!res.ok) {
    const code = (data as { code?: string } | null)?.code
    if (code === 'PGRST205' || code === '42P01' || code === 'PGRST204' || code === '42703') throw new MissingTable(code)
    throw new Error(`Popular push request failed (${res.status}${code ? ` ${code}` : ''}).`)
  }
  return data as T
}

/** Pages through a select (1000 rows at a time, up to `max`). */
export async function restAll<T>(path: string, max = 50_000): Promise<T[]> {
  const out: T[] = []
  const page = 1000
  for (let offset = 0; offset < max; offset += page) {
    const rows = await rest<T[]>(`${path}&limit=${page}&offset=${offset}`)
    out.push(...(rows ?? []))
    if (!rows || rows.length < page) break
  }
  return out
}

const inList = (values: string[]) => `(${values.map((v) => `"${v.replace(/"/g, '')}"`).join(',')})`

// MARK: candidates

/** Phone numbers, e-mails, links and Kakao ids: such posts are never pushed (spam / scam bait). */
const CONTACT_PATTERNS = [
  /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i,
  /https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|co|kr|vn|me|ly|gl|app|link)\b/i,
  /(\+?\d[\d\s().-]{7,}\d)/,
  /(카톡|카카오|kakao|ka?ka?o ?talk|open\.kakao|오픈채팅|zalo|telegram|텔레그램|whatsapp|line ?id)/i,
]

export function containsContactInfo(text: string): boolean {
  return CONTACT_PATTERNS.some((re) => re.test(text))
}

const plain = (html: string) =>
  String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

function postText(post: CommunityPost) {
  return [post.title, post.description, plain(post.contentHtml), ...(post.poll?.options?.map((o) => o.text) ?? [])]
    .filter(Boolean)
    .join(' \n ')
}

const profileOf = (uid: string) =>
  listProfileCache.get(uid, () => getSupabaseProfile(uid)).catch(() => null as SupabaseProfileRecord | null)

const toMs = (value: unknown) => {
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) return 0
  return n < 1e12 ? n * 1000 : n
}

export type ScoreBreakdown = { comments: number; pollVoters: number; likes: number; views: number; bonus: number; decay: number; raw: number }

export function scorePost(
  input: { comments: number; pollVoters: number; likes: number; views: number; hasPoll: boolean; resolved: boolean; createdAt: number },
  now = Date.now(),
): { score: number; breakdown: ScoreBreakdown } {
  const comments = input.comments * 3
  const pollVoters = input.pollVoters * 2
  const likes = input.likes
  const views = Math.round(input.views * 0.1 * 10) / 10
  const bonus = (input.hasPoll ? 3 : 0) + (input.resolved ? 4 : 0)
  const raw = comments + pollVoters + likes + views + bonus
  const ageHours = Math.max(0, (now - input.createdAt) / HOUR)
  const decay = Math.round(Math.pow(0.5, ageHours / HALF_LIFE_HOURS) * 100) / 100
  return { score: Math.round(raw * decay * 10) / 10, breakdown: { comments, pollVoters, likes, views, bonus, decay, raw: Math.round(raw * 10) / 10 } }
}

export type Candidate = {
  postId: string
  title: string
  preview: string
  authorNickname: string | null
  topic: string | null
  createdAt: string
  isQuestion: boolean
  resolved: boolean
  hasPoll: boolean
  counts: { comments: number; pollVoters: number; likes: number; views: number }
  score: number
  breakdown: ScoreBreakdown
  suggested: { title: string; body: string }
}

function suggestText(
  locale: 'ko' | 'vi' | 'en',
  c: { preview: string; hasPoll: boolean; pollVoters: number; resolved: boolean; isQuestion: boolean; comments: number },
): { title: string; body: string } {
  const body = previewText(c.preview, 80)
  if (c.hasPoll && c.pollVoters > 0) {
    const t = { ko: `📊 ${c.pollVoters}명이 투표했어요`, vi: `📊 ${c.pollVoters} người đã bình chọn`, en: `📊 ${c.pollVoters} people voted` }
    return { title: t[locale], body }
  }
  if (c.isQuestion && c.resolved) {
    const t = { ko: '✅ 답이 채택된 질문이에요', vi: '✅ Câu hỏi đã có câu trả lời', en: '✅ This question got its answer' }
    return { title: t[locale], body }
  }
  if (c.comments >= 3) {
    const t = { ko: `💬 댓글 ${c.comments}개가 달린 글`, vi: `💬 ${c.comments} bình luận đang bàn tán`, en: `💬 ${c.comments} people are talking about this` }
    return { title: t[locale], body }
  }
  const t = { ko: '🔥 오늘의 인기 글', vi: '🔥 Bài viết nổi bật hôm nay', en: "🔥 Today's popular post" }
  return { title: t[locale], body }
}

async function sentPostIds(): Promise<Set<string>> {
  try {
    const rows = await restAll<{ post_id: string | null }>(`push_sends?kind=eq.${POPULAR_PUSH_KIND}&select=post_id&order=created_at.desc`, 5000)
    return new Set(rows.map((r) => r.post_id || '').filter(Boolean))
  } catch {
    return new Set()
  }
}

type SendRow = {
  id: string
  kind: string
  post_id: string | null
  space: string | null
  title: string
  body: string
  audience_count: number
  recipient_count: number
  test_mode: boolean
  sent_by: string | null
  created_at: string
}

/** Latest sends (live ones only once the push is live: test sends must not block real ones). Missing table → []. */
async function recentSends(limit: number): Promise<SendRow[]> {
  const liveOnly = isPopularPushLive() ? '&test_mode=eq.false' : ''
  try {
    return (await rest<SendRow[]>(`push_sends?kind=eq.${POPULAR_PUSH_KIND}${liveOnly}&select=*&order=created_at.desc&limit=${limit}`)) ?? []
  } catch {
    return []
  }
}

/** Eligibility checks shared by the list and the send. Returns a reason when the post must not be pushed. */
export async function ineligibleReason(post: CommunityPost, now = Date.now(), minAuthorAgeMs = MIN_AUTHOR_AGE_MS): Promise<string | null> {
  if (post.categoryId !== 'feed') return 'Not a feed post.'
  if (post.status !== 'open' || isModerationHidden(post) || isHeldPost(post)) return 'The post is hidden, deleted or pending.'
  if ((post.moderation?.reportCount ?? 0) > 0) return 'The post has been reported.'
  if (post.authorDeleted || !post.authorUid) return 'The author account is gone.'
  if (containsContactInfo(postText(post))) return 'The post contains a phone number, e-mail, link or messenger id.'
  const joined = await accountCreatedAt(post.authorUid)
  if (minAuthorAgeMs > 0 && (!joined || now - joined < minAuthorAgeMs)) return 'The author account is younger than 7 days.'
  return null
}

const joinedCache = new Map<string, { at: number; value: number }>()

/** When the author's account was created (ms): the Supabase Auth user, else the profile JSON's createdAt. 0 = unknown. */
async function accountCreatedAt(uid: string): Promise<number> {
  const hit = joinedCache.get(uid)
  if (hit && Date.now() - hit.at < HOUR) return hit.value
  const user = await adminGetUser(uid).catch(() => null)
  let value = Date.parse(user?.createdAt || '') || 0
  if (!value) {
    const profile = (await profileOf(uid)) as (SupabaseProfileRecord & { createdAt?: unknown }) | null
    value = toMs(profile?.createdAt)
  }
  joinedCache.set(uid, { at: Date.now(), value })
  return value
}

export async function listCandidates(input: { hours?: number; minAuthorDays?: number } = {}) {
  const now = Date.now()
  // Local testing only (staging test accounts are new): `minAuthorDays` is ignored in production builds
  const minAuthorAgeMs =
    process.env.NODE_ENV !== 'production' && Number.isFinite(input.minAuthorDays)
      ? Math.max(0, Number(input.minAuthorDays)) * DAY
      : MIN_AUTHOR_AGE_MS
  const hours = Math.min(168, Math.max(1, Math.round(input.hours ?? 24)))
  const since = now - hours * HOUR
  const [posts, alreadySent, sends] = await Promise.all([listStoredCommunityPostsRaw('feed'), sentPostIds(), recentSends(50)])
  const recent = posts.filter((p) => (p.createdAt || 0) >= since && !alreadySent.has(p.id))

  const eligible: CommunityPost[] = []
  /** Why posts of the window were left out (reason → count), shown under the lists */
  const leftOut: Record<string, number> = {}
  const sentInWindow = posts.filter((p) => (p.createdAt || 0) >= since && alreadySent.has(p.id)).length
  if (sentInWindow) leftOut['Already sent as a popular post.'] = sentInWindow
  for (let i = 0; i < recent.length; i += 20) {
    const chunk = recent.slice(i, i + 20)
    const reasons = await Promise.all(chunk.map((p) => ineligibleReason(p, now, minAuthorAgeMs)))
    chunk.forEach((p, index) => {
      const reason = reasons[index]
      if (!reason) eligible.push(p)
      else leftOut[reason] = (leftOut[reason] ?? 0) + 1
    })
  }

  const [withCounts, tallies] = await Promise.all([
    Promise.all(eligible.map((p) => enrichStoredCommunityPostCounts(p).catch(() => p))),
    tallyPolls(eligible.filter((p) => p.poll).map((p) => p.id)),
  ])

  const bySpace = new Map<CommunitySpace, Array<Candidate & { _score: number }>>()
  for (const post of withCounts) {
    const space = postCommunitySpace(post)
    const hasPoll = Boolean(post.poll)
    const resolved = Boolean(post.isQuestion && post.adoptedCommentId)
    const counts = {
      comments: post.commentCount || 0,
      pollVoters: tallies.get(post.id)?.voters ?? 0,
      likes: post.recommendCount || 0,
      views: post.viewCount || 0,
    }
    const { score, breakdown } = scorePost({ ...counts, hasPoll, resolved, createdAt: post.createdAt }, now)
    const preview = previewText(post.description || plain(post.contentHtml) || post.title || '', 160)
    const author = await profileOf(post.authorUid)
    const candidate = {
      postId: post.id,
      title: previewText(post.title || '', 80),
      preview,
      authorNickname: author?.nickname?.trim() || post.authorNickname || null,
      topic: post.location?.trim() || null,
      createdAt: new Date(post.createdAt).toISOString(),
      isQuestion: Boolean(post.isQuestion),
      resolved,
      hasPoll,
      counts,
      score,
      breakdown,
      suggested: suggestText(SPACE_META[space].locale, {
        preview: post.title ? `${post.title} ${preview}` : preview,
        hasPoll,
        pollVoters: counts.pollVoters,
        resolved,
        isQuestion: Boolean(post.isQuestion),
        comments: counts.comments,
      }),
      _score: score,
    }
    bySpace.set(space, [...(bySpace.get(space) ?? []), candidate])
  }

  const lastSent = sends[0]?.created_at ?? null
  const lastMs = lastSent ? Date.parse(lastSent) : NaN
  const daysSince = Number.isFinite(lastMs) ? Math.floor((now - lastMs) / DAY) : null
  const warning =
    Number.isFinite(lastMs) && now - lastMs < WARN_WITHIN_MS
      ? `A popular-post push went out ${formatAgo(now - lastMs)} ago. Wait at least 2 days between sends.`
      : null

  return {
    live: isPopularPushLive(),
    testRecipientEmail: SUPER_ADMIN_EMAIL,
    hours,
    recommended: RECOMMENDED,
    lastSentAt: lastSent,
    daysSinceLastSent: daysSince,
    warning,
    postsInWindow: recent.length + sentInWindow,
    leftOut,
    spaces: COMMUNITY_SPACES.map((space) => ({
      space,
      label: SPACE_META[space].label,
      locale: SPACE_META[space].locale,
      lastSentAt: sends.find((s) => s.space === space)?.created_at ?? null,
      candidates: (bySpace.get(space) ?? [])
        .sort((a, b) => b._score - a._score)
        .slice(0, PER_SPACE)
        .map(({ _score, ...rest }) => {
          void _score
          return rest
        }),
    })),
  }
}

function formatAgo(ms: number) {
  const hours = Math.floor(ms / HOUR)
  if (hours < 1) return 'less than an hour'
  if (hours < 48) return `${hours} hour${hours === 1 ? '' : 's'}`
  return `${Math.floor(hours / 24)} days`
}

// MARK: audience

/** Start of today in New York, as an ISO string. */
function startOfNyDay(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now)
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value || 0)
  const elapsed = ((get('hour') * 60 + get('minute')) * 60 + get('second')) * 1000
  return new Date(Math.floor((now.getTime() - elapsed) / 1000) * 1000).toISOString()
}

async function chunked<T>(ids: string[], size: number, fn: (chunk: string[]) => Promise<T[]>): Promise<T[]> {
  const out: T[] = []
  for (let i = 0; i < ids.length; i += size) out.push(...(await fn(ids.slice(i, i + size))))
  return out
}

export type AudienceResult = {
  postId: string
  space: CommunitySpace
  members: number
  audience: number
  excluded: { author: number; prefOff: number; viewed: number; blocked: number; recentPopular: number; dailyCap: number }
  /** dailyCap counts inbox rows (app_notifications), which include inbox-only notifications */
  notes: string[]
  live: boolean
  recipients: number
  userIds: string[]
}

/** Which push this audience is for: its kind (cooldown + history), the member switch, and the cooldown (0 = none). */
export type AudienceKind = { kind: string; pref: 'popular_post' | 'feed_question'; cooldownMs: number }
const POPULAR_AUDIENCE: AudienceKind = { kind: POPULAR_PUSH_KIND, pref: 'popular_post', cooldownMs: COOLDOWN_MS }

export async function computeAudience(post: CommunityPost, audienceKind: AudienceKind = POPULAR_AUDIENCE): Promise<AudienceResult> {
  const space = postCommunitySpace(post)
  const author = post.authorUid?.trim() || ''
  const notes: string[] = []
  const excluded = { author: 0, prefOff: 0, viewed: 0, blocked: 0, recentPopular: 0, dailyCap: 0 }

  // Post viewers and the 3-day cooldown don't depend on the members: read them while the profiles load
  const viewedRows = restAll<{ user_id: string | null }>(
    `analytics_events?event=eq.post_viewed&props->>post_id=eq.${encodeURIComponent(post.id)}&ts=gte.${encodeURIComponent(new Date(Math.max(0, (post.createdAt || 0) - HOUR)).toISOString())}&user_id=not.is.null&select=user_id&order=ts.asc`,
    20_000,
  )
  const recentRows =
    audienceKind.cooldownMs > 0
      ? restAll<{ user_id: string }>(
          `push_send_recipients?kind=eq.${audienceKind.kind}&created_at=gte.${encodeURIComponent(new Date(Date.now() - audienceKind.cooldownMs).toISOString())}&select=user_id&order=created_at.asc`,
        )
      : Promise.resolve([] as { user_id: string }[])
  viewedRows.catch(() => null)
  recentRows.catch(() => null)

  // Members of the space with an app device; profiles also give who blocked the author (5-minute profile cache)
  const deviceUsers = await listPushUserIds()
  const members: string[] = []
  const blockedAuthor = new Set<string>()
  for (let i = 0; i < deviceUsers.length; i += 50) {
    const chunk = deviceUsers.slice(i, i + 50)
    const profiles = await Promise.all(chunk.map(profileOf))
    chunk.forEach((uid, index) => {
      const profile = profiles[index]
      if (viewerCommunitySpace(profile) !== space) return
      members.push(uid)
      if (author && readBlockedUsers(profile).some((b) => b.uid === author)) blockedAuthor.add(uid)
    })
  }

  let pool = members
  const drop = (key: keyof typeof excluded, out: Set<string>) => {
    const before = pool.length
    pool = pool.filter((uid) => !out.has(uid))
    excluded[key] = before - pool.length
  }

  drop('author', new Set([author]))

  const off = new Set(
    (await chunked(pool, 100, async (ids) => [...(await usersWithTypeOff(ids, audienceKind.pref))])) as string[],
  )
  drop('prefOff', off)

  const viewed = new Set<string>()
  try {
    const rows = await viewedRows
    for (const r of rows) if (r.user_id) viewed.add(r.user_id)
  } catch {
    notes.push('Post views could not be read (analytics tables missing); viewers were not excluded.')
  }
  drop('viewed', viewed)

  drop('blocked', blockedAuthor)

  const recent = new Set<string>()
  try {
    const rows = await recentRows
    for (const r of rows) recent.add(r.user_id)
  } catch {
    notes.push('push_popular.sql has not run: the 3-day cooldown is not applied.')
  }
  drop('recentPopular', recent)

  const capped = new Set<string>()
  try {
    const since = startOfNyDay()
    const perUser = new Map<string, number>()
    const rows = await chunked(pool, 100, (ids) =>
      restAll<{ user_id: string }>(
        `app_notifications?user_id=in.${encodeURIComponent(inList(ids))}&created_at=gte.${encodeURIComponent(since)}&select=user_id&order=created_at.asc`,
        20_000,
      ),
    )
    for (const r of rows) perUser.set(r.user_id, (perUser.get(r.user_id) ?? 0) + 1)
    for (const [uid, count] of perUser) if (count >= DAILY_CAP) capped.add(uid)
  } catch {
    notes.push('The in-app inbox could not be read: the 2-per-day cap is not applied.')
  }
  drop('dailyCap', capped)

  const live = isPopularPushLive()
  return { postId: post.id, space, members: members.length, audience: pool.length, excluded, notes, live, recipients: live ? pool.length : 1, userIds: pool }
}

async function loadPost(postId: string): Promise<CommunityPost> {
  const id = String(postId || '').trim()
  if (!id || id.length > 200) throw new PopularPushError('postId is required.')
  const post = await getStoredCommunityPost(id)
  if (!post) throw new PopularPushError('Post not found.', 404)
  return post
}

export async function audienceFor(postId: string) {
  const post = await loadPost(postId)
  const result = await computeAudience(post)
  const { userIds, ...rest } = result
  void userIds
  return { ...rest, ineligible: await ineligibleReason(post) }
}

// MARK: send

export async function sendPopularPost(input: { postId: string; title: string; body: string; sentBy: string }) {
  const title = String(input.title || '').replace(/\s+/g, ' ').trim()
  const body = String(input.body || '').replace(/\s+/g, ' ').trim()
  if (!title || title.length > 80) throw new PopularPushError('A title (up to 80 characters) is required.')
  if (body.length > 200) throw new PopularPushError('The body can be up to 200 characters.')
  const post = await loadPost(input.postId)
  const reason = await ineligibleReason(post)
  if (reason) throw new PopularPushError(reason, 409, 'INELIGIBLE')

  const audience = await computeAudience(post)
  const live = audience.live
  let recipients = audience.userIds
  if (!live) {
    const admin = await adminFindUserByEmail(SUPER_ADMIN_EMAIL).catch(() => null)
    if (!admin?.id) throw new PopularPushError('The Super Admin account was not found.', 500)
    recipients = [admin.id]
  }

  let sendId: string
  try {
    const rows = await rest<SendRow[]>('push_sends?select=id', {
      method: 'POST',
      prefer: 'return=representation',
      body: JSON.stringify({
        kind: POPULAR_PUSH_KIND,
        post_id: post.id,
        space: audience.space,
        title,
        body,
        audience_count: audience.audience,
        recipient_count: recipients.length,
        test_mode: !live,
        sent_by: input.sentBy.slice(0, 200) || null,
      }),
    })
    sendId = rows?.[0]?.id || ''
  } catch (error) {
    if (error instanceof MissingTable) throw new PopularPushError('Run supabase/push_popular.sql first.', 503, 'SETUP_REQUIRED')
    throw error
  }
  if (!sendId) throw new PopularPushError('The send could not be recorded.', 500)

  for (let i = 0; i < recipients.length; i += 500) {
    await rest('push_send_recipients?on_conflict=send_id,user_id', {
      method: 'POST',
      prefer: 'resolution=ignore-duplicates,return=minimal',
      body: JSON.stringify(recipients.slice(i, i + 500).map((user_id) => ({ send_id: sendId, user_id, kind: POPULAR_PUSH_KIND }))),
    }).catch((error) => console.error('Popular push recipients insert error:', error))
  }

  notifyUsersInChunks({
    type: 'popular_post',
    userIds: recipients,
    build: () => ({
      title,
      body,
      data: { type: POPULAR_PUSH_KIND, postId: post.id, boardId: 'feed', board: 'feed', space: audience.space, sendId },
      threadId: 'popular-post',
    }),
  })

  return { ok: true, sendId, audienceCount: audience.audience, recipientCount: recipients.length, testMode: !live }
}

// MARK: history

export async function sendHistory(limit = 30) {
  let rows: SendRow[]
  try {
    rows =
      (await rest<SendRow[]>(
        `push_sends?kind=eq.${POPULAR_PUSH_KIND}&select=*&order=created_at.desc&limit=${Math.min(100, Math.max(1, limit))}`,
      )) ?? []
  } catch (error) {
    if (error instanceof MissingTable) return { sends: [], setupRequired: true }
    throw error
  }
  const sends = await Promise.all(
    rows.map(async (row) => {
      const post = row.post_id ? await getStoredCommunityPost(row.post_id).catch(() => null) : null
      let opens: number | null = null
      if (row.post_id) {
        try {
          const events = await restAll<{ user_id: string | null; anonymous_id: string }>(
            `analytics_events?event=eq.push_opened&props->>push_type=eq.${POPULAR_PUSH_KIND}&props->>target_id=eq.${encodeURIComponent(row.post_id)}&ts=gte.${encodeURIComponent(row.created_at)}&select=user_id,anonymous_id&order=ts.asc`,
            10_000,
          )
          opens = new Set(events.map((e) => e.user_id || `anon:${e.anonymous_id}`)).size
        } catch {
          opens = null
        }
      }
      return {
        id: row.id,
        kind: row.kind,
        postId: row.post_id,
        postTitle: post ? previewText(post.title || post.description || plain(post.contentHtml), 80) : null,
        space: row.space,
        title: row.title,
        body: row.body,
        audienceCount: row.audience_count,
        recipientCount: row.recipient_count,
        testMode: row.test_mode,
        sentBy: row.sent_by,
        createdAt: row.created_at,
        opens,
        /** percent (0–100, one decimal) */
        openRate: opens !== null && row.recipient_count > 0 ? Math.round((opens / row.recipient_count) * 1000) / 10 : null,
      }
    }),
  )
  return { sends }
}
