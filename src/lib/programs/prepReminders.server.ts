import { todayInNewYork } from '@lib/company/postings'
import type { Locale } from '@lib/i18n/locales'
import { hasPremiumAccess } from '@lib/premium/access.server'
import { notifyUsersInChunks } from '@lib/push/notify.server'
import { claimFirstTime } from '@lib/push/postEngagementNotify.server'
import { getSupabaseProfile } from '@lib/supabase/profile.server'
import { invalidateProgramsCache, listProgramFollowers, listPublicPrograms } from '@lib/supabase/programs.server'

import { assignRecipients, dedupeKey, prepReminderText, runKey, selectDuePrograms } from './prepReminders'

/*
 * Internship prep reminders (owner 2026-12-15, Premium). Once a New York day (POST /api/internal/programs/prep-reminders,
 * called from the daily postings run in scripts/scheduled-runs.mjs at 10:00 New York): for every program whose estimate
 * (last year's real opening + 1 year) is 1–30 days away (rules in prepReminders.ts), its followers ("notify me") who
 * have Premium get ONE push + inbox item: "{company} {program} 지원 준비할 때예요 / 작년엔 1월 15일에 열렸어요. 이력서 ·
 * 커버레터를 미리 준비해 두세요." Tapping it opens the program's sheet (data.type 'program', same as program_open).
 *
 * Premium = hasPremiumAccess, the visa sponsor / last-year-date check (any active Premium: paid, code, gift, staff
 * preview, the launch gift) — the members who can see last year's date in the app get the reminder about it.
 * Switch: the 'posting' push type (Settings → Notifications → new postings), like program_open; the inbox item is
 * always written.
 * Dedupe (table notification_dedupe, supabase/post_saves.sql): `program-prep-run:<day>` (one run a day) and
 * `program-prep:<program>:<cycle>:<uid>` (once per program per cycle per member). A member gets at most one reminder
 * a day; a second program due the same day goes out on the next run (still inside its window).
 */

const DEDUPE_TABLE = 'notification_dedupe'

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  return url && key ? { url, key } : null
}

async function dedupeRest<T>(path: string, init: RequestInit & { prefer?: string } = {}): Promise<T> {
  const c = config()
  if (!c) throw new Error('Supabase is not configured.')
  const res = await fetch(`${c.url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: c.key,
      Authorization: `Bearer ${c.key}`,
      'Content-Type': 'application/json',
      ...(init.prefer ? { Prefer: init.prefer } : {}),
    },
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`Notification dedupe request failed (${res.status}).`)
  return (text ? JSON.parse(text) : null) as T
}

/** Which of these keys exist already (50 per request, keeps the URL short). */
async function existingKeys(keys: string[]): Promise<Set<string>> {
  const out = new Set<string>()
  for (let i = 0; i < keys.length; i += 50) {
    const list = keys.slice(i, i + 50).map((k) => `"${k}"`).join(',')
    const rows = await dedupeRest<{ key: string }[]>(`${DEDUPE_TABLE}?select=key&key=in.(${encodeURIComponent(list)})`)
    for (const row of rows ?? []) out.add(row.key)
  }
  return out
}

/** Inserts the keys; answers the ones this call inserted (another run that got there first keeps its own). */
async function claimKeys(keys: string[]): Promise<Set<string>> {
  const out = new Set<string>()
  for (let i = 0; i < keys.length; i += 200) {
    const rows = await dedupeRest<{ key: string }[]>(`${DEDUPE_TABLE}?on_conflict=key&select=key`, {
      method: 'POST',
      prefer: 'resolution=ignore-duplicates,return=representation',
      body: JSON.stringify(keys.slice(i, i + 200).map((key) => ({ key }))),
    })
    for (const row of rows ?? []) out.add(row.key)
  }
  return out
}

/** Premium per member, 8 at a time (the email is needed for staff preview / the review-account exclusion). */
async function premiumMembers(uids: string[]): Promise<Set<string>> {
  const out = new Set<string>()
  for (let i = 0; i < uids.length; i += 8) {
    await Promise.all(
      uids.slice(i, i + 8).map(async (uid) => {
        const profile = await getSupabaseProfile(uid).catch(() => null)
        if (await hasPremiumAccess({ uid, email: profile?.email ?? null }).catch(() => false)) out.add(uid)
      }),
    )
  }
  return out
}

export type PrepReminderReport = {
  today: string
  /** true = today's run already happened (nothing sent) */
  already?: boolean
  dryRun: boolean
  programs: Array<{
    programId: string
    company: string
    title: string
    estimate: string
    anchor: string
    daysAway: number
    followers: number
    premium: number
    sent: number
  }>
  users: number
}

export async function runPrepReminders(options: { today?: string; dryRun?: boolean; force?: boolean } = {}): Promise<PrepReminderReport> {
  const today = options.today || todayInNewYork()
  const dryRun = Boolean(options.dryRun)
  if (!dryRun && !options.force && !(await claimFirstTime(runKey(today)))) {
    return { today, already: true, dryRun, programs: [], users: 0 }
  }

  invalidateProgramsCache()
  const due = selectDuePrograms(await listPublicPrograms(), today)
  const followers = new Map<string, string[]>()
  for (const { program } of due) followers.set(program.id, await listProgramFollowers(program.id))

  const premium = await premiumMembers([...new Set([...followers.values()].flat())])
  const candidates = due.map(({ program, plan }) => ({
    programId: program.id,
    cycle: plan.cycle,
    uids: (followers.get(program.id) ?? []).filter((uid) => premium.has(uid)),
  }))
  const keys = candidates.flatMap((c) => c.uids.map((uid) => dedupeKey(c.programId, c.cycle, uid)))
  const sentBefore = keys.length ? await existingKeys(keys) : new Set<string>()
  const planned = assignRecipients(candidates, sentBefore)

  const report: PrepReminderReport = { today, dryRun, programs: [], users: 0 }
  for (const { program, plan } of due) {
    let recipients = planned.get(program.id) ?? []
    if (!dryRun && recipients.length) {
      const claimed = await claimKeys(recipients.map((uid) => dedupeKey(program.id, plan.cycle, uid)))
      recipients = recipients.filter((uid) => claimed.has(dedupeKey(program.id, plan.cycle, uid)))
      notifyUsersInChunks({
        type: 'posting',
        userIds: recipients,
        build: (_t, locale: Locale) => ({
          ...prepReminderText(locale, {
            companyName: program.companyName,
            title: program.title,
            lastOpenedOn: program.lastOpenedOn!,
            wording: plan.wording,
          }),
          data: { type: 'program', programId: program.id, reason: 'prep' },
          threadId: `program-${program.id}`,
        }),
      })
    }
    report.users += recipients.length
    report.programs.push({
      programId: program.id,
      company: program.companyName,
      title: program.title,
      estimate: plan.estimate,
      anchor: plan.anchor,
      daysAway: plan.days,
      followers: followers.get(program.id)?.length ?? 0,
      premium: candidates.find((c) => c.programId === program.id)?.uids.length ?? 0,
      sent: recipients.length,
    })
  }
  console.log(`[program-prep] ${today}${dryRun ? ' (dry run)' : ''}: ${due.length} programs due, ${report.users} members`)
  return report
}
