// node --test src/lib/protect/personalInfo.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { findPersonalInfo, findPersonalInfoInText, personalInfoKinds } from './personalInfo.ts'

const kinds = (text, scope = 'review') => personalInfoKinds(findPersonalInfoInText(text, scope))

test('phones: US, KR, international — dates, prices, years, ids pass', () => {
  assert.deepEqual(kinds('Call me at (212) 555-1234'), ['phone'])
  assert.deepEqual(kinds('연락처 010-1234-5678 로 주세요'), ['phone'])
  assert.deepEqual(kinds('01012345678'), ['phone'])
  assert.deepEqual(kinds('+82 10 1234 5678'), ['phone'])
  assert.deepEqual(kinds('212.555.1234'), ['phone'])
  assert.deepEqual(kinds('면접 2026-01-29 ~ 2026-02-03, 연봉 $120,000, req 1234567890123'), [])
  assert.deepEqual(kinds('2026.1.29 – 2026.2.3 · 10011'), [])
  assert.deepEqual(kinds('010-****-5678 로 마스킹'), [])
  assert.deepEqual(kinds('https://example.com/jobs/2125551234'), [])
  assert.deepEqual(kinds('예약은 (212) 555-1234', 'food'), [])
  assert.deepEqual(kinds('Text me 212-555-1234', 'market'), ['phone'])
})

test('emails (and obfuscated), Misaeng addresses allowed', () => {
  assert.deepEqual(kinds('recruiter: jane.doe@goldman.com'), ['email'])
  assert.deepEqual(kinds('jane [at] gmail [dot] com'), ['email'])
  assert.deepEqual(kinds('문의는 info@misaeng.com'), [])
})

test('SSN / 주민번호', () => {
  assert.deepEqual(kinds('SSN 123-45-6789'), ['ssn'])
  assert.deepEqual(kinds('900101-1234567'), ['ssn'])
})

test('home addresses with a unit; office addresses and food/market places pass', () => {
  assert.deepEqual(kinds('She lives at 123 Main St Apt 4B'), ['address'])
  assert.deepEqual(kinds('45-12 Union St #3F'), ['address'])
  assert.deepEqual(kinds('래미안 101동 1203호'), ['address'])
  assert.deepEqual(kinds('Onsite at 200 West St, NYC'), [])
  assert.deepEqual(kinds('123 Main St Apt 4B pickup', 'market'), [])
})

test('names next to interview roles (reviews / Q&A / comments only)', () => {
  assert.deepEqual(kinds('My interviewer was John Smith from the desk'), ['name'])
  assert.deepEqual(kinds('interviewed by Jane Doe'), ['name'])
  assert.deepEqual(kinds('Mr. Kim asked about my resume'), ['name'])
  assert.deepEqual(kinds('면접관 김철수 님이 질문했어요'), ['name'])
  assert.deepEqual(kinds('김철수 팀장이 들어왔어요'), ['name'])
  assert.deepEqual(kinds('박지영님께서 연락 주셨어요'), ['name'])
  // not names
  assert.deepEqual(kinds('The interviewer was Korean and very kind'), [])
  assert.deepEqual(kinds('Hiring manager asked about Python'), [])
  assert.deepEqual(kinds('interviewer was Senior Manager on Zoom'), [])
  assert.deepEqual(kinds('이번 면접관은 정말 친절했어요'), [])
  assert.deepEqual(kinds('담당자 연락이 없었어요'), [])
  assert.deepEqual(kinds('팀장 면접을 봤어요'), [])
  assert.deepEqual(kinds('최종 면접관 한명이었고 실무진 면접관 두명'), [])
  assert.deepEqual(kinds('김OO 팀장, Mr. K'), [])
  assert.deepEqual(kinds('면접관 김철수', 'food'), [])
})

test('findPersonalInfo walks nested values and masks samples', () => {
  const hits = findPersonalInfo('review', 'title', '<p>hello</p>', [{ stageReviewHtml: '<p>call 212-555-1234</p>' }], { tips: 'a@b.co' })
  assert.deepEqual(personalInfoKinds(hits), ['phone', 'email'])
  assert.ok(hits.every((hit) => !hit.sample.includes('555-1234')))
})
