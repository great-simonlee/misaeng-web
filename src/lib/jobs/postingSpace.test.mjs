// node --test src/lib/jobs/postingSpace.test.mjs  (Node 22.18+/24 strips the .ts types)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { forCommunitySpace, isPostingVisibleInSpace, regionCountry } from './postingSpace.ts'

test('regionCountry: countries with their own space', () => {
  assert.equal(regionCountry('Seoul'), 'KR')
  assert.equal(regionCountry('Seoul, South Korea'), 'KR')
  assert.equal(regionCountry('Incheon (Songdo), South Korea'), 'KR')
  assert.equal(regionCountry('Songdo'), 'KR')
  assert.equal(regionCountry('Tokyo, Japan'), 'JP')
  assert.equal(regionCountry('Ho Chi Minh City, Vietnam'), 'VN')
  assert.equal(regionCountry('Hanoi'), 'VN')
  assert.equal(regionCountry('Bangkok, Thailand'), 'TH')
  assert.equal(regionCountry('Shanghai, China'), 'CN')
  assert.equal(regionCountry('Hong Kong SAR'), 'CN')
  assert.equal(regionCountry('Taipei, Taiwan, Republic of China'), 'TW')
  assert.equal(regionCountry('Hsinchu'), 'TW')
})

test('regionCountry: US and other countries are null', () => {
  for (const label of [
    'New York, NY',
    'Washington, DC',
    'Seattle, WA',
    'London, United Kingdom',
    'Geneva',
    'Remote',
    '',
    null,
  ]) {
    assert.equal(regionCountry(label), null, String(label))
  }
})

test('visibility per space', () => {
  const seoul = { regions: ['Seoul'] }
  const tokyo = { regions: ['Tokyo, Japan'] }
  const taipei = { regions: ['Taipei, Taiwan'] }
  const shanghai = { regions: ['Shanghai, China'] }
  const ny = { regions: ['New York, NY'] }
  const mixed = { regions: ['Seoul', 'New York, NY'] }
  const none = { regions: [] }
  assert.ok(isPostingVisibleInSpace(seoul, 'ko'))
  assert.ok(!isPostingVisibleInSpace(seoul, 'vi'))
  assert.ok(!isPostingVisibleInSpace(seoul, 'cn'))
  assert.ok(isPostingVisibleInSpace(seoul, 'global'))
  assert.ok(isPostingVisibleInSpace(tokyo, 'ja') && !isPostingVisibleInSpace(tokyo, 'ko'))
  for (const p of [taipei, shanghai]) {
    assert.ok(
      isPostingVisibleInSpace(p, 'cn') &&
        isPostingVisibleInSpace(p, 'tw') &&
        isPostingVisibleInSpace(p, 'global')
    )
    assert.ok(!isPostingVisibleInSpace(p, 'ko') && !isPostingVisibleInSpace(p, 'th'))
  }
  for (const space of ['ko', 'vi', 'cn', 'tw', 'ja', 'th', 'global']) {
    assert.ok(isPostingVisibleInSpace(ny, space))
    assert.ok(isPostingVisibleInSpace(mixed, space))
    assert.ok(isPostingVisibleInSpace(none, space))
  }
  assert.deepEqual(forCommunitySpace([seoul, ny, tokyo], 'vi'), [ny])
})

test('postingCountries for the country filter', async () => {
  const { postingCountries, regionIsoCountry } = await import('./postingSpace.ts')
  assert.deepEqual(
    postingCountries(['New York, NY', 'Seoul', 'London, United Kingdom', 'Remote']),
    ['US', 'KR', 'GB']
  )
  assert.equal(regionIsoCountry('Singapore'), 'SG')
  assert.equal(regionIsoCountry('Cambridge, MA'), 'US')
  assert.equal(regionIsoCountry('Cambridge, United Kingdom'), 'GB')
  assert.equal(regionIsoCountry('Toronto, Ontario, Canada'), 'CA')
  assert.equal(regionIsoCountry('Hong Kong'), 'CN')
  assert.equal(regionIsoCountry('Geneva'), 'CH')
  assert.equal(regionIsoCountry('Austin, TX'), 'US')
  assert.equal(regionIsoCountry('Washington, DC'), 'US')
  assert.equal(regionIsoCountry('Remote'), null)
})

test('covered countries only (owner 2026-12-15): same rule as ellieo-erp util/postingCountries.mjs', async () => {
  const { isPostingCountryCovered, placeCountry, postingFilterCountries, regionIsoCountry } =
    await import('./postingSpace.ts')
  // newly recognised covered countries
  const covered = {
    Singapore: 'SG',
    'Manila, Philippines': 'PH',
    'Makati City': 'PH',
    Taguig: 'PH',
    'Cebu City': 'PH',
    'Dublin, Ireland': 'IE',
    'London, England': 'GB',
    Edinburgh: 'GB',
    'Paris, France': 'FR',
    'Munich, Germany': 'DE',
    Frankfurt: 'DE',
    'Hong Kong, Hong Kong': 'CN',
  }
  for (const [label, code] of Object.entries(covered))
    assert.equal(regionIsoCountry(label), code, label)
  // US labels the old rule missed, and US places sharing a foreign name
  for (const label of [
    'Mississippi',
    'Louisiana',
    'Arkansas',
    'Central, US',
    'Dublin, CA',
    'Paris, TX',
    'Albuquerque, New Mexico',
  ]) {
    assert.equal(placeCountry(label), 'US', label)
  }
  // other countries are recognised, so they can be hidden
  const other = {
    'Cairo, Egypt': 'EG',
    'Panama City, Panama': 'PA',
    'Santiago, Chile': 'CL',
    'Bucharest, Romania': 'RO',
    Tirana: 'AL',
  }
  for (const [label, code] of Object.entries(other))
    assert.equal(regionIsoCountry(label), code, label)

  assert.ok(isPostingCountryCovered(['New York, NY']))
  assert.ok(isPostingCountryCovered(['Seoul']))
  assert.ok(isPostingCountryCovered(['Geneva, Switzerland', 'Paris, France'])) // one covered place is enough
  assert.ok(isPostingCountryCovered(['Some Town'])) // unknown stays visible
  assert.ok(isPostingCountryCovered([]))
  assert.ok(!isPostingCountryCovered(['Geneva, Switzerland']))
  assert.ok(!isPostingCountryCovered(['Nairobi, Kenya']))
  assert.ok(!isPostingCountryCovered(['Copenhagen, Denmark']))
  assert.ok(!isPostingCountryCovered(['Toronto, Canada']))
  assert.ok(!isPostingCountryCovered(['Remote (US)'])) // remote-only
  assert.ok(!isPostingCountryCovered(['United States', 'Remote']))
  assert.ok(isPostingCountryCovered(['San Francisco, CA', 'Remote (US)']))

  // the apps' country filter lists covered countries only
  assert.deepEqual(
    postingFilterCountries(['San Francisco, CA', 'Toronto, Canada', 'Remote (US)']),
    ['US']
  )
  assert.deepEqual(
    postingFilterCountries(['Singapore, Singapore', 'Hong Kong', 'Sydney, Australia']),
    ['SG', 'CN']
  )
})
