// node --test src/lib/analytics/communities.test.mjs  (Node 22.18+/24 strips the .ts types)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ANALYTICS_SPACES,
  addDay,
  buildSpaceCards,
  describeEvent,
  eventDetail,
  eventRef,
  firstLine,
  groupActivity,
  itemKey,
  joinParts,
  matchesFilter,
  parseSpaceFilter,
} from './communities.ts'

test('parseSpaceFilter: known spaces, anything else is all', () => {
  assert.equal(parseSpaceFilter('vi'), 'vi')
  assert.equal(parseSpaceFilter(' GLOBAL '), 'global')
  assert.equal(parseSpaceFilter('kr'), 'all')
  assert.equal(parseSpaceFilter(null), 'all')
  assert.deepEqual([...ANALYTICS_SPACES], ['ko', 'vi', 'cn', 'tw', 'ja', 'th', 'global'])
})

test('buildSpaceCards: every space, window sums, levels on the last day, retention average, prev window', () => {
  const today = '2026-12-15'
  const metrics = []
  for (let i = 0; i < 14; i++) {
    const day = addDay(today, -i)
    metrics.push({ day, space: 'vi', metric: 'comments', value: 1 })
    metrics.push({ day, space: 'vi', metric: 'dau', value: 10 + i })
  }
  metrics.push({ day: today, space: 'vi', metric: 'wau', value: 40 })
  metrics.push({ day: today, space: 'vi', metric: 'mau', value: 100 })
  metrics.push({ day: addDay(today, -1), space: 'vi', metric: 'd7_retention', value: '0.2' })
  metrics.push({ day: addDay(today, -2), space: 'vi', metric: 'd7_retention', value: 0.4 })
  const cards = buildSpaceCards({
    today,
    days: 7,
    members: [{ space: 'vi', members: 50, unpicked: 0, verified: 20, new_1d: 1, new_7d: 5, new_30d: 9 }],
    premium: [{ space: 'vi', paid: 3, any: 7 }],
    metrics,
  })
  assert.equal(cards.length, 7)
  const vi = cards.find((c) => c.space === 'vi')
  assert.equal(vi.members, 50)
  assert.equal(vi.verifiedRate, 0.4)
  assert.equal(vi.premiumPaid, 3)
  assert.equal(vi.newMembers.d7, 5)
  assert.equal(vi.kpis.dau, 10)
  assert.equal(vi.kpis.wau, 40)
  assert.equal(vi.kpis.comments, 7)
  assert.equal(vi.prev.comments, 7)
  assert.equal(vi.prev.dau, 17)
  assert.equal(vi.kpis.d7_retention, 0.3)
  assert.equal(vi.kpis.d1_retention, null)
  assert.equal(vi.kpis.stickiness, 0.1)
  assert.equal(vi.series.length, 30)
  assert.equal(vi.series.at(-1).day, today)
  const ja = cards.find((c) => c.space === 'ja')
  assert.equal(ja.members, 0)
  assert.equal(ja.verifiedRate, null)
})

test('buildSpaceCards: a level missing today falls back to yesterday', () => {
  const cards = buildSpaceCards({
    today: '2026-12-15',
    days: 7,
    members: [],
    premium: [],
    metrics: [{ day: '2026-12-14', space: 'ko', metric: 'wau', value: 12 }],
  })
  assert.equal(cards[0].kpis.wau, 12)
})

test('eventRef: ids from the tracked props', () => {
  assert.deepEqual(eventRef('post_viewed', { post_id: 'h1', post_type: 'housing' }), { kind: 'housing', id: 'h1', postType: 'housing' })
  assert.deepEqual(eventRef('post_viewed', { post_id: 'p1', post_type: 'food' }), { kind: 'post', id: 'p1', postType: 'food' })
  assert.deepEqual(eventRef('post_viewed', { post_id: 'n1', post_type: 'visa_news' }), { kind: 'visa_news', id: 'n1', postType: 'visa_news' })
  assert.deepEqual(eventRef('listing_inquiry_sent', { listing_id: 'm1', listing_type: 'market' }), { kind: 'post', id: 'm1', postType: 'market' })
  assert.deepEqual(eventRef('listing_inquiry_sent', { listing_id: 'agent-x', listing_type: 'housing' }), { kind: 'housing', id: 'agent-x', postType: 'housing' })
  assert.deepEqual(eventRef('job_apply_clicked', { job_id: 'j1' }), { kind: 'job', id: 'j1' })
  assert.deepEqual(eventRef('company_viewed', { company_id: 'google' }), { kind: 'company', id: 'google' })
  assert.deepEqual(eventRef('comment_created', { post_id: 'c1' }), { kind: 'post', id: 'c1' })
  assert.equal(eventRef('screen_viewed', { screen: 'tab_home' }), null)
  assert.equal(eventRef('post_viewed', {}), null)
  assert.equal(itemKey({ kind: 'job', id: 'j1' }), 'job:j1')
})

