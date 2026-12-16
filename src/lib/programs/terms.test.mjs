import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  compareTerms,
  isTermOver,
  normalizeProgramSeason,
  parseProgramTerm,
  pickDefaultTerm,
  programTerm,
  summarizeTerms,
  termLastDay,
} from './terms.ts'

test('normalizeProgramSeason: stored value or summer', () => {
  assert.equal(normalizeProgramSeason('fall'), 'fall')
  assert.equal(normalizeProgramSeason('winter'), 'winter')
  assert.equal(normalizeProgramSeason(undefined), 'summer')
  assert.equal(normalizeProgramSeason('autumn'), 'summer')
  assert.equal(normalizeProgramSeason(null), 'summer')
})

test('parseProgramTerm: valid terms only', () => {
  assert.deepEqual(parseProgramTerm('2027-summer'), { term: '2027-summer', year: 2027, season: 'summer' })
  assert.deepEqual(parseProgramTerm(' 2028-Winter '), { term: '2028-winter', year: 2028, season: 'winter' })
  assert.equal(parseProgramTerm('2027-autumn'), null)
  assert.equal(parseProgramTerm('1999-summer'), null)
  assert.equal(parseProgramTerm('2027summer'), null)
  assert.equal(parseProgramTerm(''), null)
  assert.equal(parseProgramTerm(null), null)
  assert.equal(programTerm(2027, 'fall'), '2027-fall')
})

test('compareTerms: year, then spring < summer < fall < winter', () => {
  const terms = [
    { year: 2028, season: 'spring' },
    { year: 2027, season: 'winter' },
    { year: 2027, season: 'summer' },
    { year: 2027, season: 'fall' },
    { year: 2027, season: 'spring' },
  ]
  assert.deepEqual(
    [...terms].sort(compareTerms).map((t) => `${t.year}-${t.season}`),
    ['2027-spring', '2027-summer', '2027-fall', '2027-winter', '2028-spring'],
  )
})

test('isTermOver: the day after the season ends', () => {
  assert.equal(termLastDay(2027, 'spring'), '2027-05-31')
  assert.equal(termLastDay(2027, 'summer'), '2027-08-31')
  assert.equal(termLastDay(2027, 'fall'), '2027-12-31')
  // winter runs to the end of February (2028 is a leap year)
  assert.equal(termLastDay(2027, 'winter'), '2028-02-29')
  assert.equal(termLastDay(2026, 'winter'), '2027-02-28')
  assert.equal(termLastDay(2099, 'winter'), '2100-02-28')
  assert.equal(isTermOver(2027, 'summer', '2027-08-31'), false)
  assert.equal(isTermOver(2027, 'summer', '2027-09-01'), true)
  assert.equal(isTermOver(2027, 'spring', '2027-06-01'), true)
  assert.equal(isTermOver(2027, 'fall', '2027-12-31'), false)
  assert.equal(isTermOver(2027, 'fall', '2028-01-01'), true)
  assert.equal(isTermOver(2027, 'winter', '2028-02-29'), false)
  assert.equal(isTermOver(2027, 'winter', '2028-03-01'), true)
  assert.equal(isTermOver(2026, 'winter', '2027-02-28'), false)
  assert.equal(isTermOver(2026, 'winter', '2027-03-01'), true)
})

test('summarizeTerms: counts + open, sorted chronologically', () => {
  const rows = [
    { seasonYear: 2027, season: 'summer', status: 'open' },
    { seasonYear: 2027, season: 'summer', status: 'unknown' },
    { seasonYear: 2026, season: 'fall', status: 'closed' },
    { seasonYear: 2027, season: 'spring', status: 'open' },
    { seasonYear: 2027, season: 'winter', status: 'opening_soon' },
  ]
  assert.deepEqual(summarizeTerms(rows), [
    { term: '2026-fall', year: 2026, season: 'fall', count: 1, open: 0 },
    { term: '2027-spring', year: 2027, season: 'spring', count: 1, open: 1 },
    { term: '2027-summer', year: 2027, season: 'summer', count: 2, open: 1 },
    { term: '2027-winter', year: 2027, season: 'winter', count: 1, open: 0 },
  ])
  assert.deepEqual(summarizeTerms([]), [])
})

test('pickDefaultTerm: earliest not over, else last, null when empty', () => {
  const terms = summarizeTerms([
    { seasonYear: 2026, season: 'summer', status: 'closed' },
    { seasonYear: 2026, season: 'fall', status: 'closed' },
    { seasonYear: 2027, season: 'summer', status: 'open' },
    { seasonYear: 2027, season: 'winter', status: 'unknown' },
  ])
  // Dec 15 2026: summer 2026 is over, fall 2026 runs to Dec 31 → still current
  assert.equal(pickDefaultTerm(terms, '2026-12-15'), '2026-fall')
  assert.equal(pickDefaultTerm(terms, '2027-01-01'), '2027-summer')
  assert.equal(pickDefaultTerm(terms, '2027-09-01'), '2027-winter')
  // everything over → the last term
  assert.equal(pickDefaultTerm(terms, '2028-03-01'), '2027-winter')
  assert.equal(pickDefaultTerm([], '2026-12-15'), null)
  // unsorted input and empty terms are handled
  assert.equal(
    pickDefaultTerm(
      [
        { term: '2028-summer', year: 2028, season: 'summer', count: 3 },
        { term: '2027-summer', year: 2027, season: 'summer', count: 0 },
        { term: '2027-fall', year: 2027, season: 'fall', count: 2 },
      ],
      '2027-06-01',
    ),
    '2027-fall',
  )
})
