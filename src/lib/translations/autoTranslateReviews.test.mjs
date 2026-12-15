// node --test src/lib/translations/autoTranslateReviews.test.mjs — interview / visa reviews in the auto translation (owner 12-15)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assembleSegments, isAutoTranslateBoard, planTranslation, userPrompt } from './autoTranslate.ts'

test('review boards are translated automatically, other boards are not', () => {
  for (const board of ['food', 'marketplace', 'job-review', 'status', 'cpt-opt', 'visa', 'green-card']) {
    assert.equal(isAutoTranslateBoard(board), true, board)
  }
  for (const board of ['feed', 'anonymous', 'roommate']) assert.equal(isAutoTranslateBoard(board), false, board)
})

test('company, role and industry are copied; stage notes and tips are sent', () => {
  const segments = {
    title: 'Google SWE 인턴 후기',
    location: 'Google',
    detail: 'Software Engineer Intern',
    jobReviewIndustry: 'tech',
    jobReviewTips: 'LeetCode 많이 풀기',
    'jobReviewTimeline.s1.stageLabel': 'OA',
    'jobReviewTimeline.s1.stageReviewHtml': '<p>두 문제</p>',
  }
  const plan = planTranslation({ segments, sourceLocale: 'ko' })
  assert.deepEqual(Object.keys(plan.send).sort(), [
    'jobReviewTimeline.s1.stageLabel',
    'jobReviewTimeline.s1.stageReviewHtml',
    'jobReviewTips',
    'title',
  ])
  const answered = { title: 'Google SWE intern review', jobReviewTips: 'Do lots of LeetCode', 'jobReviewTimeline.s1.stageLabel': 'OA', 'jobReviewTimeline.s1.stageReviewHtml': '<p>Two problems</p>' }
  const full = assembleSegments(segments, undefined, answered)
  assert.equal(full.location, 'Google')
  assert.equal(full.detail, 'Software Engineer Intern')
  assert.equal(full.jobReviewIndustry, 'tech')
  assert.ok(userPrompt(plan, { board: 'job-review', sourceLocale: 'ko' }).includes('interview / job hunting review'))
  assert.ok(userPrompt(plan, { board: 'cpt-opt', sourceLocale: 'ko' }).includes('visa / immigration status review'))
})
