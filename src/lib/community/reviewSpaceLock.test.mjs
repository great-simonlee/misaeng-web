// node --test src/lib/community/reviewSpaceLock.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  effectiveReviewSpace,
  hiddenAuthorPatch,
  isOtherCommunityReview,
  isReviewSpaceLocked,
  isSpaceLockedReviewBoard,
  lockedReviewPatch,
  reviewAuthorSpace,
} from './reviewSpaceLock.ts'

const spaces = new Map([
  ['ko-author', 'ko'],
  ['vi-author', 'vi'],
  ['global-author', 'global'],
  ['unpicked', null],
])
const viewer = (over = {}) => ({ uid: 'me', space: 'ko', premium: false, authorSpaces: spaces, ...over })
const review = (over = {}) => ({ categoryId: 'job-review', authorUid: 'vi-author', ...over })

test('boards: interview/job and every status id, nothing else', () => {
  for (const id of ['job-review', 'status', 'cpt-opt', 'visa', 'green-card']) assert.equal(isSpaceLockedReviewBoard(id), true)
  for (const id of ['food', 'feed', 'anonymous', 'marketplace', 'roommate', undefined]) assert.equal(isSpaceLockedReviewBoard(id), false)
})

test('author space: stamped first, then current community, then ko', () => {
  assert.equal(reviewAuthorSpace({ authorSpace: 'th', authorUid: 'vi-author' }, spaces), 'th')
  assert.equal(reviewAuthorSpace({ authorUid: 'vi-author' }, spaces), 'vi')
  assert.equal(reviewAuthorSpace({ authorUid: 'unpicked' }, spaces), 'ko')
  assert.equal(reviewAuthorSpace({ authorUid: 'nobody' }, spaces), 'ko')
  assert.equal(reviewAuthorSpace({ authorUid: '', authorSpace: 'bogus' }, spaces), 'ko')
})

test('lock: other community locked for free viewers, own free, Premium and author always free', () => {
  assert.equal(isReviewSpaceLocked(review(), viewer()), true)
  assert.equal(isReviewSpaceLocked(review({ authorUid: 'ko-author' }), viewer()), false)
  assert.equal(isReviewSpaceLocked(review(), viewer({ premium: true })), false)
  assert.equal(isReviewSpaceLocked(review({ authorUid: 'me' }), viewer()), false)
  assert.equal(isReviewSpaceLocked(review({ categoryId: 'food' }), viewer()), false)
  assert.equal(isReviewSpaceLocked(review({ categoryId: 'status' }), viewer({ space: 'vi' })), false)
  assert.equal(isReviewSpaceLocked(review(), null), false)
})

test('global follows the same rule; guests are ko', () => {
  assert.equal(isReviewSpaceLocked(review({ authorUid: 'global-author' }), viewer({ space: 'global' })), false)
  assert.equal(isReviewSpaceLocked(review({ authorUid: 'ko-author' }), viewer({ space: 'global' })), true)
  assert.equal(isReviewSpaceLocked(review({ authorUid: 'global-author' }), viewer({ uid: null })), true)
  assert.equal(isReviewSpaceLocked(review({ authorUid: 'ko-author' }), viewer({ uid: null })), false)
})

test('same phone: the earliest-created account decides', () => {
  const peers = [
    { uid: 'me', createdAt: 2000, space: 'vi' },
    { uid: 'first', createdAt: 1000, space: 'ko' },
  ]
  assert.equal(effectiveReviewSpace('vi', 'me', peers), 'ko')
  // I am the first account: my own community
  assert.equal(effectiveReviewSpace('ko', 'first', peers), 'ko')
  // unknown creation time never wins over a known one
  assert.equal(effectiveReviewSpace('vi', 'me', [{ uid: 'me', createdAt: 2000, space: 'vi' }, { uid: 'x', createdAt: null, space: 'ko' }]), 'vi')
  // first account never picked a community → ko
  assert.equal(effectiveReviewSpace('vi', 'me', [{ uid: 'me', createdAt: 2000, space: 'vi' }, { uid: 'x', createdAt: 1, space: null }]), 'ko')
  assert.equal(effectiveReviewSpace('vi', 'me', []), 'vi')
  assert.equal(effectiveReviewSpace('ko', null, peers), 'ko')
})

test('locked patch: no body, notes, tips or author; dates and a short result stay', () => {
  const patch = lockedReviewPatch({
    jobReviewTimeline: [
      { id: 's1', date: '2026-08-01', stageLabel: 'OA', platform: 'LinkedIn', stageReviewHtml: '<p>secret</p>', outcome: 'Pass' },
      { id: 's2', date: '2026-09-01', stageLabel: 'Final', outcome: 'They told me on a long call that I got it, so happy' },
    ],
    cptOptTimeline: [{ id: 'c1', date: '2026-01-02', prepared: 'I-20', stageReviewHtml: 'x' }],
  })
  assert.equal(patch.contentHtml, '')
  assert.equal(patch.description, '')
  assert.equal(patch.jobReviewTips, null)
  assert.equal(patch.authorUid, '')
  assert.equal(patch.authorNickname, null)
  assert.equal(patch.authorSchoolName, null)
  assert.equal(patch.premiumLocked, true)
  assert.equal(patch.lockReason, 'premium')
  assert.deepEqual(patch.jobReviewTimeline.map((s) => [s.id, s.date, s.stageLabel, s.platform, s.stageReviewHtml, s.outcome]), [
    ['s1', '2026-08-01', '', '', '', 'Pass'],
    ['s2', '2026-09-01', '', '', '', ''],
  ])
  assert.deepEqual(patch.cptOptTimeline[0], {
    id: 'c1', date: '2026-01-02', stageLabel: '', prepared: '', submitted: '', resultReceived: '', nextStep: '', stageReviewHtml: '',
  })
  assert.ok(!JSON.stringify(patch).includes('secret'))
})

test('other community: author + coffee chat hidden for Premium too, questions stay (owner 12-15)', () => {
  assert.equal(isOtherCommunityReview(review(), viewer({ premium: true })), true)
  assert.equal(isOtherCommunityReview(review(), viewer()), true)
  assert.equal(isOtherCommunityReview(review({ authorUid: 'ko-author' }), viewer({ premium: true })), false)
  assert.equal(isOtherCommunityReview(review({ authorUid: 'me' }), viewer({ space: 'vi' })), false)
  assert.equal(isOtherCommunityReview(review(), null), false)
  assert.equal(isOtherCommunityReview({ categoryId: 'food', authorUid: 'vi-author' }, viewer()), false)
  const patch = hiddenAuthorPatch()
  assert.equal(patch.authorNickname, null)
  assert.equal(patch.authorUid, '')
  assert.equal(patch.authorSchoolId, null)
  assert.equal(patch.authorWorkplaceVerified, false)
  assert.equal(patch.jobReviewCoffeeChatOpen, false)
  assert.equal(patch.sharedFeedPostId, null)
  assert.equal('jobReviewQuestionsOpen' in patch, false)
  // stamped authorSpace wins over the author's current community (the author switched to ko after writing in vi)
  assert.equal(
    isOtherCommunityReview(review({ authorUid: 'ko-author', authorSpace: 'vi' }), viewer({ premium: true })),
    true,
  )
})
