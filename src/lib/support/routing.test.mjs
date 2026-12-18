// node --test src/lib/support/routing.test.mjs  (Node 22.18+/24 strips the .ts types)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildSpaceContact,
  buildStaffCard,
  escalationStep,
  isSpaceAssignee,
  parseSpaceAssignees,
  parseStaffRoles,
  spaceAssigneeFor,
  staffFirstName,
  staffSenderName,
} from './routing.ts'
import { licenseTypeLabel } from '../agents/licenseLabel.ts'

const settings = { 'housing.space_assignees': { vi: ' Mimi@Misaeng.com ', ko: '' } }

test('community assignee by space', () => {
  assert.equal(spaceAssigneeFor(settings, 'vi'), 'mimi@misaeng.com')
  assert.equal(spaceAssigneeFor(settings, 'ko'), null)
  assert.equal(spaceAssigneeFor(settings, 'ja'), null)
  assert.equal(spaceAssigneeFor(settings, null), null)
  assert.equal(spaceAssigneeFor({}, 'vi'), null)
  assert.equal(spaceAssigneeFor({ 'housing.space_assignees': ['x'] }, 'vi'), null)
})

test('is a community assignee', () => {
  assert.equal(isSpaceAssignee(settings, 'MIMI@misaeng.com'), true)
  assert.equal(isSpaceAssignee(settings, 'simon@misaeng.com'), false)
  assert.equal(isSpaceAssignee(settings, null), false)
})

test('settings are cleaned', () => {
  assert.deepEqual(parseSpaceAssignees({ VI: 'a@b.com', th: 'nope', cn: null }), { vi: 'a@b.com' })
  assert.deepEqual(parseSpaceAssignees(null), {})
  assert.deepEqual(
    parseStaffRoles({
      'Mimi@Misaeng.com': { title: '  Sales   Assistant ', licensedAgent: 'Simon@Misaeng.com' },
      'x@y.com': { title: '', licensedAgent: '' },
      bad: { title: 'X' },
    }),
    { 'mimi@misaeng.com': { title: 'Sales Assistant', licensedAgent: 'simon@misaeng.com' } },
  )
  assert.deepEqual(parseStaffRoles('x'), {})
})

test('escalation: community owner goes to the final contact at 1h', () => {
  assert.equal(escalationStep({ level: 0, firstDue: true, secondDue: false, communityAssignee: true }), 'space_1h')
  assert.equal(escalationStep({ level: 0, firstDue: true, secondDue: false, communityAssignee: false }), 'next_1h')
  assert.equal(escalationStep({ level: 0, firstDue: false, secondDue: false, communityAssignee: true }), null)
  assert.equal(escalationStep({ level: 1, firstDue: true, secondDue: false, communityAssignee: false }), null)
  assert.equal(escalationStep({ level: 1, firstDue: true, secondDue: true, communityAssignee: false }), 'final_2h')
  assert.equal(escalationStep({ level: 2, firstDue: true, secondDue: true, communityAssignee: true }), null)
})

test('license labels', () => {
  assert.equal(licenseTypeLabel('salesperson'), 'Licensed Real Estate Salesperson')
  assert.equal(licenseTypeLabel('associate_broker'), 'Licensed Associate Real Estate Broker')
  assert.equal(licenseTypeLabel('broker'), 'Licensed Real Estate Broker')
})

test('staff sender name', () => {
  assert.equal(staffSenderName('mimi Nguyen', 'mimi@misaeng.com', 'misaeng'), 'Mimi · Misaeng')
  assert.equal(staffSenderName(null, 'simon@misaeng.com', 'ellieo'), 'Simon · Ellieo')
})

test('staff card', () => {
  const agent = { displayName: 'Seunghoon (Simon) Lee', licenseType: 'associate_broker', brokerage: 'Fact Real Estate', phone: '(646) 988-9601', email: 'simon@factrealestate.com' }
  const role = { title: 'Sales Assistant', licensedAgent: 'simon@misaeng.com' }
  assert.deepEqual(buildStaffCard({ name: 'Mimi · Misaeng', avatar: null, role, agent, licenseLabel: licenseTypeLabel }), {
    name: 'Mimi · Misaeng',
    title: 'Sales Assistant',
    avatar: null,
    licensedAgent: {
      name: 'Seunghoon (Simon) Lee',
      licenseType: 'Licensed Associate Real Estate Broker',
      brokerage: 'Fact Real Estate',
      phone: '(646) 988-9601',
      email: 'simon@factrealestate.com',
    },
  })
  // no role → no title, no agent
  assert.deepEqual(buildStaffCard({ name: 'Simon · Misaeng', avatar: 'https://x/y.jpg', role: null, agent, licenseLabel: licenseTypeLabel }), {
    name: 'Simon · Misaeng',
    title: null,
    avatar: 'https://x/y.jpg',
    licensedAgent: null,
  })
  // agent without an approved license → title only
  assert.equal(buildStaffCard({ name: 'Mimi', avatar: null, role, agent: null, licenseLabel: licenseTypeLabel }).licensedAgent, null)
})

test('staff first name', () => {
  assert.equal(staffFirstName('mimi Nguyen', 'mimi@misaeng.com'), 'Mimi')
  assert.equal(staffFirstName('', 'simon@misaeng.com'), 'Simon')
})

test('space contact', () => {
  const role = { title: 'Sales Assistant', licensedAgent: 'simon@misaeng.com' }
  const staff = { display_name: 'Mimi Nguyen', active: true }
  const base = { assignee: 'Mimi@misaeng.com', staff, role, avatar: null, agentBusinessEmail: 'Simon@FactRealEstate.com' }
  assert.deepEqual(buildSpaceContact(base), {
    name: 'Mimi',
    title: 'Sales Assistant',
    avatar: null,
    licensedAgentEmail: 'simon@misaeng.com',
    licensedAgentEmails: ['simon@misaeng.com', 'simon@factrealestate.com'],
  })
  // no approved license found → the sign-in email alone
  assert.deepEqual(buildSpaceContact({ ...base, agentBusinessEmail: null })?.licensedAgentEmails, ['simon@misaeng.com'])
  // inactive, no role, no title, no agent, nobody → null
  assert.equal(buildSpaceContact({ ...base, staff: { ...staff, active: false } }), null)
  assert.equal(buildSpaceContact({ ...base, staff: null }), null)
  assert.equal(buildSpaceContact({ ...base, role: null }), null)
  assert.equal(buildSpaceContact({ ...base, role: { title: '', licensedAgent: 'simon@misaeng.com' } }), null)
  assert.equal(buildSpaceContact({ ...base, role: { title: 'Sales Assistant', licensedAgent: '' } }), null)
  assert.equal(buildSpaceContact({ ...base, assignee: null }), null)
})
