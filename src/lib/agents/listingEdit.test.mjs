// node --test src/lib/agents/listingEdit.test.mjs  (Node 22.18+/24 strips the .ts types)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  editChanges,
  editPayload,
  isEditableStatus,
  lockedLocationChanges,
  moveInAllowed,
  newYorkToday,
  planEditFiles,
  storedKind,
  streetKey,
  unitKey,
} from './listingEdit.ts'

const RULES = { photosMin: 4, photosMax: 12 }
const saved = {
  city: 'nyc', zip: '11101', area: 'Queens', neighborhood: 'Long Island City',
  streetAddress: '43-10 Crescent Street', unitNumber: '12A',
}

test('editable statuses: live / expired only', () => {
  assert.equal(isEditableStatus('live'), true)
  assert.equal(isEditableStatus('expired'), true)
  for (const status of ['removed', 'deleted', 'archived', null, undefined]) assert.equal(isEditableStatus(status), false)
})

test('move-in: unchanged past date is kept; a changed one must be today or later', () => {
  const today = '2026-11-28'
  assert.equal(moveInAllowed('2026-10-01', '2026-10-01', today), true)
  assert.equal(moveInAllowed('2026-10-01', '2026-10-01T00:00:00', today), true)
  assert.equal(moveInAllowed('2026-10-02', '2026-10-01', today), false)
  assert.equal(moveInAllowed('2026-11-28', '2026-10-01', today), true)
  assert.equal(moveInAllowed('2026-12-15', null, today), true)
  assert.equal(moveInAllowed('2026-11-27', null, today), false)
  assert.equal(moveInAllowed('2026-13-40', '2026-13-40', today), false)
  assert.equal(moveInAllowed('12/01/2026', null, today), false)
})

test('newYorkToday uses the New York day', () => {
  // 03:00 UTC on 11-29 is still 11-28 in New York
  assert.equal(newYorkToday(new Date('2026-11-29T03:00:00Z')), '2026-11-28')
})

test('storedKind: 0-bedroom apartment → studio, others unchanged', () => {
  assert.equal(storedKind('apartment', 0), 'studio')
  assert.equal(storedKind('apartment', 2), 'apartment')
  assert.equal(storedKind('studio', 0), 'studio')
  assert.equal(storedKind('subletRoom', 0), 'subletRoom')
})

test('street / unit keys normalise like the duplicate check', () => {
  assert.equal(streetKey('43-10 crescent st.'), streetKey('43-10 Crescent Street'))
  assert.equal(streetKey('200 East 10th Street'), '200 E 10 ST')
  assert.equal(unitKey('apt 12a'), '12A')
  assert.equal(unitKey('#PH-3'), 'PH-3')
})

test('location: same or missing values pass; another value is locked', () => {
  assert.deepEqual(lockedLocationChanges({}, saved), [])
  assert.deepEqual(
    lockedLocationChanges(
      { city: 'nyc', zip: '11101', area: 'queens', neighborhood: ' Long Island City ', streetAddress: '43-10 crescent st', unitNumber: 'apt 12a' },
      saved,
    ),
    [],
  )
  assert.deepEqual(lockedLocationChanges({ zip: null, streetAddress: '', unitNumber: '  ' }, saved), [])
  assert.deepEqual(lockedLocationChanges({ zip: '11102', unitNumber: '12B' }, saved), ['zip', 'unitNumber'])
  assert.deepEqual(lockedLocationChanges({ streetAddress: '43-12 Crescent St' }, saved), ['streetAddress'])
  // Nothing saved (older listing) → sending one is a change
  assert.deepEqual(lockedLocationChanges({ unitNumber: '3F' }, { ...saved, unitNumber: null }), ['unitNumber'])
})

const attached = [
  { path: 'u/a.jpg', role: 'photo' }, { path: 'u/a-t.jpg', role: 'thumb' },
  { path: 'u/b.jpg', role: 'photo' }, { path: 'u/b-t.jpg', role: 'thumb' },
  { path: 'u/c.jpg', role: 'photo' }, { path: 'u/c-t.jpg', role: 'thumb' },
  { path: 'u/d.jpg', role: 'photo' }, { path: 'u/d-t.jpg', role: 'thumb' },
  { path: 'u/fp.jpg', role: 'floor_plan' },
]
const pair = (name) => ({ path: `u/${name}.jpg`, thumb: `u/${name}-t.jpg` })

