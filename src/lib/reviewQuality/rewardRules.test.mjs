import { test } from 'node:test'
import assert from 'node:assert/strict'

import { addMonths, decideAtDue, decideQuality, limitProblem, revokeShift, rewardCompanyKey, rewardPeriod, shouldClawBack } from './rewardRules.ts'
import { parseReviewScore, reviewScoreCostUsd, reviewScoreUserMessage } from './scoring.ts'
import { reviewQualityMessage, reviewRewardText } from './texts.ts'

const DAY = 24 * 60 * 60 * 1000
const now = Date.parse('2026-12-15T12:00:00Z')
const row = (over) => ({
  id: 'r', post_id: 'p', kind: 'quality', user_uid: 'u', status: 'granted', company_key: 'company:a',
  created_at: new Date(now - DAY).toISOString(), due_at: null, ...over,
})

test('company key: linked company, else the name; visa: the type', () => {
  assert.equal(rewardCompanyKey({ categoryId: 'job-review', companyId: 'c1', location: 'X' }), 'company:c1')
  assert.equal(rewardCompanyKey({ categoryId: 'job-review', location: 'Goldman Sachs, Inc.' }), 'name:goldmansachs')
  assert.equal(rewardCompanyKey({ categoryId: 'status', cptOptType: 'opt' }), 'visa:opt')
})

test('limits: one per company, two per rolling 30 days', () => {
  assert.equal(limitProblem({ postId: 'new', companyKey: 'company:a', now }, [row({})]), 'company_limit')
  assert.equal(limitProblem({ postId: 'new', companyKey: 'company:b', now }, [row({})]), null)
  const two = [row({ post_id: 'p1', company_key: 'x' }), row({ post_id: 'p2', company_key: 'y', status: 'pending' })]
  assert.equal(limitProblem({ postId: 'new', companyKey: 'z', now }, two), 'monthly_limit')
  const old = [row({ post_id: 'p1', company_key: 'x', granted_at: new Date(now - 40 * DAY).toISOString() }), two[1]]
  assert.equal(limitProblem({ postId: 'new', companyKey: 'z', now }, old), null)
  // ineligible / revoked rows hold no place
  assert.equal(limitProblem({ postId: 'new', companyKey: 'company:a', now }, [row({ status: 'ineligible' })]), null)
})

test('decision at posting', () => {
  assert.deepEqual(decideQuality({ score: 3, verified: true, limit: null }), { status: 'ineligible', reason: 'score_below_4' })
  assert.deepEqual(decideQuality({ score: 4, verified: false, limit: null }), { status: 'ineligible', reason: 'not_verified' })
  assert.deepEqual(decideQuality({ score: 5, verified: true, limit: 'monthly_limit' }), { status: 'ineligible', reason: 'monthly_limit' })
  assert.deepEqual(decideQuality({ score: 4, verified: true, limit: null }), { status: 'pending', reason: null })
  assert.deepEqual(decideQuality({ score: null, verified: true, limit: null }), { status: 'scoring', reason: null })
})

test('decision at the end of the hold', () => {
  const visible = { exists: true, hidden: false, policyRemoved: false }
  assert.deepEqual(decideAtDue({ post: visible, verified: true, limit: null, dueAt: now, now }), { action: 'grant' })
  assert.deepEqual(decideAtDue({ post: { ...visible, exists: false }, verified: true, limit: null, dueAt: now, now }), { action: 'ineligible', reason: 'deleted' })
  assert.deepEqual(decideAtDue({ post: { ...visible, hidden: true }, verified: true, limit: null, dueAt: now, now }), { action: 'wait' })
  assert.deepEqual(decideAtDue({ post: { ...visible, hidden: true }, verified: true, limit: null, dueAt: now - 15 * DAY, now }), { action: 'ineligible', reason: 'hidden' })
  assert.deepEqual(decideAtDue({ post: { ...visible, hidden: true, policyRemoved: true }, verified: true, limit: null, dueAt: now, now }), { action: 'ineligible', reason: 'removed' })
  assert.equal(shouldClawBack({ exists: true, hidden: true, policyRemoved: true }), true)
  assert.equal(shouldClawBack({ exists: false, hidden: false, policyRemoved: false }), false)
})

test('stacking and revoking', () => {
  assert.equal(addMonths('2027-01-31T00:00:00.000Z', 1), '2027-02-28T00:00:00.000Z')
  const p = rewardPeriod({ now, currentEnds: ['2027-04-01T03:59:59.000Z', null, '2026-01-01T00:00:00Z'] })
  assert.equal(p.start, '2027-04-01T03:59:59.000Z')
  assert.equal(p.end, '2027-07-01T03:59:59.000Z')
  const fresh = rewardPeriod({ now, currentEnds: [] })
  assert.equal(fresh.start, new Date(now).toISOString())
  const first = { id: 'a', period_start: new Date(now - 10 * DAY).toISOString(), period_end: new Date(now + 80 * DAY).toISOString() }
  const second = { id: 'b', period_start: first.period_end, period_end: new Date(now + 170 * DAY).toISOString() }
  const shift = revokeShift(first, [second], now)
  assert.equal(shift.revokedEnd, new Date(now).toISOString())
  assert.equal(shift.moved[0].period_start, new Date(now).toISOString())
  assert.equal(shift.moved[0].period_end, new Date(now + 90 * DAY).toISOString())
})

test('AI score parsing, prompt and cost', () => {
  assert.deepEqual(parseReviewScore('{"score":7,"specificity":4,"usefulness":0,"ownExperience":3,"suggestions":["a","b","c"]}'), {
    score: 5, specificity: 4, usefulness: 1, ownExperience: 3, suggestions: ['a', 'b'],
  })
  assert.equal(parseReviewScore('not json'), null)
  const message = reviewScoreUserMessage({
    board: 'job-review', title: 'Analyst', company: 'Acme', type: 'intern', outcome: 'offer',
    steps: [{ date: '2026-09-01', label: '1차 면접', facts: 'Zoom', note: '질문은 ...' }], tips: '연습하세요',
  })
  assert.match(message, /<draft>[\s\S]*Step 1 \(2026-09-01\)[\s\S]*<\/draft>/)
  assert.equal(reviewScoreCostUsd(1500, 250), 0.0055)
})

test('texts in 7 languages', () => {
  const problem = { code: 'REVIEW_TOO_SHORT', field: 'stage', stage: 1, min: 50, count: 12 }
  assert.equal(reviewQualityMessage('ko', 'job-review', problem), '2번째 단계의 「어땠나요?」을(를) 조금만 더 자세히 적어 주세요 (12/50자).')
  for (const locale of ['ko', 'en', 'vi', 'zh-Hans', 'zh-Hant', 'ja', 'th', 'xx']) {
    const text = reviewRewardText(locale, { kind: 'quality', company: 'Acme', until: '2027-07-01T03:59:59.000Z' })
    assert.ok(text.title && text.body.includes('Acme'), locale)
    assert.ok(reviewQualityMessage(locale, 'status', { code: 'REVIEW_NOT_CONCRETE' }).length > 10)
  }
})
