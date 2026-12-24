// node --test src/lib/housing/waitingRoommates.test.mjs  (Node 22.18+/24 strips the .ts types)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isSafeListingId, parseStoredWaitingRoommates, pickIntro, waitingRoommatesResult } from './waitingRoommates.ts'

const RAW = {
  listingId: 'abc123',
  updatedAt: '2026-12-23T10:00:00Z',
  roommates: [
    {
      id: 'r_9f2c', type: 'student', school: 'NYU', gender: 'female', country: 'kr', roomType: 'master-w-bath', mbti: 'infp',
      since: '2026-12-01', intro: '안녕하세요, 조용한 편이에요.',
      introTranslations: { en: 'Hi, I am quiet.', vi: 'Chào, mình khá yên tĩnh.', 'zh-CN': '你好，我很安静。' },
      // never published, must never come out
      name: 'Jane Kim', phone: '6465550123', email: 'jane@x.com', notes: 'VIP',
    },
    { id: 'r_77aa', type: 'professional', field: 'Tech', gender: 'male', country: 'Vietnam', mbti: 'XYZW', intro: 'Software engineer.' },
    { id: 'r_77aa', type: 'student', intro: 'duplicate id dropped' },
    { type: 'student', intro: 'no id dropped' },
  ],
}
const load = async () => parseStoredWaitingRoommates(RAW, 'abc123')

test('logged out → 401, nothing loaded', async () => {
  let loaded = false
  const result = await waitingRoommatesResult({ uid: null, listingId: 'abc123', locale: 'ko', load: async () => { loaded = true; return null } })
  assert.equal(result.status, 401)
  assert.equal(result.body.code, 'LOGIN_REQUIRED')
  assert.equal(loaded, false)
  assert.equal((await waitingRoommatesResult({ uid: '', listingId: 'abc123', locale: 'ko', load })).status, 401)
})

test('signed in → roommates in the member language, private fields never included', async () => {
  const result = await waitingRoommatesResult({ uid: 'u1', listingId: 'abc123', locale: 'vi', load })
  assert.equal(result.status, 200)
  assert.equal(result.body.count, 2)
  const [first, second] = result.body.roommates
  assert.equal(first.intro, 'Chào, mình khá yên tĩnh.')
  assert.equal(first.translated, true)
  assert.equal(first.country, 'KR')
  assert.equal(second.country, null) // not an ISO code
  assert.equal(second.field, 'Tech')
  assert.equal(second.type, 'professional')
  assert.equal(first.mbti, 'INFP') // upper-cased
  assert.equal(second.mbti, null) // not one of the 16 types
  for (const key of ['name', 'phone', 'email', 'notes', 'introTranslations']) assert.equal(key in first, false, key)
})

test('intro fallback: member language → English → original; zh-Hans reads zh-CN', () => {
  const r = parseStoredWaitingRoommates(RAW, 'abc123').roommates[0]
  assert.deepEqual(pickIntro(r, 'ja'), { intro: 'Hi, I am quiet.', translated: true })
  assert.deepEqual(pickIntro(r, 'zh-Hans'), { intro: '你好，我很安静。', translated: true })
  assert.deepEqual(pickIntro({ intro: 'Only original', introTranslations: {} }, 'ko'), { intro: 'Only original', translated: false })
  // a "translation" identical to the original is not marked translated
  assert.deepEqual(pickIntro({ intro: 'Same', introTranslations: { en: 'Same' } }, 'en'), { intro: 'Same', translated: false })
})

test('ids: path tricks rejected (400), agent listings never read', async () => {
  assert.equal(isSafeListingId('../secret'), false)
  assert.equal(isSafeListingId('a/b'), false)
  assert.equal((await waitingRoommatesResult({ uid: 'u1', listingId: '../x', locale: 'en', load })).status, 400)
  let loaded = false
  const agent = await waitingRoommatesResult({ uid: 'u1', listingId: 'agent-1f2e', locale: 'en', load: async () => { loaded = true; return null } })
  assert.equal(agent.status, 200)
  assert.equal(agent.body.count, 0)
  assert.equal(loaded, false)
})

test('no object → empty list; garbage → empty list', async () => {
  const none = await waitingRoommatesResult({ uid: 'u1', listingId: 'x1', locale: 'en', load: async () => null })
  assert.deepEqual(none.body.roommates, [])
  assert.equal(parseStoredWaitingRoommates('nope', 'x1'), null)
  assert.deepEqual(parseStoredWaitingRoommates({ roommates: 'nope' }, 'x1').roommates, [])
})