test('files: reorder + replace one + drop the floor plan', () => {
  const plan = planEditFiles({ photos: [pair('d'), pair('a'), pair('e'), pair('c')], floorPlan: null }, attached, RULES)
  assert.equal(plan.ok, true)
  assert.deepEqual(plan.fresh, ['u/e.jpg', 'u/e-t.jpg'])
  assert.deepEqual(plan.removed.sort(), ['u/b-t.jpg', 'u/b.jpg', 'u/fp.jpg'])
  assert.deepEqual(plan.claim.slice(0, 4), [
    { path: 'u/d.jpg', position: 0 }, { path: 'u/d-t.jpg', position: 0 },
    { path: 'u/a.jpg', position: 1 }, { path: 'u/a-t.jpg', position: 1 },
  ])
})

test('files: unchanged → nothing fresh or removed; new floor plan is fresh', () => {
  const same = planEditFiles({ photos: ['a', 'b', 'c', 'd'].map(pair), floorPlan: 'u/fp.jpg' }, attached, RULES)
  assert.deepEqual([same.fresh, same.removed], [[], []])
  assert.deepEqual(same.claim.at(-1), { path: 'u/fp.jpg', position: null })
  const plan = planEditFiles({ photos: ['a', 'b', 'c', 'd'].map(pair), floorPlan: 'u/fp2.jpg' }, attached, RULES)
  assert.deepEqual([plan.fresh, plan.removed], [['u/fp2.jpg'], ['u/fp.jpg']])
})

test('files: count, shape, duplicates and roles are refused', () => {
  assert.equal(planEditFiles({ photos: ['a', 'b', 'c'].map(pair) }, attached, RULES).code, 'PHOTO_COUNT')
  assert.equal(planEditFiles({ photos: Array.from({ length: 13 }, (_, i) => pair(`n${i}`)) }, attached, RULES).code, 'PHOTO_COUNT')
  assert.equal(planEditFiles({ photos: 'nope' }, attached, RULES).code, 'PHOTO_COUNT')
  assert.equal(planEditFiles({ photos: [pair('a'), pair('b'), pair('c'), { path: 'u/x.jpg' }] }, attached, RULES).code, 'INVALID')
  assert.equal(planEditFiles({ photos: [pair('a'), pair('a'), pair('b'), pair('c')] }, attached, RULES).code, 'INVALID')
  // an existing thumb sent as a photo
  assert.equal(planEditFiles({ photos: [{ path: 'u/a-t.jpg', thumb: 'u/z-t.jpg' }, pair('b'), pair('c'), pair('d')] }, attached, RULES).code, 'INVALID')
  // a photo sent as the floor plan
  assert.equal(planEditFiles({ photos: ['a', 'b', 'c', 'd'].map(pair), floorPlan: 'u/a.jpg' }, attached, RULES).code, 'INVALID')
  assert.equal(planEditFiles({ photos: ['a', 'b', 'c', 'd'].map(pair), floorPlan: 5 }, attached, RULES).code, 'INVALID')
})

test('editPayload: the create body shape, photos in position order with urls', () => {
  const row = {
    kind: 'studio', city: 'nyc', zip: '11101', area: 'Queens', neighborhood: 'Long Island City', beds: 0, baths: '1.0',
    rent: 3200, period: 'monthly', move_in: '2026-12-01', youtube_id: null, details_html: '<b>Sunny</b>', broker_fee: null,
    rooms: null, building: null, promotion: { leaseTerm: 12, freeMonth: 1, rentCredit: 0 },
    street_address: '43-10 Crescent St', unit_number: '12A',
  }
  const files = [
    { path: 'u/b.jpg', role: 'photo', position: 1 }, { path: 'u/b-t.jpg', role: 'thumb', position: 1 },
    { path: 'u/a.jpg', role: 'photo', position: 0 }, { path: 'u/a-t.jpg', role: 'thumb', position: 0 },
    { path: 'u/fp.jpg', role: 'floor_plan', position: null },
  ]
  const out = editPayload(row, files, (path) => `https://x/${path}`, true)
  assert.deepEqual(out.photos, [pair('a'), pair('b')])
  assert.deepEqual(out.photoUrls[0], { url: 'https://x/u/a.jpg', thumbUrl: 'https://x/u/a-t.jpg' })
  assert.equal(out.floorPlan, 'u/fp.jpg')
  assert.equal(out.floorPlanUrl, 'https://x/u/fp.jpg')
  assert.equal(out.baths, 1)
  assert.equal(out.brokerFee, 0)
  assert.equal(out.kind, 'studio')
  assert.equal(out.moveIn, '2026-12-01')
  assert.equal(out.editable, true)
  assert.equal('listingPlan' in out, false)
})

test('editChanges lists only changed fields', () => {
  assert.deepEqual(editChanges({ rent: 3000, rooms: null, kind: 'studio' }, { rent: 3200, rooms: null, kind: 'studio' }), {
    rent: { from: 3000, to: 3200 },
  })
  assert.deepEqual(editChanges({ building: { a: [1] } }, { building: { a: [1] } }), {})
})
