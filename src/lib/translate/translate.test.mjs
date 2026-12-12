// node --test src/lib/translate/translate.test.mjs  (Node 22.18+/24 strips the .ts types)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  LruCache,
  SlidingWindowLimiter,
  isTranslateTarget,
  translateCacheKey,
  translateSystemPrompt,
} from './translate.ts'

test('accepts only the six app languages', () => {
  for (const t of ['ko', 'en', 'vi', 'zh-Hans', 'zh-Hant', 'ja']) assert.equal(isTranslateTarget(t), true, t)
  for (const t of ['zh', 'KO', '', null, 'fr']) assert.equal(isTranslateTarget(t), false, String(t))
})

test('system prompt names the target language and the keep-as-is rules', () => {
  const prompt = translateSystemPrompt('zh-Hant')
  assert.match(prompt, /Traditional Chinese/)
  assert.match(prompt, /H-1B/)
  assert.match(prompt, /Output only the translation/)
  assert.match(translateSystemPrompt('vi'), /Vietnamese/)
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
