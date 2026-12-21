/**
 * Link-only job postings (owner 2026-12-14): international organizations (UN, UNDP, UNFPA, UN Women, Green Climate Fund,
 * GGGI, …) allow personal / non-commercial use only and no derivative works, so we keep no summary and no translation.
 * The ERP stores `summary = { "linkOnly": true }` and nothing else; the public posting shows only the organization's own
 * title, organization, places (regions), level, deadline (apply_by) and the official link (source_url).
 * Contract: Misaeng ERP Web sync (job_postings rows with source un / oracle / greenhouse for these organizations).
 *
 * No runtime imports here, so `node --test` can load this file directly (linkOnly.test.mjs).
 */

/** true when the stored summary marks a link-only posting (`{ "linkOnly": true }`) */
export function isLinkOnlySummary(summary: unknown): boolean {
  return Boolean(summary && typeof summary === 'object' && (summary as { linkOnly?: unknown }).linkOnly === true)
}

/**
 * The summary a link-only posting carries in the API: every section empty and every flag "unknown", so old apps that
 * do not know `linkOnly` render empty summary sections instead of crashing, and nothing claims content we don't have.
 */
export function linkOnlyPostingSummary() {
  return {
    overview: [] as string[],
    qualifications: [] as string[],
    preferred: [] as string[],
    compensation: null as string | null,
    benefits: [] as string[],
    workType: '',
    location: '',
    applyNotes: [] as string[],
    earlyApply: false,
    alwaysOpen: false,
    degree: 'unspecified' as const,
    earlyApplyMentioned: false,
  }
}
