import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { COMPANY_INDUSTRIES } from './company.ts'

/*
 * Owner 2026-12-15: the company industry ("테크" under Google) must follow the app language. /api/companies localizes
 * industryLabel / industries from `companies.industries.<code>` (listIndustriesFor), so every code needs a name in
 * all 7 languages: src/messages/{ko,en,vi}/companies.json and src/messages/app-only/{zh-Hans,zh-Hant,ja,th}.json.
 */
const messagesDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'messages')
const read = (path) => JSON.parse(readFileSync(join(messagesDir, path), 'utf8'))

const sources = {
  ko: () => read('ko/companies.json').industries,
  en: () => read('en/companies.json').industries,
  vi: () => read('vi/companies.json').industries,
  'zh-Hans': () => read('app-only/zh-Hans.json').companies?.industries,
  'zh-Hant': () => read('app-only/zh-Hant.json').companies?.industries,
  ja: () => read('app-only/ja.json').companies?.industries,
  th: () => read('app-only/th.json').companies?.industries,
}

for (const [locale, load] of Object.entries(sources)) {
  test(`every company industry has a ${locale} name`, () => {
    const names = load() ?? {}
    for (const code of COMPANY_INDUSTRIES) {
      assert.equal(typeof names[code], 'string', `${locale}: companies.industries.${code} missing`)
      assert.ok(names[code].trim(), `${locale}: companies.industries.${code} empty`)
      if (locale !== 'ko') assert.doesNotMatch(names[code], /[가-힣]/, `${locale}: ${code} is still Korean`)
    }
  })
}
