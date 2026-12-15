import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  assignRecipients,
  daysBetween,
  dedupeKey,
  estimateFrom,
  formatDay,
  formatMonthPart,
  prepPlan,
  prepReminderText,
  programName,
  selectDuePrograms,
} from './prepReminders.ts'

const LOCALES = ['ko', 'en', 'vi', 'zh-Hans', 'zh-Hant', 'ja', 'th']

const base = {
  id: 'p1',
  companyName: 'Goldman Sachs',
  title: '2027 Summer Analyst',
  status: 'opening_soon',
  opensOn: null,
  closesOn: null,
  lastOpenedOn: '2025-01-15',
  lastOpenedConfidence: 'high',
}

test('estimate is last year + 1, Feb 29 → Feb 28, bad dates → null', () => {
  assert.equal(estimateFrom('2025-01-15'), '2026-01-15')
  assert.equal(estimateFrom('2024-02-29'), '2025-02-28')
  assert.equal(estimateFrom('2025-02-30'), null)
  assert.equal(estimateFrom(''), null)
  assert.equal(estimateFrom(null), null)
})

test('daysBetween counts calendar days', () => {
  assert.equal(daysBetween('2025-12-16', '2026-01-15'), 30)
  assert.equal(daysBetween('2026-01-15', '2026-01-15'), 0)
  assert.equal(daysBetween('2026-01-16', '2026-01-15'), -1)
})

test('sends from 30 days before through 1 day before the estimate', () => {
  assert.equal(prepPlan(base, '2025-12-15'), null) // 31 days
  const plan = prepPlan(base, '2025-12-16')
  assert.deepEqual(plan, { estimate: '2026-01-15', anchor: '2026-01-15', cycle: 2026, days: 30, wording: 'day' })
  assert.equal(prepPlan(base, '2026-01-14')?.days, 1)
  assert.equal(prepPlan(base, '2026-01-15'), null) // the day itself: too late
  assert.equal(prepPlan(base, '2026-03-01'), null)
})

test('low confidence: anchored to the 1st of the month, worded as part of the month', () => {
  const low = { ...base, lastOpenedConfidence: 'low' }
  const plan = prepPlan(low, '2025-12-02')
  assert.deepEqual(plan, { estimate: '2026-01-15', anchor: '2026-01-01', cycle: 2026, days: 30, wording: 'part' })
  assert.equal(prepPlan(low, '2025-12-01'), null)
  assert.equal(prepPlan(low, '2026-01-01'), null)
  // medium keeps the exact day (same as the apps)
  assert.equal(prepPlan({ ...base, lastOpenedConfidence: 'medium' }, '2025-12-16')?.wording, 'day')
})

test('only programs not open / closed, without an announced date, with real last-year data', () => {
  const today = '2025-12-20'
  assert.ok(prepPlan(base, today))
  assert.ok(prepPlan({ ...base, status: 'unknown' }, today))
  assert.equal(prepPlan({ ...base, status: 'open' }, today), null)
  assert.equal(prepPlan({ ...base, status: 'closed' }, today), null)
  assert.equal(prepPlan({ ...base, opensOn: '2026-01-10' }, today), null)
  assert.equal(prepPlan({ ...base, lastOpenedOn: null }, today), null)
  assert.equal(prepPlan({ ...base, closesOn: '2025-12-19' }, today), null)
  assert.ok(prepPlan({ ...base, closesOn: '2025-12-20' }, today))
})

test('selectDuePrograms: soonest first', () => {
  const due = selectDuePrograms(
    [
      { ...base, id: 'a', lastOpenedOn: '2025-01-10' },
      { ...base, id: 'b', lastOpenedOn: '2024-12-25' },
      { ...base, id: 'c', status: 'open' },
    ],
    '2025-12-20',
  )
  assert.deepEqual(due.map((d) => d.program.id), ['b', 'a'])
})

test('assignRecipients: one per member per run, never twice per cycle', () => {
  const sent = new Set([dedupeKey('b', 2026, 'u3')])
  const out = assignRecipients(
    [
      { programId: 'a', cycle: 2026, uids: ['u1', 'u2', 'u1'] },
      { programId: 'b', cycle: 2026, uids: ['u1', 'u3', 'u4'] },
    ],
    sent,
  )
  assert.deepEqual(out.get('a'), ['u1', 'u2'])
  assert.deepEqual(out.get('b'), ['u4'])
})

test('dates in every locale', () => {
  assert.equal(formatDay('2025-01-15', 'ko'), '1월 15일')
  assert.equal(formatDay('2025-01-15', 'en'), 'January 15')
  assert.equal(formatMonthPart('2025-01-15', 'ko'), '1월 중순')
  assert.equal(formatMonthPart('2025-01-05', 'en'), 'early January')
  assert.equal(formatMonthPart('2025-01-25', 'zh-Hans'), '1月下旬')
  assert.equal(formatMonthPart('2025-01-15', 'ja'), '1月中旬')
})

test('text: natural, names the program, no doubled company', () => {
  const ko = prepReminderText('ko', { ...base, lastOpenedOn: '2025-01-15', wording: 'day' })
  assert.equal(ko.title, 'Goldman Sachs 2027 Summer Analyst 지원 준비할 때예요')
  assert.equal(ko.body, '작년엔 1월 15일에 열렸어요. 이력서 · 커버레터를 미리 준비해 두세요.')
  const koPart = prepReminderText('ko', { ...base, lastOpenedOn: '2025-01-15', wording: 'part' })
  assert.equal(koPart.body, '작년엔 1월 중순에 열렸어요. 이력서 · 커버레터를 미리 준비해 두세요.')
  const en = prepReminderText('en', { ...base, lastOpenedOn: '2025-01-15', wording: 'part' })
  assert.equal(en.body, 'Last year it opened in mid-January. Get your résumé and cover letter ready now.')
  assert.equal(programName('Two Sigma', 'Two Sigma Quant Internship'), 'Two Sigma Quant Internship')
  for (const locale of LOCALES) {
    for (const wording of ['day', 'part']) {
      const t = prepReminderText(locale, { ...base, lastOpenedOn: '2025-01-15', wording })
      assert.ok(t.title.includes('Goldman Sachs'), `${locale} title`)
      assert.ok(t.body.length > 10 && !t.body.includes('{'), `${locale} ${wording} body: ${t.body}`)
      assert.ok(!t.body.includes('2025'), `${locale} no year`)
    }
  }
})

test('vi month lower-case, CJK without a space between sentences', () => {
  assert.equal(formatMonthPart('2025-01-15', 'vi'), 'giữa tháng 1')
  const ja = prepReminderText('ja', { ...base, lastOpenedOn: '2025-01-15', wording: 'day' })
  assert.ok(!ja.body.includes('。 '))
})
