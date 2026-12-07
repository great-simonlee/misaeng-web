// node --test src/lib/careers/careers.test.mjs  (Node 22.18+/24 strips the .ts types)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  careersPageFromRow,
  openPositionsFromRows,
  placeOf,
  positionEyebrow,
  positionFromRow,
  positionMeta,
  positionPill,
  richSegments,
} from './careers.ts'
import { FALLBACK_CAREERS_PAGE, FALLBACK_POSITIONS } from './defaults.ts'

const row = (over = {}) => ({
  id: 'b3c1',
  slug: 'marketing-content-strategy-intern',
  title: 'Marketing & Content Strategy Intern',
  team: 'Marketing',
  employment_type: 'intern',
  work_mode: 'On-site · New York City',
  duration: null,
  compensation: '',
  apply_by: '2026-12-31',
  summary: ' Build the brand. ',
  sections: { roleOverview: 'Overview', keyResponsibilities: ['A', '', 3, 'B'], requirements: 'not a list', extra: 1 },
  interview_minutes: 60,
  status: 'open',
  ...over,
})

test('row → position: trims, drops empty lines, defaults missing sections', () => {
  const p = positionFromRow(row())
  assert.equal(p.summary, 'Build the brand.')
  assert.equal(p.compensation, null)
  assert.equal(p.applyBy, '2026-12-31')
  assert.deepEqual(p.sections, { roleOverview: 'Overview', keyResponsibilities: ['A', 'B'], requirements: [], preferred: [], performanceCareerPath: [] })
})

test('bad rows are dropped; unknown enums fall back', () => {
  assert.equal(positionFromRow(row({ slug: 'Bad Slug' })), null)
  assert.equal(positionFromRow(row({ title: '  ' })), null)
  const p = positionFromRow(row({ employment_type: 'x', interview_minutes: 5, apply_by: 'soon' }))
  assert.equal(p.employmentType, 'intern')
  assert.equal(p.interviewMinutes, 60)
  assert.equal(p.applyBy, null)
})

test('only open positions, order kept', () => {
  const list = openPositionsFromRows([row({ slug: 'b-role' }), row({ slug: 'c-role', status: 'closed' }), row({ slug: 'a-role' }), null])
  assert.deepEqual(list.map((p) => p.slug), ['b-role', 'a-role'])
  assert.deepEqual(openPositionsFromRows(null), [])
})

test('card labels match the old hard-coded page', () => {
  const p = FALLBACK_POSITIONS[0]
  assert.equal(positionPill(p), 'New York City Internship')
  assert.equal(positionEyebrow(p), 'Intern · New York City')
  assert.equal(positionMeta(p), 'Partnerships & Operations · Intern · On-site · New York City')
  assert.equal(placeOf('Remote'), 'Remote')
  assert.equal(positionPill({ employmentType: 'full_time', workMode: '' }), 'Full-time')
})

test('careers page: empty DB fields fall back to the built-in text', () => {
  const page = careersPageFromRow({ hero_title: 'We are hiring', apply_body: '' }, FALLBACK_CAREERS_PAGE)
  assert.equal(page.heroTitle, 'We are hiring')
  assert.equal(page.applyBody, FALLBACK_CAREERS_PAGE.applyBody)
  assert.equal(careersPageFromRow(undefined, FALLBACK_CAREERS_PAGE), FALLBACK_CAREERS_PAGE)
})

test('rich text: **bold** and line breaks, no HTML', () => {
  assert.deepEqual(richSegments('Send your **resume**\nnow <b>'), [
    { text: 'Send your ', bold: false },
    { text: 'resume', bold: true },
    { br: true },
    { text: 'now <b>', bold: false },
  ])
})

test('fallback positions are valid and open', () => {
  for (const p of FALLBACK_POSITIONS) assert.equal(p.status, 'open')
  assert.deepEqual(FALLBACK_POSITIONS.map((p) => p.slug), ['partnership-operations-intern', 'marketing-content-strategy-intern'])
})
