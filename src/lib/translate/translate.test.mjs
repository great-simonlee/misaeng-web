// node --test src/lib/translate/translate.test.mjs  (Node 22.18+/24 strips the .ts types)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  LruCache,
  SlidingWindowLimiter,
  TRANSLATE_DEFAULT_MODEL,
  TRANSLATE_GLOBAL_PER_HOUR,
  TRANSLATE_HOUR_MS,
  TRANSLATE_PER_MEMBER_PER_HOUR,
  TRANSLATE_PER_MEMBER_PER_MINUTE,
  isMessageId,
  isTranslateKind,
  isTranslateTarget,
  messageCacheKey,
  isUsableStopReason,
  translateCacheKey,
  translateSystemPrompt,
} from './translate.ts'

test('accepts only the seven app languages', () => {
  for (const t of ['ko', 'en', 'vi', 'zh-Hans', 'zh-Hant', 'ja', 'th']) assert.equal(isTranslateTarget(t), true, t)
  for (const t of ['zh', 'KO', '', null, 'fr']) assert.equal(isTranslateTarget(t), false, String(t))
})

test('system prompt names the target language and the keep-as-is rules', () => {
  const prompt = translateSystemPrompt('zh-Hant')
  assert.match(prompt, /Traditional Chinese/)
  assert.match(prompt, /H-1B/)
  assert.match(prompt, /Output only the translation/)
  assert.match(translateSystemPrompt('vi'), /Vietnamese/)
  assert.match(translateSystemPrompt('th'), /Thai/)
})

test('cache key is sha256 of target + text and differs per target', () => {
  const a = translateCacheKey('ko', 'hello')
  assert.match(a, /^[0-9a-f]{64}$/)
  assert.equal(a, translateCacheKey('ko', 'hello'))
  assert.notEqual(a, translateCacheKey('ja', 'hello'))
  assert.notEqual(translateCacheKey('k', 'ohello'), translateCacheKey('ko', 'hello'))
})

test('LRU evicts the least recently used entry', () => {
  const lru = new LruCache(2)
  lru.set('a', 1)
  lru.set('b', 2)
  assert.equal(lru.get('a'), 1) // a is now most recent
  lru.set('c', 3)
  assert.equal(lru.get('b'), undefined)
  assert.equal(lru.get('a'), 1)
  assert.equal(lru.get('c'), 3)
  assert.equal(lru.size, 2)
})

test('limiter allows max hits per window per key', () => {
  const limiter = new SlidingWindowLimiter(2, 1000)
  assert.equal(limiter.hit('u', 0), true)
  assert.equal(limiter.hit('u', 10), true)
  assert.equal(limiter.hit('u', 20), false)
  assert.equal(limiter.hit('other', 20), true)
  assert.equal(limiter.hit('u', 1001), true)
})

test('max_tokens and refusal are not usable translations', () => {
  assert.equal(isUsableStopReason('end_turn'), true)
  assert.equal(isUsableStopReason(undefined), true)
  assert.equal(isUsableStopReason('max_tokens'), false)
  assert.equal(isUsableStopReason('refusal'), false)
})

test('Haiku by default; burst guards are 10/min and 100/h per member, 500/h for everyone', () => {
  assert.equal(TRANSLATE_DEFAULT_MODEL, 'claude-haiku-5-5')
  assert.equal(TRANSLATE_PER_MEMBER_PER_MINUTE, 10)
  assert.equal(TRANSLATE_PER_MEMBER_PER_HOUR, 100)
  assert.equal(TRANSLATE_GLOBAL_PER_HOUR, 500)
  const everyone = new SlidingWindowLimiter(TRANSLATE_GLOBAL_PER_HOUR, TRANSLATE_HOUR_MS)
  for (let i = 0; i < 500; i++) assert.equal(everyone.hit('all', i), true)
  assert.equal(everyone.hit('all', 600), false)
  assert.equal(everyone.hit('all', TRANSLATE_HOUR_MS + 600), true)
})

test('requests name a chat kind and a uuid message id', () => {
  assert.equal(isTranslateKind('support'), true)
  assert.equal(isTranslateKind('market'), true)
  for (const k of ['text', '', null, 'Support']) assert.equal(isTranslateKind(k), false, String(k))
  assert.equal(isMessageId('3f2b8c1e-1a2b-4c3d-9e8f-0a1b2c3d4e5f'), true)
  for (const id of ['1', "x' or 1=1", null, '3f2b8c1e-1a2b-4c3d-9e8f-0a1b2c3d4e5f&x=1']) assert.equal(isMessageId(id), false, String(id))
  assert.equal(
    messageCacheKey('support', '3F2B8C1E-1A2B-4C3D-9E8F-0A1B2C3D4E5F', 'ko'),
    messageCacheKey('support', '3f2b8c1e-1a2b-4c3d-9e8f-0a1b2c3d4e5f', 'ko'),
  )
  assert.notEqual(messageCacheKey('support', 'a', 'ko'), messageCacheKey('market', 'a', 'ko'))
})
