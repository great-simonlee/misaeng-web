// node --test src/lib/agents/buildingAddress.test.mjs  (Node 22.18+/24 strips the .ts types)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildingStreetKey, streetLineOf, zipOf } from './buildingAddress.ts'

test('street words, ordinals, punctuation and case are normalized', () => {
  assert.equal(buildingStreetKey('45-15 Vernon Boulevard'), '45-15 VERNON BLVD')
  assert.equal(buildingStreetKey('45-15  vernon blvd.'), '45-15 VERNON BLVD')
  assert.equal(buildingStreetKey('225 East 34th Street'), '225 E 34 ST')
  assert.equal(buildingStreetKey('225 E. 34 St'), '225 E 34 ST')
  assert.equal(buildingStreetKey('1 Avenue Pl'), buildingStreetKey('1 Ave Place'))
  assert.equal(buildingStreetKey('30 Hudson Yards Road'), '30 HUDSON YARDS RD')
})

test('unit parts are ignored', () => {
  const key = '45-15 VERNON BLVD'
  for (const input of ['45-15 Vernon Blvd #12A', '45-15 Vernon Blvd Apt 5', '45-15 Vernon Blvd, Apt. 5', '45-15 Vernon Blvd Unit PH3', '45-15 Vernon Blvd # 7']) {
    assert.equal(buildingStreetKey(input), key, input)
  }
})

test('ERP "street | name" and "street, city, ST zip" lines', () => {
  assert.equal(streetLineOf('43-10 Crescent Street | Linc'), '43-10 Crescent Street')
  assert.equal(buildingStreetKey('43-10 Crescent Street, Queens, NY 11101'), '43-10 CRESCENT ST')
  assert.equal(buildingStreetKey('Journal Square'), '')
  assert.equal(buildingStreetKey(''), '')
})

test('ZIP from the field or the address', () => {
  assert.equal(zipOf('11101'), '11101')
  assert.equal(zipOf('', '43-10 Crescent Street, Queens, NY 11101'), '11101')
  assert.equal(zipOf(null, '10101 Queens Blvd'), null)
  assert.equal(zipOf('11101-1234'), '11101')
})
