/*
 * Interview slots for misaeng.com/applicants (pure, safe on client and server). Misaeng ERP Web keeps a copy in
 * src/app/util/interviewSlots.mjs — change both together.
 * Monday–Friday, 1-hour slots starting 11:00–16:00 America/New_York (last one ends 17:00), the next 3 weeks,
 * DST-correct. Slots starting within the next 12 hours are not offered.
 */

export const INTERVIEW_TIME_ZONE = 'America/New_York'
export const INTERVIEW_SLOT_HOURS = [11, 12, 13, 14, 15, 16] as const
export const INTERVIEW_SLOT_MINUTES = 60
export const INTERVIEW_WINDOW_DAYS = 21
export const INTERVIEW_MIN_LEAD_MS = 12 * 60 * 60 * 1000

const partsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: INTERVIEW_TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  weekday: 'short',
})

/** Wall-clock parts of an instant in New York */
export function nyParts(ms: number) {
  const out: Record<string, string> = {}
  for (const part of partsFormatter.formatToParts(new Date(ms))) out[part.type] = part.value
  return {
    year: Number(out.year),
    month: Number(out.month),
    day: Number(out.day),
    hour: Number(out.hour) % 24,
    minute: Number(out.minute),
    second: Number(out.second),
    weekday: out.weekday, // Mon, Tue, …
  }
}

/** New York wall time → UTC ms (DST-correct; the slot hours never fall in the 2 a.m. gap) */
export function nyWallToUtc(year: number, month: number, day: number, hour: number, minute = 0) {
  const asUtc = Date.UTC(year, month - 1, day, hour, minute)
  let guess = asUtc
  for (let i = 0; i < 2; i++) {
    const p = nyParts(guess)
    const shown = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
    guess = asUtc - (shown - guess)
  }
  return guess
}

/** Every slot start (ISO, UTC) from today (New York) through the window, before lead-time filtering */
export function allSlotStarts(now = Date.now()): string[] {
  const today = nyParts(now)
  const slots: string[] = []
  for (let offset = 0; offset <= INTERVIEW_WINDOW_DAYS; offset++) {
    // Noon UTC of the New York calendar day + offset: weekday + date without DST edge cases
    const dayNoon = new Date(Date.UTC(today.year, today.month - 1, today.day + offset, 12))
    const weekday = dayNoon.getUTCDay()
    if (weekday === 0 || weekday === 6) continue
    for (const hour of INTERVIEW_SLOT_HOURS) {
      slots.push(new Date(nyWallToUtc(dayNoon.getUTCFullYear(), dayNoon.getUTCMonth() + 1, dayNoon.getUTCDate(), hour)).toISOString())
    }
  }
  return slots
}

/** Slots an applicant may pick now (12-hour lead) */
export function bookableSlotStarts(now = Date.now()): string[] {
  return allSlotStarts(now).filter((iso) => Date.parse(iso) - now >= INTERVIEW_MIN_LEAD_MS)
}

/** Canonical ISO for a slot, or null when the value is not one of the bookable slots */
export function normalizeBookableSlot(value: unknown, now = Date.now()): string | null {
  const ms = Date.parse(String(value || ''))
  if (!Number.isFinite(ms)) return null
  const iso = new Date(ms).toISOString()
  return bookableSlotStarts(now).includes(iso) ? iso : null
}

/** "Monday, December 14, 2026 · 11:00 AM – 12:00 PM ET" */
export function formatSlotEt(iso: string) {
  const start = new Date(iso)
  const end = new Date(start.getTime() + INTERVIEW_SLOT_MINUTES * 60_000)
  const day = start.toLocaleDateString('en-US', { timeZone: INTERVIEW_TIME_ZONE, weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
  const time = (d: Date) => d.toLocaleTimeString('en-US', { timeZone: INTERVIEW_TIME_ZONE, hour: 'numeric', minute: '2-digit' })
  return `${day} · ${time(start)} – ${time(end)} ET`
}

/** New York date key "2026-12-14" of a slot (groups slots by day in the UI) */
export function slotDayKey(iso: string) {
  const p = nyParts(Date.parse(iso))
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`
}
