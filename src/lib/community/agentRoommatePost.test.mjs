// node --test src/lib/community/agentRoommatePost.test.mjs  (Node 22.18+/24 strips the .ts types)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  AGENT_POST_LOCALES,
  agentRoommateDescription,
  agentRoommateListingHref,
  buildAgentRoommatePostTexts,
  introFor,
} from './agentRoommatePost.ts'

const PROFILE = {
  type: 'student',
  school: 'New York University',
  field: null,
  gender: 'female',
  country: 'KR',
  mbti: 'INFP',
  intro: '안녕하세요, 조용하고 깔끔한 편이에요.',
  introTranslations: { en: 'Hi, I am quiet and tidy.', vi: 'Chào, mình khá yên tĩnh và gọn gàng.', ja: 'こんにちは、静かできれい好きです。' },
}
const LISTINGS = [
  { id: 'erp_p1_u1', title: 'The Eugene', area: 'Midtown West', unitNumber: '12B', roomType: 'master-w-bath', image: 'https://x/a.jpg' },
  { id: 'erp_p2_u9', title: 'Sky', area: 'Hudson Yards', unitNumber: null, roomType: 'regular-bedroom', image: null },
]
const href = (l) => agentRoommateListingHref('https://misaeng.com', 'nyc', l.id)
const build = (over = {}) => buildAgentRoommatePostTexts({ profile: PROFILE, listings: LISTINGS, agentName: 'Simon Lee', listingHref: href, ...over })

test('title + body in all 7 app languages, title names the building', () => {
  const texts = build()
  assert.deepEqual(Object.keys(texts).sort(), [...AGENT_POST_LOCALES].sort())
  assert.equal(texts.en.title, 'Looking for a roommate · The Eugene +1 more')
  assert.equal(texts.ko.title, '함께 살 룸메이트 찾아요 · The Eugene 외 1곳')
  for (const locale of AGENT_POST_LOCALES) {
    assert.ok(texts[locale].title.includes('The Eugene'), locale)
    assert.ok(texts[locale].contentHtml.includes('Simon Lee'), locale)
    assert.ok(texts[locale].contentHtml.includes('https://misaeng.com/nyc/housing/erp_p1_u1'), locale)
  }
})

test('profile lines + intro: own language → English → as written', () => {
  assert.equal(introFor(PROFILE, 'vi'), 'Chào, mình khá yên tĩnh và gọn gàng.')
  assert.equal(introFor(PROFILE, 'th'), 'Hi, I am quiet and tidy.')
  assert.equal(introFor({ intro: '원문', introTranslations: {} }, 'ja'), '원문')
  const html = build().en.contentHtml
  for (const part of ['Student · Female', 'New York University', 'South Korea', 'INFP', 'quiet and tidy', 'The Eugene #12B', 'Leave a comment']) {
    assert.ok(html.includes(part), part)
  }
  assert.ok(build().ja.contentHtml.includes('こんにちは'))
  assert.ok(agentRoommateDescription(html).length <= 240)
})

test('no client name / contact, no new markup; the intro cannot inject HTML', () => {
  for (const locale of AGENT_POST_LOCALES) {
    const html = build()[locale].contentHtml
    assert.ok(!/<!--|data-|<script/i.test(html), locale)
    assert.ok(!/jane|646|@/i.test(html.replace(/https:\/\/[^"]+/g, '')), locale)
  }
  const evil = build({ profile: { ...PROFILE, intro: '<script>x</script>', introTranslations: {} } }).en.contentHtml
  assert.ok(!evil.includes('<script>'))
})

test('no agent name → the generic agent line', () => {
  assert.ok(build({ agentName: '' }).en.contentHtml.includes('Posted by a licensed real estate agent'))
})
