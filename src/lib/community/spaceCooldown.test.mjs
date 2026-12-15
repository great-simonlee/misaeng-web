// node --test src/lib/community/spaceCooldown.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { planSpaceChange, spaceChangeFields, spaceChangeState } from './spaceCooldown.ts'

const DAY = 86_400_000
const NOW = Date.parse('2026-12-15T12:00:00Z')

test('first pick and the same community always pass', () => {
  assert.deepEqual(planSpaceChange({ communitySpace: null }, 'vi', NOW), {
    ok: true,
    patch: { communitySpace: 'vi', communitySpaceChangedAt: NOW },
  })
  assert.deepEqual(planSpaceChange({ communitySpace: 'ko', communitySpaceChangedAt: NOW - DAY }, 'ko', NOW), {
    ok: true,
    patch: { communitySpace: 'ko' },
  })
})

test('one free change in the first 7 days, then 30 days', () => {
  const fresh = { communitySpace: 'ko', communitySpaceChangedAt: NOW - DAY, createdAt: NOW - 2 * DAY }
  const first = planSpaceChange(fresh, 'vi', NOW)
  assert.deepEqual(first, {
    ok: true,
    patch: { communitySpace: 'vi', communitySpaceChangedAt: NOW, communitySpaceFreeChangeAt: NOW },
  })
  const after = { ...fresh, ...first.patch }
  const second = planSpaceChange(after, 'ja', NOW + DAY)
  assert.deepEqual(second, { ok: false, nextChangeAt: NOW + 30 * DAY })
  assert.equal(planSpaceChange(after, 'ja', NOW + 30 * DAY).ok, true)
})

test('after the first week: 30 days from the last change or pick', () => {
  const member = { communitySpace: 'ko', communitySpaceChangedAt: NOW - 10 * DAY, createdAt: NOW - 40 * DAY }
  assert.deepEqual(planSpaceChange(member, 'vi', NOW), { ok: false, nextChangeAt: NOW + 20 * DAY })
  assert.equal(planSpaceChange({ ...member, communitySpaceChangedAt: NOW - 31 * DAY }, 'vi', NOW).ok, true)
})

test('members who picked before the rule (no timestamp) can change once, then the clock runs', () => {
  const old = { communitySpace: 'ko', createdAt: NOW - 60 * DAY }
  const plan = planSpaceChange(old, 'vi', NOW)
  assert.deepEqual(plan, { ok: true, patch: { communitySpace: 'vi', communitySpaceChangedAt: NOW } })
  assert.equal(planSpaceChange({ ...old, ...plan.patch }, 'ko', NOW + DAY).ok, false)
})

test('unknown signup time: no free change, plain 30-day rule', () => {
  assert.deepEqual(spaceChangeState({ communitySpace: 'ko', communitySpaceChangedAt: NOW - DAY }, NOW), {
    canChange: false,
    freeChange: false,
    nextChangeAt: NOW + 29 * DAY,
  })
})

test('fields for the apps', () => {
  assert.deepEqual(spaceChangeFields({ communitySpace: 'ko', communitySpaceChangedAt: NOW - DAY, createdAt: NOW - 90 * DAY }, NOW), {
    communitySpaceNextChangeAt: new Date(NOW + 29 * DAY).toISOString(),
    communitySpaceFreeChange: false,
    communitySpaceCooldownDays: 30,
  })
  assert.equal(spaceChangeFields({ communitySpace: 'ko', createdAt: NOW - DAY }, NOW).communitySpaceFreeChange, true)
  assert.equal(spaceChangeFields(null, NOW).communitySpaceNextChangeAt, null)
})

test('Super Admin changes community any time (owner 12-15)', async () => {
  const { planSpaceChange, isSpaceCooldownExempt } = await import('./spaceCooldown.ts')
  const now = Date.now()
  const current = { communitySpace: 'cn', communitySpaceChangedAt: now - 1000, communitySpaceFreeChangeAt: now - 1000, exempt: isSpaceCooldownExempt('Simon@Misaeng.com') }
  assert.equal(planSpaceChange(current, 'ja', now).ok, true)
  assert.equal(planSpaceChange({ ...current, exempt: isSpaceCooldownExempt('someone@misaeng.com') }, 'ja', now).ok, false)
})
