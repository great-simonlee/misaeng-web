/**
 * "이 룸메이트와 함께 살고 싶어요" (owner 2026-12-23): what staff see about the waiting roommate a member asked about.
 *
 * The app sends only the roommate's opaque id (`rm_…`). The server resolves it against the listing's private
 * waiting-roommates object and keeps the public profile on the chat (`listing_snapshot.waitingRoommate`), then writes
 * an info line into the conversation (sender `system`: staff only, the member APIs never return system lines), the
 * staff push and the team mail — so whoever answers the inquiry sees the roommate without looking anything up.
 * The ERP turns the id into the client (name + Client List link): GET /api/misaeng-listings/waiting-roommates.
 * Staff texts are English (the ERP is English only).
 *
 * Pure (no server imports) so `roommateInquiry.test.mjs` can run it under plain `node --test`.
 */

/** The public profile of the roommate the member picked (never: name, contact, notes — those are not in the source). */
export interface WaitingRoommateRef {
  id: string
  /** false: the id no longer matches a published roommate on this listing (the client moved on / unpublished) */
  found: boolean
  type: 'student' | 'professional' | null
  school: string | null
  field: string | null
  gender: 'female' | 'male' | null
  country: string | null
  mbti: string | null
  roomType: string | null
  /** English one-liner for staff: "🇰🇷 Korea · Female · Student · New York University · INFP · wants Master bedroom (private bath)" */
  summary: string
}

type RoommateSource = {
  id: string
  type: 'student' | 'professional' | null
  school: string | null
  field: string | null
  gender: 'female' | 'male' | null
  country: string | null
  mbti: string | null
  roomType: string | null
}

const ROOM_LABELS: Record<string, string> = {
  entire: 'Entire unit',
  'master-w-bath': 'Master bedroom (private bath)',
  'master-wo-bath': 'Master bedroom (shared bath)',
  'regular-bedroom': 'Regular bedroom',
  flexroom: 'Flex room',
  other: 'Other room',
}

const FIELD_LABELS: Record<string, string> = {
  tech: 'Tech',
  finance: 'Finance',
  consulting: 'Consulting',
  healthcare: 'Healthcare',
  design: 'Design',
  marketing: 'Marketing',
  engineering: 'Engineering',
  education: 'Education',
  other: 'Other field',
}

/** "KR" → 🇰🇷 */
export function flagEmoji(country: string | null | undefined): string {
  const code = String(country ?? '').toUpperCase()
  if (!/^[A-Z]{2}$/.test(code)) return ''
  return String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65))
}

function countryName(code: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code
  } catch {
    return code
  }
}

export function roomLabel(roomType: string | null | undefined): string {
  const key = String(roomType ?? '').trim()
  return key ? (ROOM_LABELS[key] ?? key) : ''
}

/** English one-liner for staff (push, mail, info line, ERP). */
export function roommateSummary(r: Omit<RoommateSource, 'id'>): string {
  const country = r.country ? `${flagEmoji(r.country)} ${countryName(r.country)}`.trim() : ''
  const gender = r.gender === 'female' ? 'Female' : r.gender === 'male' ? 'Male' : ''
  const kind =
    r.type === 'student'
      ? ['Student', r.school].filter(Boolean).join(' · ')
      : r.type === 'professional'
        ? ['Professional', r.field ? (FIELD_LABELS[r.field.toLowerCase()] ?? r.field) : ''].filter(Boolean).join(' · ')
        : ''
  const room = roomLabel(r.roomType)
  return [country, gender, kind, r.mbti ?? '', room ? `wants ${room}` : ''].filter(Boolean).join(' · ')
}

/** The picked id + the listing's private roommates → what the chat keeps. Unknown id → `found: false`, id only. */
export function resolveRoommateRef(id: string, roommates: RoommateSource[] | null | undefined): WaitingRoommateRef {
  const hit = (roommates ?? []).find((r) => r.id === id)
  if (!hit) {
    return { id, found: false, type: null, school: null, field: null, gender: null, country: null, mbti: null, roomType: null, summary: '' }
  }
  const ref = {
    id,
    found: true,
    type: hit.type,
    school: hit.school,
    field: hit.field,
    gender: hit.gender,
    country: hit.country,
    mbti: hit.mbti,
    roomType: hit.roomType,
  }
  return { ...ref, summary: roommateSummary(ref) }
}

/** The staff-only info line in the conversation. */
export function roommateInfoLine(ref: WaitingRoommateRef): string {
  return ref.found && ref.summary
    ? `🧑‍🤝‍🧑 Wants to live with a waiting roommate: ${ref.summary} (${ref.id})`
    : `🧑‍🤝‍🧑 Wants to live with a waiting roommate (${ref.id}; no longer listed on this unit — check the Client List)`
}

/** Short form for push / mail lines. */
export function roommatePushLine(ref: WaitingRoommateRef): string {
  return ref.found && ref.summary ? `Waiting roommate: ${ref.summary}` : `Waiting roommate: ${ref.id} (no longer listed)`
}
