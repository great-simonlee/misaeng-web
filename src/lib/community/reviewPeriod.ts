/**
 * Review periods as the Misaeng app shows them (owner 12-04): numbers only, the year on both ends
 * ("2026.1.29 – 2026.2.3"), and short step dates on the timeline rail ("9/18 → 10/27").
 */

const ISO_DATE = /^(\d{4})-(\d{1,2})-(\d{1,2})$/

function parts(value: string | null | undefined) {
  const match = ISO_DATE.exec((value ?? '').trim())
  if (!match) return null
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) }
}

/** "2026-01-29" → "2026.1.29" (anything else as written) */
export function formatReviewDate(value: string) {
  const p = parts(value)
  return p ? `${p.y}.${p.m}.${p.d}` : value.trim()
}

/** "2025-09-18" → "9/18" (anything else as written) */
export function formatReviewShortDate(value: string) {
  const p = parts(value)
  return p ? `${p.m}/${p.d}` : value.trim()
}

/** First to last dated step: "2026.1.29 – 2026.2.3", one date when they're the same, null without dates. */
export function formatReviewPeriod(dates: (string | null | undefined)[]) {
  const sorted = dates
    .map((date) => (date ?? '').trim())
    .filter((date) => parts(date))
    .sort()
  if (sorted.length === 0) return null
  const first = formatReviewDate(sorted[0])
  const last = formatReviewDate(sorted[sorted.length - 1])
  return first === last ? first : `${first} – ${last}`
}
