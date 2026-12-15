/**
 * Internship prep reminders (owner 2026-12-15, Premium): "last year it opened on Jan 15, so this year remind me about a
 * month before and tell me how to get ready". Pure date / selection / text logic (no @lib imports, tested by
 * prepReminders.test.mjs); the sending is in prepReminders.server.ts.
 *
 * Rules
 *  - Only programs that are not open / closed yet (status opening_soon or unknown) with no announced opening date
 *    (opens_on empty — same as the apps' prep window) and a real last_opened_on (never invented, never a guess).
 *  - Estimate = last_opened_on + 1 year (Feb 29 → Feb 28), the same as the apps' estimate.
 *  - Send day: the reminder goes out on the first daily run where the anchor is 1–30 days away. Anchor = the estimate;
 *    for a low-confidence date (only the part of the month is trusted, the apps show "1월 중순") the anchor is the 1st
 *    of that month, so the reminder is never late.
 *  - A program whose closing date has passed is skipped; once staff mark it open / closed it drops out by status.
 *  - Dedupe: one reminder per program per cycle (the estimate's year) per member — dedupeKey().
 */

export const PREP_REMINDER_DAYS = 30
/** On the estimated day itself it is too late to "get ready" */
export const PREP_REMINDER_MIN_DAYS = 1

export type PrepConfidence = 'high' | 'medium' | 'low' | null

export type PrepProgramInput = {
  id: string
  companyName: string
  title: string
  status: string
  opensOn: string | null
  closesOn: string | null
  lastOpenedOn: string | null
  lastOpenedConfidence: PrepConfidence
}

export type PrepPlan = {
  /** last_opened_on + 1 year */
  estimate: string
  /** The day the 30-day count is made against (estimate, or the 1st of its month for a low-confidence date) */
  anchor: string
  /** Cycle of the dedupe key (the estimate's year) */
  cycle: number
  /** Days from today to the anchor */
  days: number
  /** 'day' = "January 15"; 'part' = "mid-January" (low confidence, like the apps) */
  wording: 'day' | 'part'
}

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/

function parseDay(value: string | null | undefined) {
  const m = ISO_DAY.exec(String(value || ''))
  if (!m) return null
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null
  const at = new Date(Date.UTC(y, mo - 1, d))
  // 2025-02-30 and the like are not real days
  if (at.getUTCMonth() !== mo - 1) return null
  return { y, mo, d }
}

const iso = (y: number, mo: number, d: number) => `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`

/** Whole days from `today` to `date` (both YYYY-MM-DD); negative = past. */
export function daysBetween(today: string, date: string): number {
  const a = parseDay(today)
  const b = parseDay(date)
  if (!a || !b) return Number.NaN
  return Math.round((Date.UTC(b.y, b.mo - 1, b.d) - Date.UTC(a.y, a.mo - 1, a.d)) / 86_400_000)
}

/** "2025-01-14" → "2026-01-14" (Feb 29 → Feb 28); null for anything that isn't a real day. */
export function estimateFrom(lastOpenedOn: string | null | undefined): string | null {
  const p = parseDay(lastOpenedOn)
  if (!p) return null
  return iso(p.y + 1, p.mo, p.mo === 2 && p.d === 29 ? 28 : p.d)
}

/** The reminder plan for a program on `today` (New York date), or null when it gets no reminder today. */
export function prepPlan(program: PrepProgramInput, today: string): PrepPlan | null {
  if (program.status !== 'opening_soon' && program.status !== 'unknown') return null
  if (program.opensOn) return null
  if (program.closesOn && daysBetween(today, program.closesOn) < 0) return null
  const estimate = estimateFrom(program.lastOpenedOn)
  if (!estimate) return null
  const low = program.lastOpenedConfidence === 'low'
  const anchor = low ? `${estimate.slice(0, 8)}01` : estimate
  const days = daysBetween(today, anchor)
  if (!(days >= PREP_REMINDER_MIN_DAYS && days <= PREP_REMINDER_DAYS)) return null
  return { estimate, anchor, cycle: Number(estimate.slice(0, 4)), days, wording: low ? 'part' : 'day' }
}

/** Programs due a reminder today, soonest anchor first (a member gets the soonest one first). */
export function selectDuePrograms<T extends PrepProgramInput>(programs: T[], today: string): Array<{ program: T; plan: PrepPlan }> {
  return programs
    .map((program) => ({ program, plan: prepPlan(program, today) }))
    .filter((x): x is { program: T; plan: PrepPlan } => x.plan !== null)
    .sort((a, b) => a.plan.days - b.plan.days || a.program.companyName.localeCompare(b.program.companyName))
}

/** One reminder per program per cycle per member. */
export function dedupeKey(programId: string, cycle: number, uid: string) {
  return `program-prep:${programId}:${cycle}:${uid}`
}

/** Runs once per New York day (a member gets at most one prep reminder a day; the next one goes out tomorrow). */
export function runKey(today: string) {
  return `program-prep-run:${today}`
}

/**
 * Plans each member's reminders for this run: at most one per member (soonest program first), members who already
 * got this program's reminder this cycle are left out. Returns programId → uids.
 */
export function assignRecipients(
  due: Array<{ programId: string; cycle: number; uids: string[] }>,
  alreadySent: Set<string>,
): Map<string, string[]> {
  const taken = new Set<string>()
  const out = new Map<string, string[]>()
  for (const { programId, cycle, uids } of due) {
    const list: string[] = []
    for (const uid of new Set(uids)) {
      if (taken.has(uid) || alreadySent.has(dedupeKey(programId, cycle, uid))) continue
      taken.add(uid)
      list.push(uid)
    }
    if (list.length) out.set(programId, list)
  }
  return out
}

// MARK: text

