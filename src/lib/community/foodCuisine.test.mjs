// node --test src/lib/community/foodCuisine.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getFoodCuisineLabel, normalizeFoodCuisine } from './food.ts'

test('normalizeFoodCuisine: ids, stored Korean labels and older variants', () => {
  assert.equal(normalizeFoodCuisine('japanese'), 'japanese')
  assert.equal(normalizeFoodCuisine(' Japanese '), 'japanese')
  assert.equal(normalizeFoodCuisine('일식'), 'japanese')
  assert.equal(normalizeFoodCuisine('일식 '), 'japanese')
  assert.equal(normalizeFoodCuisine('이탈리아'), 'italian')
  assert.equal(normalizeFoodCuisine('라멘집'), null)
  assert.equal(normalizeFoodCuisine(''), null)
})

test('getFoodCuisineLabel: viewer language for Korean labels and ids, free text as stored', () => {
  const vi = { 'cuisines.japanese': 'Món Nhật', 'cuisines.korean': 'Món Hàn' }
  const t = (key) => vi[key] ?? key
  assert.equal(getFoodCuisineLabel('일식', t), 'Món Nhật')
  assert.equal(getFoodCuisineLabel('japanese', t), 'Món Nhật')
  assert.equal(getFoodCuisineLabel('한식', t), 'Món Hàn')
  assert.equal(getFoodCuisineLabel('japanese'), '일식')
  assert.equal(getFoodCuisineLabel('라멘집', t), '라멘집')
  assert.equal(getFoodCuisineLabel('', t), null)
})
