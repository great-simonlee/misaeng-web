// node --test src/lib/housing/roommateFilter.test.mjs  (Node 22.18+/24 strips the .ts types)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hasWaitingRoommates, readRoommatesParam, roommatesParam, waitingRoommateCounts } from './roommateFilter.ts'

const listing = (id, waitingRoommateCount, area = 'Midtown') => ({ id, area, unit: { waitingRoommateCount } })

test('only listings with at least one waiting roommate match', () => {
  assert.equal(hasWaitingRoommates(listing('a', 2)), true)
  assert.equal(hasWaitingRoommates(listing('b', 1)), true)
  assert.equal(hasWaitingRoommates(listing('c', 0)), false)
  assert.equal(hasWaitingRoommates(listing('d', undefined)), false)
  assert.equal(hasWaitingRoommates(listing('e', null)), false)
  assert.equal(hasWaitingRoommates(listing('f', Number.NaN)), false)
  assert.equal(hasWaitingRoommates({ unit: {} }), false)
})

test('roommates=1 is the only on value, and off adds no param', () => {
  assert.equal(readRoommatesParam(new URLSearchParams('roommates=1')), true)
  assert.equal(readRoommatesParam(new URLSearchParams('roommates=0')), false)
  assert.equal(readRoommatesParam(new URLSearchParams('roommates=true')), false)
  assert.equal(readRoommatesParam(new URLSearchParams('')), false)
  assert.deepEqual(roommatesParam(true), { roommates: '1' })
  assert.deepEqual(roommatesParam(false), {})
  assert.equal(readRoommatesParam(new URLSearchParams(roommatesParam(true))), true)
})

test('chip counts: city total and what the other filters leave', () => {
  const open = [listing('a', 2, 'Midtown'), listing('b', 0, 'Midtown'), listing('c', 1, 'Brooklyn'), listing('d', 3, 'Midtown')]
  assert.deepEqual(waitingRoommateCounts(open, () => true), { total: 3, matching: 3 })
  assert.deepEqual(waitingRoommateCounts(open, (l) => l.area === 'Brooklyn'), { total: 3, matching: 1 })
  assert.deepEqual(waitingRoommateCounts([listing('x', 0)], () => true), { total: 0, matching: 0 })
})
