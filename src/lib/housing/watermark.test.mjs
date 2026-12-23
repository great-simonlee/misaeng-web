// node --test src/lib/housing/watermark.test.mjs  (Node 22.18+/24 strips the .ts types)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { listingGetsMisaengWatermark } from './listing.ts'

test('Misaeng own (ERP) listings get the watermark', () => {
  assert.equal(listingGetsMisaengWatermark({ id: 'abc123', agentListing: null, listedBy: null }), true)
  assert.equal(listingGetsMisaengWatermark({ id: 'abc123', agentListing: null, listedBy: { source: 'misaeng' } }), true)
})

test('licensed agent listings never get it', () => {
  assert.equal(listingGetsMisaengWatermark({ id: 'agent-1', agentListing: { id: '1' }, listedBy: { source: 'agent' } }), false)
  assert.equal(listingGetsMisaengWatermark({ id: 'x', agentListing: null, listedBy: { source: 'agent' } }), false)
  assert.equal(listingGetsMisaengWatermark({ id: 'x', agentListing: { id: '1' }, listedBy: null }), false)
  assert.equal(listingGetsMisaengWatermark({ id: 'agent-9', agentListing: null, listedBy: null }), false)
})
