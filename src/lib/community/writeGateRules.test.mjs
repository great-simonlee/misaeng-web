// node --test src/lib/community/writeGateRules.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  canActAsMember,
  canComment,
  canWriteOnBoard,
  canWritePosts,
  isProfessionalAccount,
  isWorkplaceUnverifiedProfessional,
  isWriteHeldForApproval,
} from './writeGateRules.ts'
import { anonBadgeKindFor } from './heldPosts.ts'

const professional = { occupationType: 'professional', workplaceStatus: 'none' }
const professionalPending = { occupationType: 'professional', workplaceStatus: 'pending' }
const professionalRejected = { occupationType: 'professional', workplaceStatus: 'rejected' }
const professionalApproved = { occupationType: 'professional', workplaceStatus: 'approved' }
const student = { occupationType: 'student', workplaceStatus: 'none' }
const studentVerified = { occupationType: 'student', schoolEmailVerified: true }
const studentPending = { occupationType: 'student', workplaceStatus: 'pending' }
const parent = { accountType: 'parent', occupationType: 'professional' }

test('professional (직장인) accounts write and comment without workplace verification (owner 12-24)', () => {
  for (const profile of [professional, professionalPending, professionalRejected, professionalApproved]) {
    assert.equal(isProfessionalAccount(profile), true)
    assert.equal(canActAsMember(profile), true)
    assert.equal(canWritePosts(profile), true)
    assert.equal(canComment(profile), true)
    assert.equal(canWriteOnBoard(profile, 'feed'), true)
    assert.equal(canWriteOnBoard(profile, 'marketplace'), true)
    // never held: the post is public right away (with the 직장 미인증 mark)
    assert.equal(isWriteHeldForApproval(profile), false)
  }
})

test('the 직장 미인증 mark: professional and not approved (none / pending / rejected)', () => {
  assert.equal(isWorkplaceUnverifiedProfessional(professional), true)
  assert.equal(isWorkplaceUnverifiedProfessional(professionalPending), true)
  assert.equal(isWorkplaceUnverifiedProfessional(professionalRejected), true)
  assert.equal(isWorkplaceUnverifiedProfessional(professionalApproved), false)
  assert.equal(isWorkplaceUnverifiedProfessional(student), false)
  assert.equal(isWorkplaceUnverifiedProfessional(null), false)
})

test('students keep the old rules', () => {
  assert.equal(canWritePosts(student), false)
  assert.equal(canComment(student), false)
  assert.equal(canActAsMember(student), false)
  assert.equal(canWritePosts(studentVerified), true)
  assert.equal(canComment(studentVerified), true)
  // workplace pending student: held posts, no comments (as before)
  assert.equal(canWritePosts(studentPending), true)
  assert.equal(isWriteHeldForApproval(studentPending), true)
  assert.equal(canComment(studentPending), false)
  // other / unset occupation: unchanged
  assert.equal(canWritePosts({ occupationType: 'other' }), false)
  assert.equal(canWritePosts(null), false)
})

test('parents stay parents even with occupation professional', () => {
  assert.equal(isProfessionalAccount(parent), false)
  assert.equal(isWorkplaceUnverifiedProfessional(parent), false)
  assert.equal(canWriteOnBoard(parent, 'anonymous'), true)
  assert.equal(canWriteOnBoard(parent, 'feed'), false)
})

test('anonymous badge kind: unverified professional → professional (직장 미인증), never 직장인 인증', () => {
  assert.equal(anonBadgeKindFor(professional), 'professional')
  assert.equal(anonBadgeKindFor(professionalPending), 'professional')
  assert.equal(anonBadgeKindFor(professionalApproved), 'workplace')
  assert.equal(anonBadgeKindFor({ ...professional, schoolEmailVerified: true }), 'student')
  // a held post (student, workplace pending) is only published after approval → workplace, as before
  assert.equal(anonBadgeKindFor(studentPending), 'workplace')
  assert.equal(anonBadgeKindFor(student), null)
})

test('학교 미인증 mark (owner 12-24): student without a verified school — badge only, write rules unchanged', async () => {
  const { isSchoolUnverifiedStudent, isStudentAccount } = await import('./writeGateRules.ts')
  assert.equal(isSchoolUnverifiedStudent(student), true)
  assert.equal(isSchoolUnverifiedStudent(studentPending), true)
  assert.equal(isSchoolUnverifiedStudent(studentVerified), false)
  assert.equal(isSchoolUnverifiedStudent(professional), false)
  assert.equal(isSchoolUnverifiedStudent({ accountType: 'parent', occupationType: 'student' }), false)
  assert.equal(isStudentAccount(studentVerified), true)
  // still blocked from writing, as before
  assert.equal(canWritePosts(student), false)
  assert.equal(canComment(student), false)
})
