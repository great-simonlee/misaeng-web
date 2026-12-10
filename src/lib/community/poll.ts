/*
 * Feed polls (owner 2026-12-10). A 질문·자유 feed post can carry one poll: 2–4 options (≤ 40 chars each, unique,
 * case-insensitive), single or multiple choice, open 1 / 3 / 7 days. The post text is the question.
 *
 * Stored on the post JSON as `poll: { options: [{ id, text }], multi, endsAt, createdAt }` (epoch ms) and fixed once
 * created (PATCH never touches it). Votes live in Postgres (supabase/community_polls.sql, pollVotes.server.ts).
 *
 * Read shape (PollView): counts are hidden (null) until the viewer has voted, the poll has closed, or the viewer is the
 * author — so early results don't steer later voters. `voters` (distinct members who voted) is always shown. Who voted
 * for what is never sent.
 */

export const POLL_OPTIONS_MIN = 2
export const POLL_OPTIONS_MAX = 4
export const POLL_OPTION_TEXT_MAX = 40
export const POLL_DURATION_DAYS = [1, 3, 7] as const
export const POLL_DEFAULT_DURATION_DAYS = 3

export const POLL_INVALID_CODE = 'POLL_INVALID'
export const POLL_CLOSED_CODE = 'POLL_CLOSED'
export const POLL_RATE_LIMIT_CODE = 'POLL_RATE_LIMITED'

const DAY_MS = 24 * 60 * 60 * 1000

export type PollOption = { id: string; text: string }

export type StoredPoll = {
  options: PollOption[]
  multi: boolean
  /** epoch ms */
  endsAt: number
  /** epoch ms */
  createdAt: number
}

export type PollView = {
  options: Array<PollOption & { votes: number | null }>
  totalVotes: number | null
  voters: number
  multi: boolean
  endsAt: number
  closed: boolean
  myVotes: string[]
}

export type PollTally = { counts: Map<string, number>; voters: number; mine: Set<string> }

/** The stored poll read back from the post JSON (anything malformed → no poll). */
export function normalizeStoredPoll(raw: unknown): StoredPoll | null {
  if (!raw || typeof raw !== 'object') return null
  const data = raw as Record<string, unknown>
  if (!Array.isArray(data.options)) return null
  const options: PollOption[] = []
  for (const item of data.options) {
    if (!item || typeof item !== 'object') continue
    const id = String((item as Record<string, unknown>).id ?? '').trim()
    const text = String((item as Record<string, unknown>).text ?? '').trim()
    if (id && text && !options.some((option) => option.id === id)) options.push({ id, text })
  }
  const endsAt = Number(data.endsAt)
  if (options.length < POLL_OPTIONS_MIN || !Number.isFinite(endsAt) || endsAt <= 0) return null
  return {
    options: options.slice(0, POLL_OPTIONS_MAX),
    multi: data.multi === true,
    endsAt,
    createdAt: Number(data.createdAt) > 0 ? Number(data.createdAt) : endsAt,
  }
}

export type PollInputResult = { ok: true; poll: StoredPoll | null } | { ok: false; reason: string }

/**
 * A new post's `poll` from the client: `{ options: string[] | {text}[], multi?: boolean, durationDays?: 1|3|7 }`.
 * Missing / null → no poll. Options are trimmed (inner whitespace collapsed); 2–4, unique ignoring case, ≤ 40 chars.
 */
export function parsePollInput(raw: unknown, now = Date.now()): PollInputResult {
  if (raw == null) return { ok: true, poll: null }
  if (typeof raw !== 'object') return { ok: false, reason: 'Invalid poll.' }
  const data = raw as Record<string, unknown>
  if (!Array.isArray(data.options)) return { ok: false, reason: 'Poll options are required.' }
  const texts = data.options.map((item) =>
    String(typeof item === 'object' && item ? ((item as Record<string, unknown>).text ?? '') : (item ?? ''))
      .replace(/\s+/g, ' ')
      .trim(),
  )
  if (texts.some((text) => !text)) return { ok: false, reason: 'Poll options cannot be empty.' }
  if (texts.length < POLL_OPTIONS_MIN || texts.length > POLL_OPTIONS_MAX) {
    return { ok: false, reason: `A poll needs ${POLL_OPTIONS_MIN}–${POLL_OPTIONS_MAX} options.` }
  }
  if (texts.some((text) => [...text].length > POLL_OPTION_TEXT_MAX)) {
    return { ok: false, reason: `Poll options can be up to ${POLL_OPTION_TEXT_MAX} characters.` }
  }
  const lower = texts.map((text) => text.toLocaleLowerCase())
  if (new Set(lower).size !== lower.length) return { ok: false, reason: 'Poll options must be different.' }
  const days = data.durationDays == null ? POLL_DEFAULT_DURATION_DAYS : Number(data.durationDays)
  if (!(POLL_DURATION_DAYS as readonly number[]).includes(days)) {
    return { ok: false, reason: 'A poll can run for 1, 3 or 7 days.' }
  }
  return {
    ok: true,
    poll: {
      options: texts.map((text, index) => ({ id: `o${index + 1}`, text })),
      multi: data.multi === true,
      endsAt: now + days * DAY_MS,
      createdAt: now,
    },
  }
}

export function isPollClosed(poll: Pick<StoredPoll, 'endsAt'>, now = Date.now()): boolean {
  return now >= poll.endsAt
}

/**
 * The option ids a vote may set: unique, all on the poll, exactly one on a single-choice poll, at least one on a
 * multiple-choice poll. null = invalid.
 */
export function validPollChoice(poll: StoredPoll, raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null
  const ids = raw.map((item) => String(item ?? '').trim())
  if (ids.length === 0 || new Set(ids).size !== ids.length) return null
  if (!ids.every((id) => poll.options.some((option) => option.id === id))) return null
  if (!poll.multi && ids.length !== 1) return null
  return ids
}

/** What a viewer sees of a poll (see the file header for when counts are shown). */
export function toPollView(
  poll: StoredPoll,
  tally: PollTally | undefined,
  { isAuthor, now = Date.now() }: { isAuthor: boolean; now?: number },
): PollView {
  const closed = isPollClosed(poll, now)
  const myVotes = poll.options.filter((option) => tally?.mine.has(option.id)).map((option) => option.id)
  const reveal = closed || isAuthor || myVotes.length > 0
  const counts = poll.options.map((option) => tally?.counts.get(option.id) ?? 0)
  return {
    options: poll.options.map((option, index) => ({ ...option, votes: reveal ? counts[index] : null })),
    totalVotes: reveal ? counts.reduce((sum, n) => sum + n, 0) : null,
    voters: tally?.voters ?? 0,
    multi: poll.multi,
    endsAt: poll.endsAt,
    closed,
    myVotes,
  }
}

/** Option texts of a client's poll input, for the content filter (anything else → []). */
export function pollOptionTexts(raw: unknown): string[] {
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as Record<string, unknown>).options)) return []
  return ((raw as Record<string, unknown>).options as unknown[]).map((item) =>
    String(typeof item === 'object' && item ? ((item as Record<string, unknown>).text ?? '') : (item ?? '')),
  )
}
