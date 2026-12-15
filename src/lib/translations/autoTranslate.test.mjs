// node --test src/lib/translations/autoTranslate.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  AUTO_LOCALES,
  assembleSegments,
  isAutoTranslateBoard,
  parseAnswer,
  planTranslation,
  reusableSegments,
  segmentProblem,
} from './autoTranslate.ts'

const segments = {
  title: 'Cospa Ramen',
  contentHtml: '<p>국물이 진해요 ㅋㅋ</p><p>$20 정도</p>',
  location: '36 W 26th St, New York, NY 10010',
  detail: '일식',
  'menuItems.m1.name': '돈코츠 라멘',
}

test('only food and market are translated', () => {
  assert.equal(isAutoTranslateBoard('food'), true)
  assert.equal(isAutoTranslateBoard('marketplace'), true)
  assert.equal(isAutoTranslateBoard('anonymous'), false)
})

test('new post: detect mode, all languages, address and cuisine never sent', () => {
  const plan = planTranslation({ segments, sourceLocale: 'en' })
  assert.equal(plan.detect, true)
  assert.deepEqual(plan.targets, [...AUTO_LOCALES])
  assert.deepEqual(Object.keys(plan.send).sort(), ['contentHtml', 'menuItems.m1.name', 'title'])
})

test('edit: only the changed text is sent, to the languages that need it', () => {
  const reuse = Object.fromEntries(
    AUTO_LOCALES.filter((l) => l !== 'ko').map((l) => [l, { title: `T-${l}`, 'menuItems.m1.name': `M-${l}` }]),
  )
  const plan = planTranslation({ segments, sourceLocale: 'ko', reuse })
  assert.equal(plan.detect, false)
  assert.equal(plan.targets.includes('ko'), false)
  assert.deepEqual(Object.keys(plan.send), ['contentHtml'])
})

test('up to date: nothing to do', () => {
  const plan = planTranslation({ segments, sourceLocale: 'ko', fresh: AUTO_LOCALES.filter((l) => l !== 'ko') })
  assert.deepEqual(plan.targets, [])
})

test('reusableSegments keeps only unchanged keys', () => {
  const before = { ...segments, title: 'Old title' }
  const out = reusableSegments(before, segments, { title: 'X', contentHtml: 'Y', 'menuItems.m1.name': 'Z' })
  assert.deepEqual(out, { contentHtml: 'Y', 'menuItems.m1.name': 'Z' })
})

test('segmentProblem: formatting and links must survive', () => {
  assert.equal(segmentProblem('<p>a</p><p>b</p>', '<p>a b</p>', 'contentHtml'), 'formatting changed')
  assert.equal(segmentProblem('see https://a.com', 'xem https://b.com', 'title'), 'link changed')
  assert.equal(segmentProblem('<p>a</p>', '<p>x</p>', 'contentHtml'), null)
  assert.equal(segmentProblem('a', ' ', 'title'), 'empty')
})

function answer(sourceLocale, locales, overrides = {}) {
  return JSON.stringify({
    sourceLocale,
    flag: '',
    translations: locales.map((locale) => ({
      locale,
      segments: [
        { key: 'title', text: 'Cospa Ramen' },
        { key: 'contentHtml', text: overrides[locale] ?? `<p>${locale} broth</p><p>$20</p>` },
        { key: 'menuItems.m1.name', text: `Tonkotsu (${locale})` },
      ],
    })),
  })
}

test('parseAnswer: detected source replaces the app language; broken languages are dropped', () => {
  const plan = planTranslation({ segments, sourceLocale: 'en' })
  const others = AUTO_LOCALES.filter((l) => l !== 'ko')
  const parsed = parseAnswer(answer('ko', others, { ja: '<p>ja broth $20</p>' }), plan, 'en')
  assert.equal(parsed.sourceLocale, 'ko')
  assert.equal(parsed.translations.ko, undefined)
  assert.equal(parsed.translations.ja, undefined)
  assert.deepEqual(parsed.rejected, [{ locale: 'ja', reason: 'contentHtml: formatting changed' }])
  assert.equal(parsed.translations.vi.title, 'Cospa Ramen')
})

test('parseAnswer: flagged posts get no translations', () => {
  const plan = planTranslation({ segments, sourceLocale: 'ko' })
  const parsed = parseAnswer(JSON.stringify({ sourceLocale: 'ko', flag: 'spam', translations: [] }), plan, 'ko')
  assert.equal(parsed.flag, 'spam')
  assert.deepEqual(parsed.translations, {})
})

test('assembleSegments copies address and cuisine, mixes reused and new values', () => {
  const full = assembleSegments(segments, { title: 'Cospa Ramen' }, { contentHtml: '<p>x</p><p>$20</p>', 'menuItems.m1.name': 'Tonkotsu' })
  assert.equal(full.location, segments.location)
  assert.equal(full.detail, '일식')
  assert.equal(full.title, 'Cospa Ramen')
  assert.equal(assembleSegments(segments, {}, { title: 'x' }), null)
})
