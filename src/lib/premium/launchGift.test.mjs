// node --test src/lib/premium/launchGift.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { approvedWorkplaceByLaunchEnd, launchOfferOpen, workplaceSubmittedAt } from './launchGift.ts'

const uid = '3f0c8a52-1111-4222-8333-944455566677'
const jan31 = Date.parse('2027-01-31T23:30:00-05:00')
const feb1 = Date.parse('2027-02-01T00:00:00-05:00')
const feb4 = Date.parse('2027-02-04T10:00:00-05:00')
const approved = (sent, reviewed) => ({
  uid,
  workplaceStatus: 'approved',
  workplaceRequestId: `${uid}-${sent}`,
  workplaceReviewedAt: reviewed,
})

test('the offer closes at midnight New York time', () => {
  assert.equal(launchOfferOpen(jan31), true)
  assert.equal(launchOfferOpen(feb1), false)
})

test('sent by Jan 31, approved in February: keeps the gift', () => {
  assert.equal(approvedWorkplaceByLaunchEnd(approved(jan31, feb4)), true)
})

test('sent in February: no gift', () => {
  assert.equal(approvedWorkplaceByLaunchEnd(approved(feb1, feb4)), false)
})

test('sent in time but not approved: no gift', () => {
  for (const workplaceStatus of ['pending', 'rejected', 'none'])
    assert.equal(approvedWorkplaceByLaunchEnd({ ...approved(jan31, null), workplaceStatus }), false)
})

test('no send time (ERP-made id): the approval time decides, as before', () => {
  const erp = { uid, workplaceStatus: 'approved', workplaceRequestId: '0b7e1f7c-aaaa-4bbb-8ccc-123456789012' }
  assert.equal(workplaceSubmittedAt(erp), null)
  assert.equal(approvedWorkplaceByLaunchEnd({ ...erp, workplaceReviewedAt: jan31 }), true)
  assert.equal(approvedWorkplaceByLaunchEnd({ ...erp, workplaceReviewedAt: feb4 }), false)
  assert.equal(approvedWorkplaceByLaunchEnd({ ...erp, workplaceReviewedAt: null }), true)
})
