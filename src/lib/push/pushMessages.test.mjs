import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { APP_LOCALES, APP_ONLY_LOCALES, LOCALES, pushLocale } from '../i18n/locales.ts'
import {
  FEED_TITLES,
  PUSH_LOCALES,
  SWITCH_NOTICE_TEXT,
  feedTitle,
  localizeFeedTitle,
  parseLocalizedText,
  pickText,
  weeklyPostingsTexts,
} from './pushTexts.ts'

/*
 * Owner 2026-12-15: every notification goes out in the member's app language (7 languages). Push / inbox texts live in
 * src/messages/{en,ko,vi}/*.json (web languages) and src/messages/app-only/{zh-Hans,zh-Hant,ja,th}.json (app-only
 * languages, loaded by messages.server.ts for push / inbox only). Every key a push uses must exist in all 7.
 */

const messagesDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'messages')

/** The subtrees push / inbox texts read (notify.server.ts build callers) */
const PUSH_PATHS = [
  'api.push',
  'api.support.push',
  'api.points.push',
  'api.familyMail.child',
  'api.familyMail.parent',
  'api.familyMail.someone',
  'api.account.deletedUser',
  'credit.ledger.reasons',
  'points.name',
  'points.reasons',
]

function webTree(locale) {
  const dir = join(messagesDir, locale)
  return Object.fromEntries(
    readdirSync(dir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => [f.slice(0, -5), JSON.parse(readFileSync(join(dir, f), 'utf8'))]),
  )
}

function treeFor(locale) {
  return APP_ONLY_LOCALES.includes(locale)
    ? JSON.parse(readFileSync(join(messagesDir, 'app-only', `${locale}.json`), 'utf8'))
    : webTree(locale)
}

function get(tree, path) {
  return path.split('.').reduce((node, key) => (node && typeof node === 'object' ? node[key] : undefined), tree)
}

function leaves(node, prefix, out = new Map()) {
  if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) leaves(v, `${prefix}.${k}`, out)
  else if (node !== undefined) out.set(prefix, node)
  return out
}

const placeholders = (text) => [...String(text).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',')

const en = webTree('en')
const enLeaves = new Map(PUSH_PATHS.flatMap((path) => [...leaves(get(en, path), path)]))

test('push locales = the 7 app languages', () => {
  assert.deepEqual([...PUSH_LOCALES].sort(), [...APP_LOCALES].sort())
  assert.equal(APP_LOCALES.length, 7)
  assert.ok(enLeaves.size > 100, `only ${enLeaves.size} push keys found in en`)
})

for (const locale of APP_LOCALES.filter((l) => l !== 'en')) {
  test(`every push key exists in ${locale} with the same placeholders`, () => {
    const tree = treeFor(locale)
    const missing = []
    const wrong = []
    for (const [key, text] of enLeaves) {
      const value = get(tree, key)
      if (typeof value !== 'string' || !value.trim()) missing.push(key)
      else if (placeholders(value) !== placeholders(text)) wrong.push(`${key}: "${value}" vs en "${text}"`)
    }
    assert.deepEqual(missing, [], `missing in ${locale}`)
    assert.deepEqual(wrong, [], `placeholders differ in ${locale}`)
  })
}

/** Data labels the API localizes for the app's language (owner 2026-12-15: company industry; companyIndustries.test.mjs) */
const API_LABEL_PATHS = ['companies.industries']

test('app-only files hold only push subtrees (no web UI texts creep in)', () => {
  for (const locale of APP_ONLY_LOCALES) {
    for (const key of leaves(treeFor(locale), '').keys()) {
      const path = key.slice(1)
      assert.ok(
        [...PUSH_PATHS, ...API_LABEL_PATHS].some((p) => path === p || path.startsWith(`${p}.`)),
        `${locale}: ${path} is not a push key — add its subtree to PUSH_PATHS (and messages.server.ts docs) or remove it`,
      )
    }
  }
})

test('pushLocale: the app language as reported, else English', () => {
  assert.equal(pushLocale('ja'), 'ja')
  assert.equal(pushLocale('zh-Hant'), 'zh-Hant')
  assert.equal(pushLocale('zh-TW'), 'zh-Hant')
  assert.equal(pushLocale('zh-Hans'), 'zh-Hans')
  assert.equal(pushLocale('th'), 'th')
  assert.equal(pushLocale('ko'), 'ko')
  assert.equal(pushLocale('vi'), 'vi')
  assert.equal(pushLocale(''), 'en')
  assert.equal(pushLocale(null), 'en')
  assert.equal(pushLocale('fr'), 'en')
  assert.ok(LOCALES.every((l) => pushLocale(l) === l))
})

test('ERP digest texts: 7 languages, or ko + en from an older ERP', () => {
  const all = parseLocalizedText(
    { ko: '오늘의 채용 소식', en: "Today's jobs", vi: 'Việc làm hôm nay', 'zh-Hans': '今日招聘', 'zh-Hant': '今日職缺', ja: '今日の求人', th: 'งานวันนี้' },
    60,
  )
  for (const locale of PUSH_LOCALES) assert.ok(pickText(all, locale))
  assert.equal(pickText(all, 'ja'), '今日の求人')

  const old = parseLocalizedText({ ko: '오늘의 채용 소식', en: "Today's jobs" }, 60)
  assert.equal(pickText(old, 'ko'), '오늘의 채용 소식')
  assert.equal(pickText(old, 'ja'), "Today's jobs")
  assert.equal(pickText(old, 'vi'), "Today's jobs")

  assert.equal(parseLocalizedText({ ja: 'x' }, 60), null)
  assert.equal(parseLocalizedText(null, 60), null)
  assert.equal(pickText(parseLocalizedText({ ko: '  a   b ' }, 60), 'th'), 'a b')
})

test('weekly postings + plan notice texts in every language', () => {
  const cases = [
    { count: 1, companies: ['Google'], firstTitle: 'SWE Intern' },
    { count: 4, companies: ['Google'], firstTitle: 'x' },
    { count: 9, companies: ['Google', 'Meta', 'Stripe', 'Apple'], firstTitle: 'x' },
  ]
  for (const input of cases) {
    const { title, body } = weeklyPostingsTexts(input)
    for (const locale of PUSH_LOCALES) {
      assert.ok(title[locale], `${locale} title`)
      assert.ok(body[locale] && !/\{\w+\}/.test(body[locale]), `${locale} body: ${body[locale]}`)
      assert.ok(body[locale].includes('Google'))
    }
  }
  assert.match(weeklyPostingsTexts(cases[2]).body.ja, /など$/)
  for (const locale of PUSH_LOCALES) assert.ok(SWITCH_NOTICE_TEXT.title[locale] && SWITCH_NOTICE_TEXT.body[locale])
})

test('feed headlines: a suggested one goes out in each member language; a custom one as written', () => {
  for (const kind of Object.keys(FEED_TITLES)) {
    for (const from of PUSH_LOCALES) {
      const localized = localizeFeedTitle(feedTitle(kind, from, 12))
      assert.ok(localized, `${kind} ${from}`)
      for (const to of PUSH_LOCALES) assert.equal(localized(to), feedTitle(kind, to, 12))
    }
  }
  assert.equal(localizeFeedTitle('📊 37명이 투표했어요')('ja'), '📊 37人が投票しました')
  assert.equal(localizeFeedTitle("🔥 Today's popular post")('zh-Hant'), '🔥 今日熱門貼文')
  assert.equal(localizeFeedTitle('🔥 오늘 꼭 봐야 할 글'), null)
})
