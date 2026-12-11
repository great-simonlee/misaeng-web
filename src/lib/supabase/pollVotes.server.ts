/*
 * Feed poll votes (supabase/community_polls.sql) through PostgREST with the service role key, plus the helper that
 * turns the stored `poll` of posts into what one viewer sees (src/lib/community/poll.ts).
 * A missing table / function (SQL not run yet) reads as "no votes"; writes throw PollVotesMissing (→ 503).
 */
import type { CommunityPost } from '@/types/nyc'
import { TtlCache } from '@lib/supabase/listCache.server'
import {
  normalizeStoredPoll,
  toPollView,
  type PollTally,
  type PollView,
  type StoredPoll,
} from '@lib/community/poll'

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  return url && key ? { url, key } : null
}

export class PollVotesMissing extends Error {}
let warnedMissing = false

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T | null> {
  const c = config()
  if (!c) throw new PollVotesMissing('Supabase is not configured.')
  const res = await fetch(`${c.url}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      apikey: c.key,
      Authorization: `Bearer ${c.key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  })
  const text = await res.text()
  const data = text ? (JSON.parse(text) as unknown) : null
  if (!res.ok) {
    const code = (data as { code?: string } | null)?.code
    if (code === 'PGRST202' || code === 'PGRST205' || code === '42P01' || code === '42883' || code === '42501') {
      if (!warnedMissing) {
        warnedMissing = true
        console.warn('Feed polls: run supabase/community_polls.sql to enable voting.')
      }
      throw new PollVotesMissing('Poll votes table missing.')
    }
    throw new Error(`Poll votes request failed (${res.status}).`)
  }
  return data as T
}

type TallyRow = { post_id: string; option_id: string; votes: number; voters: number; mine: boolean }

/**
 * Tally results per (viewer, post ids) for a few seconds: every feed page / detail with a poll otherwise waits on a
 * Postgres round trip (~130 ms). A vote on this server clears it at once (setPollVotes); votes elsewhere show within
 * TALLY_TTL_MS. Failed calls are not cached.
 */
const TALLY_TTL_MS = 10_000
const tallyCache = new TtlCache<Map<string, PollTally>>(TALLY_TTL_MS, 2000)

/** Vote counts of these posts' polls (+ the viewer's choices). Missing table → empty map (0 votes). */
export async function tallyPolls(postIds: string[], viewerUid?: string | null): Promise<Map<string, PollTally>> {
  const ids = [...new Set(postIds.filter(Boolean))].sort()
  if (ids.length === 0) return new Map()
  return tallyCache.get(`${viewerUid || ''}|${ids.join(',')}`, () => loadTally(ids, viewerUid))
}

async function loadTally(ids: string[], viewerUid?: string | null): Promise<Map<string, PollTally>> {
  const out = new Map<string, PollTally>()
  try {
    const rows = (await rpc<TallyRow[]>('community_poll_tally', { p_post_ids: ids, p_user_id: viewerUid || null })) ?? []
    for (const row of rows) {
      const tally = out.get(row.post_id) ?? { counts: new Map(), voters: 0, mine: new Set<string>() }
      tally.counts.set(row.option_id, Number(row.votes) || 0)
      tally.voters = Math.max(tally.voters, Number(row.voters) || 0)
      if (row.mine) tally.mine.add(row.option_id)
      out.set(row.post_id, tally)
    }
  } catch (error) {
    if (!(error instanceof PollVotesMissing)) console.error('Poll tally error:', error)
  }
  return out
}

/** Replaces the member's choice on a poll (an empty list retracts it). */
export async function setPollVotes(postId: string, uid: string, optionIds: string[]): Promise<void> {
  await rpc('community_poll_vote', { p_post_id: postId, p_user_id: uid, p_option_ids: optionIds })
  // counts changed for everyone (keys hold several posts, so clear all — votes are rare next to reads)
  tallyCache.clear()
}

/**
 * Vote changes per member per minute (owner spec: > 20 → refused). In memory per server instance — enough to stop a
 * tap loop; there is no shared rate-limit store.
 */
const VOTE_CHANGES_PER_MINUTE = 20
const recentVotes = new Map<string, number[]>()

export function allowPollVoteChange(uid: string, now = Date.now()): boolean {
  const since = now - 60_000
  const times = (recentVotes.get(uid) ?? []).filter((time) => time > since)
  if (times.length >= VOTE_CHANGES_PER_MINUTE) {
    recentVotes.set(uid, times)
    return false
  }
  times.push(now)
  recentVotes.set(uid, times)
  if (recentVotes.size > 5000) {
    for (const [key, list] of recentVotes) if (!list.some((time) => time > since)) recentVotes.delete(key)
  }
  return true
}

export type WithPollView<T> = Omit<T, 'poll'> & { poll?: PollView }

/**
 * The viewer's view of each post's poll, keyed by post id. Call with the stored posts (before the anonymous clean-up
 * blanks `authorUid`), so the author check works.
 */
export async function pollViewsFor(
  posts: Array<Pick<CommunityPost, 'id' | 'authorUid'> & { poll?: unknown }>,
  viewerUid?: string | null,
): Promise<Map<string, PollView>> {
  const withPoll = posts
    .map((post) => ({ post, poll: normalizeStoredPoll(post.poll) }))
    .filter((item): item is { post: (typeof posts)[number]; poll: StoredPoll } => item.poll != null)
  const views = new Map<string, PollView>()
  if (withPoll.length === 0) return views
  const tallies = await tallyPolls(
    withPoll.map(({ post }) => post.id),
    viewerUid,
  )
  const now = Date.now()
  for (const { post, poll } of withPoll) {
    const isAuthor = Boolean(viewerUid && post.authorUid && post.authorUid === viewerUid)
    views.set(post.id, toPollView(poll, tallies.get(post.id), { isAuthor, now }))
  }
  return views
}

/**
 * Puts the viewer's poll view on a shaped post (or drops a stored poll that has no view — never sent raw).
 * Option texts come from the shaped post's own poll: after localizePosts it holds the translated texts
 * (`poll.options.<id>.text` translation segments, src/lib/translations/content.ts), so every list / detail path shows
 * the viewer's language even when the view was tallied from the stored (untranslated) post.
 */
export function withPollView<T extends { id: string; poll?: unknown }>(
  post: T,
  views: Map<string, PollView>,
): WithPollView<T> {
  const { poll: stored, ...rest } = post
  const view = views.get(post.id)
  if (!view) return rest
  const texts = new Map((normalizeStoredPoll(stored)?.options ?? []).map((option) => [option.id, option.text]))
  return {
    ...rest,
    poll: texts.size
      ? { ...view, options: view.options.map((option) => ({ ...option, text: texts.get(option.id) ?? option.text })) }
      : view,
  }
}
