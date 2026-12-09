// node --test src/lib/housing/unitFeatures.test.mjs  (Node 22.18+/24 strips the .ts types)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getListingDerivedPerks, getUnitLaundry, housingMatchesPerk } from './listing.ts'

const listing = (features) => ({
  property: { amenities: [], appliances: [], includedUtility: [], partWall: [] },
  unit: { features, rooms: [], promotions: [] },
  promotions: [],
})

test('getUnitLaundry: washerDryer alone when washer / dryer are absent (as before)', () => {
  assert.equal(getUnitLaundry({ washerDryer: true, outdoor: 'none', flexWall: 'inherit' }), 'both')
  assert.equal(getUnitLaundry({ washerDryer: false, outdoor: 'none', flexWall: 'inherit' }), 'none')
})

test('getUnitLaundry: washer / dryer separately when known', () => {
  const base = { outdoor: 'none', flexWall: 'inherit' }
  assert.equal(getUnitLaundry({ ...base, washerDryer: true, washer: true, dryer: true }), 'both')
  assert.equal(getUnitLaundry({ ...base, washerDryer: false, washer: true, dryer: false }), 'washer')
  assert.equal(getUnitLaundry({ ...base, washerDryer: false, washer: false, dryer: true }), 'dryer')
  assert.equal(getUnitLaundry({ ...base, washerDryer: false, washer: false, dryer: false }), 'none')
})

test('perks: generic outdoor counts as private outdoor; W/D filter needs both', () => {
  const washerOnly = listing({ washerDryer: false, washer: true, dryer: false, outdoor: 'outdoor', flexWall: 'inherit' })
  const perks = getListingDerivedPerks(washerOnly)
  assert.ok(perks.includes('terrace'))
  assert.ok(!perks.includes('washer-dryer'))
  assert.equal(housingMatchesPerk(washerOnly, 'washer-dryer'), false)
  const both = listing({ washerDryer: true, washer: true, dryer: true, outdoor: 'none', flexWall: 'inherit' })
  assert.equal(housingMatchesPerk(both, 'washer-dryer'), true)
  assert.ok(!getListingDerivedPerks(both).includes('terrace'))
})
