// node --test src/lib/jobs/linkOnly.test.mjs  (Node 22.18+/24 strips the .ts types)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isLinkOnlySummary, linkOnlyPostingSummary } from './linkOnly.ts'

test('isLinkOnlySummary: only an explicit linkOnly: true', () => {
  assert.equal(isLinkOnlySummary({ linkOnly: true }), true)
  assert.equal(isLinkOnlySummary({ linkOnly: true, overview: [] }), true)
  for (const value of [null, undefined, {}, { linkOnly: 'true' }, { linkOnly: 1 }, { linkOnly: false }, { overview: ['x'] }, 'linkOnly', []]) {
    assert.equal(isLinkOnlySummary(value), false, JSON.stringify(value))
  }
})

test('linkOnlyPostingSummary: every section empty, every flag unknown (old apps render empty sections)', () => {
  const summary = linkOnlyPostingSummary()
  for (const key of ['overview', 'qualifications', 'preferred', 'benefits', 'applyNotes']) {
    assert.deepEqual(summary[key], [], key)
  }
  assert.equal(summary.compensation, null)
  assert.equal(summary.workType, '')
  assert.equal(summary.location, '')
  assert.equal(summary.earlyApply, false)
  assert.equal(summary.alwaysOpen, false)
  assert.equal(summary.earlyApplyMentioned, false)
  assert.equal(summary.degree, 'unspecified')
  // a fresh object each time (callers may not share arrays)
  assert.notEqual(linkOnlyPostingSummary().overview, summary.overview)
})