test('describeEvent / eventDetail: readable English', () => {
  assert.deepEqual(describeEvent('post_viewed', { post_type: 'housing' }), { kind: 'view', label: 'Viewed housing listing' })
  assert.deepEqual(describeEvent('post_viewed', { post_type: 'food' }), { kind: 'view', label: 'Viewed food spot' })
  assert.equal(describeEvent('job_apply_clicked', {}).kind, 'action')
  assert.equal(describeEvent('screen_viewed', {}).kind, 'screen')
  assert.equal(describeEvent('app_opened', { source: 'push' }).label, 'Opened the app from a push')
  assert.equal(describeEvent('something_new', {}).label, 'something_new')
  assert.equal(eventDetail('search_performed', { query: 'LIC studio', board: 'housing', result_count: 0 }), '“LIC studio” · housing · 0 results')
  assert.equal(eventDetail('post_viewed', { from: 'feed' }), 'from feed')
  assert.equal(eventDetail('post_viewed', {}), null)
})

test('matchesFilter', () => {
  assert.equal(matchesFilter('view', 'views'), true)
  assert.equal(matchesFilter('action', 'views'), false)
  assert.equal(matchesFilter('screen', 'screens'), true)
  assert.equal(matchesFilter('action', 'actions'), true)
  assert.equal(matchesFilter('other', 'all'), true)
})

test('groupActivity: New York days, sessions by id or 30-minute gap, titles attached, newest first', () => {
  const titles = new Map([['housing:h1', { title: '43-10 Crescent St #5A', subtitle: '1B1B · $3,100/mo', type: 'housing' }]])
  const rows = [
    // 2026-12-15 10:00 NY (15:00Z), session s2
    { ts: '2026-12-15T15:00:00.000Z', event: 'post_viewed', platform: 'ios', screen: 'housing_detail', session_id: 's2', props: { post_id: 'h1', post_type: 'housing', dwell_ms: 84000 }, signed_in: true },
    { ts: '2026-12-15T14:59:00.000Z', event: 'screen_viewed', platform: 'ios', screen: 'tab_housing', session_id: 's2', props: { screen: 'tab_housing' }, signed_in: true },
    // 2026-12-15 00:30 NY = 05:30Z (still the 15th in NY), session s1
    { ts: '2026-12-15T05:30:00.000Z', event: 'app_opened', platform: 'ios', screen: null, session_id: 's1', props: { source: 'direct' }, signed_in: true },
    // 2026-12-14 23:50 NY = 04:50Z on the 15th UTC → NY day 14, web without session ids, 2 visits (gap > 30 min)
    { ts: '2026-12-15T04:50:00.000Z', event: 'screen_viewed', platform: 'web', screen: '/nyc/housing', session_id: null, props: { screen: '/nyc/housing' }, signed_in: false },
    { ts: '2026-12-15T03:00:00.000Z', event: 'screen_viewed', platform: 'web', screen: '/', session_id: null, props: { screen: '/' }, signed_in: false },
  ]
  const days = groupActivity(rows, titles)
  assert.deepEqual(days.map((d) => d.day), ['2026-12-15', '2026-12-14'])
  assert.deepEqual(days[0].sessions.map((s) => s.id), ['s2', 's1'])
  const view = days[0].sessions[0].events[0]
  assert.equal(view.label, 'Viewed housing listing')
  assert.equal(view.item.title, '43-10 Crescent St #5A')
  assert.equal(view.item.type, 'housing')
  assert.equal(view.dwellMs, 84000)
  assert.equal(days[0].sessions[0].events[1].screen, 'tab_housing')
  assert.equal(days[1].sessions.length, 2)
  assert.equal(days[1].events, 2)

  const viewsOnly = groupActivity(rows, titles, 'views')
  assert.equal(viewsOnly.length, 1)
  assert.equal(viewsOnly[0].sessions[0].events.length, 1)
})

test('firstLine / joinParts', () => {
  assert.equal(firstLine('', '<p>Hello <b>there</b></p><p>second</p>'), 'Hello there')
  assert.equal(firstLine(null, '   ', 'x'.repeat(100)).length, 80)
  assert.equal(firstLine(null, undefined), null)
  assert.equal(joinParts('a', null, '', 'b', 0), 'a · b · 0')
})