export type PrepLocale = 'ko' | 'en' | 'vi' | 'zh-Hans' | 'zh-Hant' | 'ja' | 'th'

const INTL_LOCALE: Record<PrepLocale, string> = {
  ko: 'ko-KR',
  en: 'en-US',
  vi: 'vi-VN',
  'zh-Hans': 'zh-CN',
  'zh-Hant': 'zh-TW',
  ja: 'ja-JP',
  th: 'th-TH-u-ca-gregory',
}

/** Same as the apps' programs.lastYearPart (shared/messages/<locale>/app.json) */
const PART: Record<PrepLocale, Record<'early' | 'mid' | 'late', string>> = {
  ko: { early: '{month} 초', mid: '{month} 중순', late: '{month} 말' },
  en: { early: 'early {month}', mid: 'mid-{month}', late: 'late {month}' },
  vi: { early: 'đầu {month}', mid: 'giữa {month}', late: 'cuối {month}' },
  'zh-Hans': { early: '{month}上旬', mid: '{month}中旬', late: '{month}下旬' },
  'zh-Hant': { early: '{month}上旬', mid: '{month}中旬', late: '{month}下旬' },
  ja: { early: '{month}上旬', mid: '{month}中旬', late: '{month}下旬' },
  th: { early: 'ต้น{month}', mid: 'กลาง{month}', late: 'ปลาย{month}' },
}

const TEXT: Record<PrepLocale, { title: string; day: string; part: string; prepare: string }> = {
  ko: {
    title: '{name} 지원 준비할 때예요',
    day: '작년엔 {when}에 열렸어요.',
    part: '작년엔 {when}에 열렸어요.',
    prepare: '이력서 · 커버레터를 미리 준비해 두세요.',
  },
  en: {
    title: 'Time to get ready: {name}',
    day: 'Last year it opened on {when}.',
    part: 'Last year it opened in {when}.',
    prepare: 'Get your résumé and cover letter ready now.',
  },
  vi: {
    title: 'Đến lúc chuẩn bị: {name}',
    day: 'Năm ngoái mở đơn ngày {when}.',
    part: 'Năm ngoái mở đơn vào {when}.',
    prepare: 'Hãy chuẩn bị sẵn CV và thư xin việc ngay từ bây giờ.',
  },
  'zh-Hans': {
    title: '{name}：该开始准备申请了',
    day: '去年于{when}开放申请。',
    part: '去年于{when}开放申请。',
    prepare: '现在就把简历和求职信准备好吧。',
  },
  'zh-Hant': {
    title: '{name}：該開始準備申請了',
    day: '去年於{when}開放申請。',
    part: '去年於{when}開放申請。',
    prepare: '現在就把履歷和求職信準備好吧。',
  },
  ja: {
    title: '{name}の応募準備を始めましょう',
    day: '昨年は{when}に募集が始まりました。',
    part: '昨年は{when}に募集が始まりました。',
    prepare: '履歴書とカバーレターを今のうちに用意しておきましょう。',
  },
  th: {
    title: 'ได้เวลาเตรียมสมัคร {name}',
    day: 'ปีที่แล้วเปิดรับเมื่อ {when}',
    part: 'ปีที่แล้วเปิดรับช่วง{when}',
    prepare: 'เตรียมเรซูเม่และจดหมายสมัครงานไว้ตั้งแต่ตอนนี้',
  },
}

const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '')

/** "January 15" / "1월 15일" / "15 tháng 1" / "1月15日" (no year: it is last year's day). */
export function formatDay(isoDay: string, locale: PrepLocale): string {
  const p = parseDay(isoDay)
  if (!p) return isoDay
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(p.y, p.mo - 1, p.d)),
  )
}

/** "mid-January" / "1월 중순" / "1月中旬" — the apps' wording for a low-confidence date. */
export function formatMonthPart(isoDay: string, locale: PrepLocale): string {
  const p = parseDay(isoDay)
  if (!p) return isoDay
  const zhOrJa = locale === 'zh-Hans' || locale === 'zh-Hant' || locale === 'ja'
  const month = new Intl.DateTimeFormat(INTL_LOCALE[locale], { month: zhOrJa ? 'numeric' : 'long', timeZone: 'UTC' })
    .format(new Date(Date.UTC(p.y, p.mo - 1, p.d)))
    .replace(/^(\d+)$/, '$1月')
    // vi: "Tháng 1" alone → "giữa tháng 1"
    .replace(/^Tháng/, 'tháng')
  const part = p.d <= 10 ? 'early' : p.d <= 20 ? 'mid' : 'late'
  return fill(PART[locale][part], { month })
}

/** "Goldman Sachs 2027 Summer Analyst" (no doubled company name, long titles cut). */
export function programName(companyName: string, title: string, max = 70): string {
  const company = companyName.trim()
  const t = title.replace(/\s+/g, ' ').trim()
  const name = !company ? t : !t || t.toLowerCase().startsWith(company.toLowerCase()) ? t || company : `${company} ${t}`
  return name.length > max ? `${name.slice(0, max - 1).trimEnd()}…` : name
}

export function prepReminderText(
  locale: PrepLocale,
  input: { companyName: string; title: string; lastOpenedOn: string; wording: 'day' | 'part' },
): { title: string; body: string } {
  const text = TEXT[locale] ?? TEXT.en
  const when = input.wording === 'part' ? formatMonthPart(input.lastOpenedOn, locale) : formatDay(input.lastOpenedOn, locale)
  const lastYear = fill(input.wording === 'part' ? text.part : text.day, { when })
  return {
    title: fill(text.title, { name: programName(input.companyName, input.title) }),
    // CJK sentences run on without a space
    body: `${lastYear}${/^(zh|ja)/.test(locale) ? '' : ' '}${text.prepare}`,
  }
}
