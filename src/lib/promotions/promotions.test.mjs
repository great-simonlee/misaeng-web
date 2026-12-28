// node --test src/lib/promotions/promotions.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_PROMOTIONS, isOwnPagePath, normalizePromotions, promotionCacheSeconds, PROMOTION_LOCALES, runningPromotions } from './promotions.ts'

const start = '2027-02-10T05:00:00Z'
const end = '2027-02-20T04:59:59Z'
const inside = Date.parse('2027-02-15T12:00:00Z')
const raw = (patch = {}) => ({
  id: 'feb', enabled: true, startsAt: start, endsAt: end, places: ['app_paywall', 'web_hub'], icon: 'gift', link: '/premium',
  line: { en: { text: 'Line', reward: 'Reward' }, ko: { text: '문구', reward: '혜택' } },
  banner: { en: { badge: 'B', title: 'T', body: 'Body', button: 'Go' } },
  ...patch,
})
const list = (...items) => normalizePromotions({ promotions: items })
const running = (patch, locale = 'en', now = inside) => runningPromotions(list(raw(patch)), locale, now)

test('shown from the start to the end, both included', () => {
  for (const [now, count] of [[Date.parse(start) - 1, 0], [Date.parse(start), 1], [Date.parse(end), 1], [Date.parse(end) + 1, 0]])
    assert.equal(running({}, 'en', now).length, count)
})

test('off means off; only `true` is on', () => {
  for (const enabled of [false, undefined, 'true', 1]) assert.equal(running({ enabled }).length, 0)
})

test('a missing language reads English; line and banner fall back on their own', () => {
  const [ko] = running({}, 'ko')
  assert.equal(ko.line.text, '문구')
  assert.equal(ko.banner.title, 'T')
  assert.equal(running({}, 'th')[0].line.text, 'Line')
})

test('half a text set never mixes languages', () => {
  assert.deepEqual(running({ line: { en: { text: 'Line', reward: 'Reward' }, ko: { text: '문구' } } }, 'ko')[0].line, { text: 'Line', reward: 'Reward' })
})

test('a place without its texts is not sent; none left → not sent at all', () => {
  assert.deepEqual(running({ banner: {} })[0].places, ['app_paywall'])
  assert.equal(running({ banner: {}, line: {} }).length, 0)
})

test('bad entries are dropped, the good ones stay', () => {
  const bad = [null, 'x', raw({ id: 'Bad Id' }), raw({ startsAt: 'soon' }), raw({ endsAt: start }), raw({ places: ['moon'] }), raw({ places: undefined }), raw({ link: 'https://evil.example' })]
  assert.deepEqual(list(...bad, raw()).map((item) => item.id), ['feb'])
  for (const file of [null, [], 'x', {}, { promotions: {} }]) assert.equal(normalizePromotions(file), null)
})

test('markup is not shown', () => {
  assert.equal(running({ places: ['app_paywall'], line: { en: { text: '<b>Hi</b>', reward: 'R' } } }).length, 0)
})

test('links stay on our own site', () => {
  for (const ok of ['/premium', '/job-review', '/premium/redeem']) assert.equal(isOwnPagePath(ok), true)
  for (const no of ['', '/', '//evil.example', 'https://a.b', '/\\evil', '/a?b=c', '/../x', 'javascript:alert(1)', null]) assert.equal(isOwnPagePath(no), false)
})

test('the reply says nothing about later promotions or the schedule', () => {
  assert.deepEqual(Object.keys(running({})[0]).sort(), ['banner', 'endsAt', 'icon', 'id', 'line', 'link', 'places'])
})

test('a CDN copy never outlives the next start or end', () => {
  const items = list(raw())
  assert.equal(promotionCacheSeconds(items, inside), 60)
  assert.equal(promotionCacheSeconds(items, Date.parse(end) - 5000), 5)
  assert.equal(promotionCacheSeconds(items, Date.parse(start) - 20_000), 20)
  assert.equal(promotionCacheSeconds([], inside), 60)
})

test('the built-in offer: every place, all app languages, over at midnight New York on Jan 31', () => {
  const lastMinute = Date.parse('2027-01-31T23:59:30-05:00')
  for (const locale of PROMOTION_LOCALES) {
    const [item] = runningPromotions(DEFAULT_PROMOTIONS, locale, lastMinute)
    assert.deepEqual(item.places, ['app_paywall', 'web_hub', 'web_premium'])
    assert.equal(item.line, DEFAULT_PROMOTIONS[0].line[locale])
  }
  assert.equal(runningPromotions(DEFAULT_PROMOTIONS, 'ko', Date.parse('2027-02-01T00:00:00-05:00')).length, 0)
})
