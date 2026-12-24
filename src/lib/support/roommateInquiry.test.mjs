// node --test src/lib/support/roommateInquiry.test.mjs  (Node 22.18+/24 strips the .ts types)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { flagEmoji, resolveRoommateRef, roommateInfoLine, roommatePushLine, roommateSummary } from './roommateInquiry.ts'

const ROOMMATES = [
  { id: 'rm_aaaaaaaaaaaaaaaa', type: 'student', school: 'New York University', field: null, gender: 'female', country: 'KR', mbti: 'INFP', roomType: 'master-w-bath' },
  { id: 'rm_bbbbbbbbbbbbbbbb', type: 'professional', school: null, field: 'finance', gender: 'male', country: null, mbti: null, roomType: 'other' },
]

test('flag emoji from ISO code', () => {
  assert.equal(flagEmoji('KR'), '🇰🇷')
  assert.equal(flagEmoji('vn'), '🇻🇳')
  assert.equal(flagEmoji('Korea'), '')
  assert.equal(flagEmoji(null), '')
})

test('picked roommate → public profile + English summary', () => {
  const ref = resolveRoommateRef('rm_aaaaaaaaaaaaaaaa', ROOMMATES)
  assert.equal(ref.found, true)
  assert.equal(ref.school, 'New York University')
  assert.equal(ref.summary, '🇰🇷 South Korea · Female · Student · New York University · INFP · wants Master bedroom (private bath)')
  assert.match(roommateInfoLine(ref), /^🧑‍🤝‍🧑 Wants to live with a waiting roommate: 🇰🇷 South Korea .* \(rm_aaaaaaaaaaaaaaaa\)$/)
  assert.match(roommatePushLine(ref), /^Waiting roommate: 🇰🇷 South Korea · Female/)
})

test('professional without country', () => {
  const ref = resolveRoommateRef('rm_bbbbbbbbbbbbbbbb', ROOMMATES)
  assert.equal(ref.summary, 'Male · Professional · Finance · wants Other room')
})

test('unknown id (client moved on) keeps the id only', () => {
  const ref = resolveRoommateRef('rm_cccccccccccccccc', ROOMMATES)
  assert.equal(ref.found, false)
  assert.equal(ref.summary, '')
  assert.match(roommateInfoLine(ref), /rm_cccccccccccccccc; no longer listed/)
  assert.equal(resolveRoommateRef('rm_x', null).found, false)
})

test('summary skips what is unknown', () => {
  assert.equal(roommateSummary({ type: null, school: null, field: null, gender: null, country: null, mbti: null, roomType: null }), '')
})
