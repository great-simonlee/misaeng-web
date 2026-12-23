// node --test src/lib/housing/listingVideo.test.mjs  (Node 22.18+/24 strips the .ts types)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getListingVideo, getListingYoutubeUrl } from './listing.ts'

const OWN = { url: 'https://x/own.mp4', posterUrl: 'https://x/own.jpg', width: 720, height: 1280, duration: 42.5 }
const SHARED = { url: 'https://x/shared.mp4', posterUrl: null, width: null, height: null, duration: null }

const listing = (unit) => ({
  unit: { images: [], youtubeUrl: null, video: null, sharedMedia: null, ...unit },
})

test('getListingVideo: own video wins, even over a YouTube link', () => {
  const l = listing({ video: OWN, youtubeUrl: 'https://youtu.be/a', sharedMedia: { images: [], youtubeUrl: null, video: SHARED } })
  assert.deepEqual(getListingVideo(l), { video: OWN, shared: false })
})

test('getListingVideo: same-layout video only without own video, YouTube or photos', () => {
  const sharedMedia = { images: ['https://x/1.jpg'], youtubeUrl: null, video: SHARED }
  assert.deepEqual(getListingVideo(listing({ sharedMedia })), { video: SHARED, shared: true })
  assert.equal(getListingVideo(listing({ sharedMedia, youtubeUrl: 'https://youtu.be/a' })), null)
  assert.equal(getListingVideo(listing({ sharedMedia, images: ['https://x/own.jpg'] })), null)
})

test('getListingVideo: none → null, YouTube stays the fallback', () => {
  const l = listing({ youtubeUrl: 'https://youtu.be/a' })
  assert.equal(getListingVideo(l), null)
  assert.equal(getListingYoutubeUrl(l), 'https://youtu.be/a')
  assert.equal(getListingVideo(listing({ video: { url: '' } })), null)
})
