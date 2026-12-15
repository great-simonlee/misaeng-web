import { rest as premiumRest } from '@lib/premium/entitlements.server'
import { listPublicPostings } from '@lib/supabase/jobPostings.server'

import { SWITCH_NOTICE_TEXT, weeklyPostingsTexts, type LocalizedText } from './pushTexts'

/*
 * New job posting alerts by plan (owner 11-22, live from the day Premium payments open):
 *   Premium members  → every postings push (Mon–Fri 13:00), verified or not (they paid for it)
 *   free members     → school / workplace verified only, ONE push a week: Monday, with the last 7 days of postings
 * Switch: PREMIUM_ALERT_TIERS=on in the server env. Off (default) = everyone verified gets every push, as before.
 * The first push after switching sends free members a one-time notice (claimFirstTime key below).
 */

export function alertTiersOn() {
  return process.env.PREMIUM_ALERT_TIERS?.trim().toLowerCase() === 'on'
}

/** Monday in New York (the free weekly digest day). */
export function isNewYorkMonday(now = new Date()) {
  return (
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short' }).format(
      now
    ) === 'Mon'
  )
}

/**
 * Every member with Premium right now (same rule as isActiveEntitlement), in one paged query. `paidOnly` (owner 12-13,
 * alerts audience): only paid rows — source stripe / apple / google (PAID_SOURCES); code, gift and staff rows and the
 * virtual launch gift (never a row) don't count.
 */
export async function listPremiumUids({ paidOnly = false }: { paidOnly?: boolean } = {}): Promise<Set<string>> {
  const out = new Set<string>()
  const nowIso = new Date().toISOString()
  const liveMode = process.env.STRIPE_SECRET_KEY?.trim().startsWith('sk_live') ? 'live' : 'test'
  for (let offset = 0; offset < 100_000; offset += 1000) {
    const res = await premiumRest(
      `premium_entitlements?select=user_uid,source,environment&status=in.(trialing,active,past_due)` +
        `&or=(current_period_end.is.null,current_period_end.gt.${encodeURIComponent(nowIso)})` +
        (paidOnly ? '&source=in.(stripe,apple,google)' : '') +
        `&order=user_uid&limit=1000&offset=${offset}`
    )
    // Fail loudly: sending a paid member nothing (or a free member everything) must not happen silently.
    if (!res.ok) throw new Error(`Reading Premium members failed (HTTP ${res.status}).`)
    const rows = (await res.json()) as { user_uid: string; source: string; environment: string | null }[]
    for (const row of rows) if (row.source !== 'stripe' || !row.environment || row.environment === liveMode) out.add(row.user_uid)
    if (rows.length < 1000) break
  }
  return out
}

export type WeeklyText = {
  /** Every app language (pushTexts.ts) */
  title: LocalizedText
  body: LocalizedText
  postingCount: number
}

/** "지난 한 주 12개 회사에서 새 채용 공고 34개가 올라왔어요 · Google, Meta, Stripe 외" from open postings of 7 days. */
export async function weeklyPostingsText(now = Date.now()): Promise<WeeklyText | null> {
  const since = now - 7 * 86_400_000
  const fresh = (await listPublicPostings()).filter((p) => p.postedAt >= since)
  if (!fresh.length) return null
  const byCompany = new Map<string, { name: string; count: number }>()
  for (const p of fresh) {
    const entry = byCompany.get(p.company.id) ?? { name: p.company.name, count: 0 }
    entry.count += 1
    byCompany.set(p.company.id, entry)
  }
  const companies = [...byCompany.values()].sort((a, b) => b.count - a.count).map((c) => c.name)
  return { ...weeklyPostingsTexts({ count: fresh.length, companies, firstTitle: fresh[0].title }), postingCount: fresh.length }
}

/** One-time notice to free members when the tiers switch on. */
export const SWITCH_NOTICE_KEY = 'alert-tiers:switch-notice:v1'
/** Texts in every app language: pushTexts.ts */
export const SWITCH_NOTICE = SWITCH_NOTICE_TEXT
