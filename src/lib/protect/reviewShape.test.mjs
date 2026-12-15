// node --test src/lib/protect/reviewShape.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { demoteStaleReviews, reviewFreshness, toExcerptListPost, toExcerptReviewBody } from './reviewShape.ts'
import {
  DistinctCounter,
  isHeadlessUserAgent,
  looksMachineTimed,
  WindowCounter,
} from './readGuard.ts'

const NOW = Date.UTC(2026, 11, 15)

test('freshness: latest step date, else created; stale after two years', () => {
  const recent = { createdAt: NOW, jobReviewTimeline: [{ date: '2025-03-01' }, { date: '2025-04-02' }] }
  assert.deepEqual({ ...reviewFreshness(recent, NOW), latestAt: 0 }, { year: 2025, stale: false, latestAt: 0 })
  const old = { createdAt: NOW, jobReviewTimeline: [{ date: '2023-09-18' }] }
  assert.equal(reviewFreshness(old, NOW).stale, true)
  assert.equal(reviewFreshness(old, NOW).year, 2023)
  const noDates = { createdAt: Date.UTC(2024, 0, 1) }
  assert.equal(reviewFreshness(noDates, NOW).stale, true)
  assert.equal(reviewFreshness(noDates, NOW).year, 2024)
})

test('demoteStaleReviews keeps order inside fresh / stale groups', () => {
  const a = { id: 'a', createdAt: NOW, jobReviewTimeline: [{ date: '2023-01-01' }] }
  const b = { id: 'b', createdAt: NOW }
  const c = { id: 'c', createdAt: NOW, cptOptTimeline: [{ date: '2022-05-05' }] }
  const d = { id: 'd', createdAt: NOW - 1000 }
  assert.deepEqual(demoteStaleReviews([a, b, c, d], NOW).map((p) => p.id), ['b', 'd', 'a', 'c'])
})

test('list excerpt drops bodies, tips, step texts, originals and translations', () => {
  const post = {
    categoryId: 'job-review',
    createdAt: NOW,
    description: 'x'.repeat(500),
    contentHtml: '<p>secret</p>',
    jobReviewTips: 'tips',
    jobReviewTimeline: [{ date: '2025-01-01', stageLabel: 'Phone', stageReviewHtml: '<p>q</p>' }],
    i18n: { state: 'translated', original: { title: 't' } },
    translations: { en: {} },
  }
  const out = toExcerptListPost(post)
  assert.equal(out.contentHtml, '')
  assert.equal(out.jobReviewTips, '')
  assert.ok(out.description.length <= 201)
  assert.equal(out.jobReviewTimeline[0].stageReviewHtml, '')
  assert.equal(out.jobReviewTimeline[0].stageLabel, 'Phone')
  assert.equal(out.i18n.original, undefined)
  assert.equal('translations' in out, false)
  const body = toExcerptReviewBody({ contentHtml: '<p>b</p>', description: 'short', jobReviewTimeline: [{ stageReviewHtml: 'x' }] })
  assert.equal(body.contentHtml, '')
  assert.equal(body.jobReviewTimeline[0].stageReviewHtml, '')
})

test('read guard pieces: window limits, distinct ids, machine timing, bot user agents', () => {
  const counter = new WindowCounter(60_000)
  const limits = [{ max: 2, windowMs: 10_000 }]
  assert.equal(counter.check('k', limits, 0), null)
  assert.equal(counter.check('k', limits, 1000), null)
  assert.ok(counter.check('k', limits, 2000) >= 1000)
  assert.equal(counter.check('k', limits, 11_000), null)

  const distinct = new DistinctCounter(60_000)
  for (const id of ['a', 'b', 'a', 'c']) distinct.add('s', id, 0)
  assert.equal(distinct.count('s', 60_000, 1), 3)

  const steady = Array.from({ length: 20 }, (_, i) => i * 3000)
  assert.equal(looksMachineTimed(steady), true)
  const human = [0, 4000, 9000, 30000, 31000, 52000, 70000, 71000, 90000, 140000, 150000, 160000, 200000, 210000, 215000, 260000, 300000, 301000, 330000, 400000]
  assert.equal(looksMachineTimed(human), false)

  assert.equal(isHeadlessUserAgent('python-requests/2.31'), true)
  assert.equal(isHeadlessUserAgent('Mozilla/5.0 (X11) HeadlessChrome/120.0'), true)
  assert.equal(isHeadlessUserAgent(''), true)
  assert.equal(isHeadlessUserAgent('Misaeng/37 CFNetwork/3826 Darwin/25.0.0'), false)
  assert.equal(isHeadlessUserAgent('okhttp/4.12.0'), false)
  assert.equal(isHeadlessUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1'), false)
})
