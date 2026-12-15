import { test } from 'node:test'
import assert from 'node:assert/strict'

import { ORG_INTRO_SLUGS, hasOrgIntro, orgIntroFor } from './orgIntros.ts'

const LOCALES = ['ko', 'en', 'vi', 'zh-Hans', 'zh-Hant', 'ja', 'th']

test('every organization has every field in all 7 locales', () => {
  for (const slug of ORG_INTRO_SLUGS) {
    for (const locale of LOCALES) {
      const intro = orgIntroFor(slug, locale, 3)
      assert.ok(intro, `${slug} ${locale}`)
      assert.ok(intro.about.length > 20, `${slug} ${locale} about`)
      assert.ok(intro.headquarters, `${slug} ${locale} hq`)
      assert.ok(intro.visa, `${slug} ${locale} visa`)
    }
  }
})

test('picks the request locale, falls back to English, and counts other postings', () => {
  assert.match(orgIntroFor('un', 'ko', 0).about, /국제기구/)
  assert.equal(orgIntroFor('un', 'fr', 0).about, orgIntroFor('un', 'en', 0).about)
  assert.equal(orgIntroFor('UN', 'en', 4).otherPostings, 4)
  assert.equal(orgIntroFor('un', 'en', -2).otherPostings, 0)
  assert.match(orgIntroFor('undp', 'en', 0).visa, /G-4/)
  assert.doesNotMatch(orgIntroFor('gggi', 'en', 0).visa, /G-4/)
})

test('unknown companies have no intro', () => {
  assert.equal(orgIntroFor('google', 'en', 1), null)
  assert.equal(hasOrgIntro('google'), false)
  assert.equal(hasOrgIntro('green-climate-fund'), true)
})
