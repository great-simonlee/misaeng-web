// node --test src/lib/promotions/promotions.failures.test.mjs
// What shows when the saved list is missing or can't be read: the real route + storage reader, with a made-up Storage.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks, stripTypeScriptTypes } from 'node:module'
import { fileURLToPath } from 'node:url'

const src = new URL('../../', import.meta.url)
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '@lib/i18n/server') return { url: 'data:text/javascript,export const getRequestLocale = async () => "ko"', shortCircuit: true }
    if (specifier === 'next/server') return next('next/server.js', context)
    if (specifier.startsWith('@lib/')) return next(new URL(`lib/${specifier.slice(5)}.ts`, src).href, context)
    if (/^\.\.?\//.test(specifier) && context.parentURL?.startsWith(src.href) && !/\.m?[jt]s(\?|$)/.test(specifier)) return next(`${specifier}.ts`, context)
    return next(specifier, context)
  },
  load(url, context, next) {
    const { pathname, search } = new URL(url)
    // Constructor parameter properties need the full TypeScript transform
    if (pathname.endsWith('/listCache.server.ts')) {
      return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' }) }
    }
    // Each ?server= is a new server: the reader keeps its last good list in memory
    if (pathname.endsWith('/api/promotions/route.ts')) {
      const source = readFileSync(fileURLToPath(url), 'utf8').replace(
        '@lib/promotions/promotions.server',
        new URL(`lib/promotions/promotions.server.ts${search}`, src).href,
      )
      return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(source) }
    }
    return next(url, context)
  },
})
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://storage.test'
process.env.SUPABASE_SERVICE_ROLE_KEY = 'made-up'
const { watchPromotions } = await import('./watchPromotions.ts')

const END = Date.parse('2027-02-01T04:59:59Z')
const MISSING = () => new Response('{"statusCode":"404","error":"not_found","message":"Object not found"}', { status: 400 })
const DOWN = () => { throw new TypeError('fetch failed') }
const saved = (endsAt) => () => Response.json({ promotions: [{
  id: 'saved', enabled: true, startsAt: '2027-01-01T00:00:00Z', endsAt: new Date(endsAt).toISOString(), places: ['app_paywall', 'web_hub', 'web_premium'], icon: 'gift', link: '/premium',
  line: { en: { text: 'Saved', reward: 'R' } }, banner: { en: { badge: 'B', title: 'T', body: 'B', button: 'B' } },
}] })

let servers = 0
/** A server with nothing in memory yet */
async function startServer() {
  const { GET } = await import(`../../app/api/promotions/route.ts?server=${++servers}`)
  return async () => {
    const res = await GET(new Request('http://web.test/api/promotions?locale=ko'))
    return { status: res.status, cache: res.headers.get('cache-control'), ids: (await res.json()).promotions?.map((item) => item.id) }
  }
}

async function server(t, now) {
  t.mock.timers.enable({ apis: ['Date'], now })
  t.mock.method(console, 'error', () => {})
  const state = { storage: MISSING }
  t.mock.method(globalThis, 'fetch', async () => state.storage())
  return { state, at: (ms) => t.mock.timers.setTime(ms), ask: await startServer() }
}

test('never saved: the built-in offer until its end, nothing after', async (t) => {
  const web = await server(t, END)
  assert.deepEqual((await web.ask()).ids, ['verify-jan-2027'])
  web.at(END + 1)
  const over = { status: 200, cache: 'public, max-age=0, s-maxage=60', ids: [] }
  assert.deepEqual(await web.ask(), over)
  assert.deepEqual(await (await startServer())(), over)
})

for (const [name, broken] of [
  ['Storage down', DOWN],
  ['HTTP 500', () => new Response('', { status: 500 })],
  ['HTTP 403', () => new Response('', { status: 403 })],
  ['a broken file', () => new Response('{"promotions":')],
  ['some other JSON', () => Response.json({ hello: 1 })],
]) {
  test(`${name}, nothing read before: an error, never the built-in offer`, async (t) => {
    const web = await server(t, END - 86_400_000)
    web.state.storage = broken
    assert.deepEqual(await web.ask(), { status: 503, cache: 'no-store', ids: undefined })
  })

  test(`${name} after a good read: the last list, until its end`, async (t) => {
    const start = END - 86_400_000
    const end = start + 120_000
    const web = await server(t, start)
    web.state.storage = saved(end)
    assert.deepEqual((await web.ask()).ids, ['saved'])
    web.state.storage = broken
    web.at(end)
    assert.deepEqual((await web.ask()).ids, ['saved'])
    web.at(end + 1)
    assert.deepEqual((await web.ask()).ids, [])
  })
}

const flush = () => new Promise((resolve) => setImmediate(resolve))
const item = (patch) => ({ id: 'a', endsAt: 1000, places: ['web_hub', 'web_premium'], icon: 'gift', link: '/premium', line: null, banner: null, ...patch })
async function page(t, place, reply) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 0 })
  t.mock.method(globalThis, 'fetch', async () => reply())
  const shown = []
  const stop = watchPromotions('ko', place, (list) => shown.push(list.map((entry) => entry.id)))
  await flush()
  return { shown, stop }
}

for (const place of ['web_hub', 'web_premium']) {
  test(`${place}: no answer or an error shows nothing`, async (t) => {
    for (const reply of [DOWN, () => Response.json({ error: 'x' }, { status: 503 }), () => new Response('<html>')]) {
      const { shown } = await page(t, place, reply)
      assert.deepEqual(shown.flat(), [])
      t.mock.reset()
      t.mock.timers.reset()
    }
  })

  test(`${place}: a page left open drops the notice when it ends, also weeks later`, async (t) => {
    const endsAt = 40 * 86_400_000
    const { shown } = await page(t, place, () => Response.json({ promotions: [item({ endsAt }), item({ id: 'app', places: ['app_paywall'] })] }))
    assert.deepEqual(shown.at(-1), ['a'])
    t.mock.timers.tick(2 ** 31 - 1)
    t.mock.timers.tick(endsAt - (2 ** 31 - 1))
    assert.deepEqual(shown.at(-1), ['a'])
    t.mock.timers.tick(1)
    assert.deepEqual(shown.at(-1), [])
  })
}
