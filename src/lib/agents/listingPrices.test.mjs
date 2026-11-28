// node --test src/lib/agents/listingPrices.test.mjs  (Node 22.18+/24 strips the .ts types)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_LISTING_PRICES as P,
  extendPrice,
  newPremiumCharge,
  parsePlan,
  premiumDaysFor,
  premiumPrice,
  upgradePrice,
} from './listingPrices.ts'

const pct = (percent) => (n) => Math.max(0, Math.round((n * (100 - percent)) / 100))

test('new listing with Boost = regular[days] + boostPrice (owner 11-28)', () => {
  assert.equal(newPremiumCharge(P, 7).total, 270)
  assert.equal(newPremiumCharge(P, 14).total, 300)
  assert.equal(newPremiumCharge(P, 28).total, 350)
  assert.deepEqual(newPremiumCharge(P, 14), { days: 14, regularPart: 60, boostPart: 240, total: 300, shownDays: 14 })
})

test('Premium without days (apps ≤ 1.0.10) = totalDays (28) = 350, as before', () => {
  assert.equal(newPremiumCharge(P, undefined).total, 350)
  assert.equal(newPremiumCharge(P, null).days, 28)
  assert.equal(premiumPrice(P), 350)
  assert.equal(premiumDaysFor(P), 28)
})

test('days must be one of the regular keys', () => {
  for (const bad of [0, 1, 10, 30, NaN, 7.5]) {
    assert.equal(premiumDaysFor(P, bad), null)
    assert.equal(newPremiumCharge(P, bad), null)
  }
})

test('Boost on a live listing and the extension cost boostPrice', () => {
  assert.equal(upgradePrice(P), 240)
  assert.equal(extendPrice(P), 240)
})

test('a listing is never shown shorter than its Boost', () => {
  const short = { ...P, regular: { ...P.regular, '3': 15 } }
  assert.equal(newPremiumCharge(short, 3).shownDays, 7)
  assert.equal(newPremiumCharge(short, 3).total, 255)
})

test('discount applies to each part, so regular[days] + boostPrice shown = charged', () => {
  const off = pct(15)
  const c = newPremiumCharge(P, 28, off)
  assert.equal(c.regularPart, off(110))
  assert.equal(c.boostPart, off(240))
  assert.equal(c.total, off(110) + off(240))
  assert.equal(premiumPrice(P, off), c.total)
  assert.equal(upgradePrice(P, off), off(240))
  assert.equal(newPremiumCharge(P, 7, pct(100)).total, 0)
})

test('bundle mode keeps one bundlePrice for totalDays', () => {
  const bundle = { ...P, premium: { ...P.premium, mode: 'bundle' } }
  assert.deepEqual(newPremiumCharge(bundle, 7), { days: 28, regularPart: 0, boostPart: 350, total: 350, shownDays: 28 })
  assert.equal(upgradePrice(bundle), 350)
  assert.equal(extendPrice(bundle), 240)
})

test('parsePlan: regular, premium with / without days, reserve', () => {
  assert.deepEqual(parsePlan({ plan: 'regular', days: 14 }), { plan: 'regular', days: 14 })
  assert.deepEqual(parsePlan({ plan: 'premium' }), { plan: 'premium', reserve: false })
  assert.deepEqual(parsePlan({ plan: 'premium', days: 7 }), { plan: 'premium', reserve: false, days: 7 })
  assert.deepEqual(parsePlan({ plan: 'premium', days: '14', reserve: true }), { plan: 'premium', reserve: true, days: 14 })
  assert.ok(Number.isNaN(parsePlan({ plan: 'premium', days: 'x' }).days))
  assert.equal(parsePlan({ plan: 'gold' }), null)
  assert.equal(parsePlan(null), null)
})
