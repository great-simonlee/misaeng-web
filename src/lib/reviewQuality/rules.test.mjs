import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  checkReviewQuality,
  concreteSignals,
  hasConcreteElement,
  isDuplicateText,
  isFillerText,
  meaningfulLength,
  reviewQualityProblems,
  specificityScore,
} from './rules.ts'

const goodNote =
  '1차는 리크루터와 30분 화상 통화였어요. 지원 동기와 이전 인턴 경험을 물어봤고, 마지막에 비자 스폰서 여부도 확인했어요.'
const goodTips = '회사 10-K를 미리 읽고 가면 질문에 답하기 훨씬 쉬워요. STAR 형식으로 연습하세요.'

test('meaningful length ignores whitespace, emoji, long runs and repeated sentences', () => {
  assert.equal(meaningfulLength('  a b c  '), 3)
  assert.equal(meaningfulLength('좋아요 😀😀😀'), 3)
  assert.equal(meaningfulLength('ㅋㅋㅋㅋㅋㅋㅋㅋ'), 2)
  const sentence = '면접 분위기는 편했어요.'
  assert.equal(meaningfulLength(`${sentence} ${sentence} ${sentence}`), meaningfulLength(sentence))
})

test('filler answers in 7 languages', () => {
  for (const text of ['없어요', '없어용!!', 'N/A', 'none.', 'không có', '没有', 'なし', '特になし', 'ไม่มี', 'ㅋㅋㅋㅋㅋ', 'aaaaaaaaaaaa',
    '좋아요좋아요좋아요좋아요', 'asdfasdfasdf', '없어요 없어요 정말 없어요', '..........']) {
    assert.equal(isFillerText(text), true, text)
  }
  for (const text of [goodNote, goodTips, 'Two rounds on Zoom, 45 minutes each.', 'Phỏng vấn qua video 30 phút với 2 người.']) {
    assert.equal(isFillerText(text), false, text)
  }
})

test('duplicate text across fields', () => {
  assert.equal(isDuplicateText(goodNote, goodNote), true)
  assert.equal(isDuplicateText(goodNote, `${goodNote} 끝.`), true)
  assert.equal(isDuplicateText(goodNote, goodTips), false)
  assert.equal(isDuplicateText('짧음', '짧음'), false)
})

test('concrete elements', () => {
  assert.equal(concreteSignals('They asked "why this team?"').question, true)
  assert.equal(concreteSignals('Video call on Zoom').format, true)
  assert.equal(concreteSignals('45 minutes with 2 interviewers').durationOrCount, true)
  assert.equal(concreteSignals('面试官问了我项目经历').question, true)
  assert.equal(concreteSignals('オンラインで面接').format, true)
  assert.equal(concreteSignals('สัมภาษณ์ 30 นาที').durationOrCount, true)
  assert.equal(hasConcreteElement('job-review', '분위기가 좋았고 다들 친절했어요'), false)
  assert.equal(hasConcreteElement('status', 'I-765 접수 후 3주 만에 승인됐어요'), true)
  assert.equal(hasConcreteElement('status', '생각보다 순조롭게 진행됐어요'), false)
})

test('job review: every stage ≥ 50, advice ≥ 30, one concrete element', () => {
  assert.equal(checkReviewQuality({ board: 'job-review', stageNotes: [goodNote], tips: goodTips }), null)
  assert.deepEqual(checkReviewQuality({ board: 'job-review', stageNotes: ['짧았어요'], tips: goodTips }), {
    code: 'REVIEW_TOO_SHORT', field: 'stage', stage: 0, min: 50, count: 4,
  })
  assert.equal(checkReviewQuality({ board: 'job-review', stageNotes: [goodNote], tips: '없어요' }).code, 'REVIEW_FILLER')
  assert.equal(checkReviewQuality({ board: 'job-review', stageNotes: [goodNote, goodNote], tips: goodTips }).code, 'REVIEW_DUPLICATE_TEXT')
  const vague = '면접은 전반적으로 무난했고 면접관 분들이 친절하셔서 긴장이 금방 풀렸어요. 회사 분위기도 좋아 보였고 다시 지원하고 싶어요.'
  const problems = reviewQualityProblems({ board: 'job-review', stageNotes: [vague], tips: '너무 긴장하지 말고 편하게 마음먹고 가시면 충분히 잘하실 수 있을 거예요. 회사 홈페이지는 꼭 읽어 보세요!' })
  assert.deepEqual(problems.map((p) => p.code), ['REVIEW_NOT_CONCRETE'])
})

test('status review: advice ≥ 50, optional notes ≥ 20 when written', () => {
  const tips = 'OPT는 졸업 90일 전부터 신청 가능해요. I-765와 I-20 사본, 여권 사진 2장을 준비했고 3주 만에 승인 메일을 받았어요.'
  assert.equal(checkReviewQuality({ board: 'status', stageNotes: ['', ''], tips }), null)
  assert.equal(checkReviewQuality({ board: 'status', stageNotes: ['빨랐음'], tips }).code, 'REVIEW_TOO_SHORT')
  assert.equal(checkReviewQuality({ board: 'status', stageNotes: [], tips: '없음' }).code, 'REVIEW_FILLER')
})

test('specificity meter counts concrete signals', () => {
  const low = specificityScore({ board: 'job-review', stageNotes: ['좋았어요'], tips: '' })
  const high = specificityScore({ board: 'job-review', stageNotes: [goodNote], tips: `${goodTips} 리트코드 미디엄 50문제를 풀었어요.` })
  assert.equal(low, 0)
  assert.ok(high >= 4, String(high))
})
