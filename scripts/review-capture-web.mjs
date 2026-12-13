#!/usr/bin/env node
/**
 * Review screenshots of misaeng.com (owner 12-13, ERP → Misaeng → Texts): full-page phone screenshots of every page in
 * ko / en / vi, with the box of every text. Needs a dev server started with NEXT_PUBLIC_REVIEW_CAPTURE=1 (texts then
 * carry their key in invisible characters, src/lib/i18n/translate.ts) — never production.
 *
 *   NEXT_PUBLIC_REVIEW_CAPTURE=1 NEXT_DIST_DIR=.next-review npx next dev -p 3308      (staging .env.local)
 *   PLAYWRIGHT_CORE=<path to playwright-core> node scripts/review-capture-web.mjs [http://localhost:3308] [ko,en,vi] [slugs]
 * Output: ~/Simon/.build/review-capture-web/<locale>/<slug>.{png,json}; upload with misaeng-app
 * `node shared/scripts/ui-text-screens.mjs --dir ~/Simon/.build/review-capture-web --platform web --env <file> --upload`.
 * Uses the installed Google Chrome (playwright-core, channel chrome). `member: true` pages run with a made-up verified
 * member: the browser's /api/agent-auth/session call is answered locally (nothing is signed in on the server, so
 * member-only data comes back empty or failed — their empty / error states). `clicks`: texts to click first, by key
 * (found by their invisible marker, so every language works); "@up" scrolls a screen down.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
const base = process.argv[2] ?? 'http://localhost:3308'
const locales = (process.argv[3] ?? 'ko,en,vi').split(',')
const only = process.argv[4] ? new Set(process.argv[4].split(',')) : null
const out = join(homedir(), 'Simon', '.build', 'review-capture-web')

/** slug, name, path (after /<locale>/nyc), or `from` + `link`: open that page and follow its first link matching. */
const PAGES = [
  // signed out
  { slug: 'hub-guest', name: 'Web › Home (signed out)', path: '', guest: true },
  { slug: 'job-review-guest', name: 'Web › Interview reviews (signed out)', path: '/job-review', guest: true },
  { slug: 'companies-guest', name: 'Web › Companies (signed out)', path: '/companies', guest: true },
  { slug: 'me-guest', name: 'Web › My page (signed out)', path: '/me', guest: true },
  { slug: 'login', name: 'Web › Login', path: '/login', guest: true },
  { slug: 'login-signup', name: 'Web › Sign up', path: '/login', guest: true, clicks: ['auth.login.signUpTab'] },
  { slug: 'menu', name: 'Web › Menu', path: '', guest: true, clicks: ['nav.openMenu'] },
  { slug: 'city-picker', name: 'Web › City', path: '', guest: true, clicks: ['nav.selectCity'] },
  // member
  { slug: 'hub', name: 'Web › Home', path: '' },
  { slug: 'housing', name: 'Web › Housing', path: '/housing' },
  { slug: 'housing-detail', name: 'Web › Listing', api: '/api/housing?city=nyc', detail: '/housing/' },
  { slug: 'housing-new', name: 'Web › New listing', path: '/housing/new' },
  { slug: 'roommate', name: 'Web › Roommates', path: '/roommate' },
  { slug: 'roommate-post', name: 'Web › Roommate post', api: '/api/community?board=roommate&city=nyc&limit=1', detail: '/roommate/' },
  { slug: 'food', name: 'Web › Food', path: '/food' },
  { slug: 'food-post', name: 'Web › Food post', api: '/api/community?board=food&city=nyc&limit=1', detail: '/food/' },
  { slug: 'marketplace', name: 'Web › Marketplace', path: '/marketplace' },
  { slug: 'marketplace-post', name: 'Web › Marketplace item', api: '/api/community?board=marketplace&city=nyc&limit=1', detail: '/marketplace/' },
  { slug: 'anonymous', name: 'Web › Q&A board', path: '/anonymous' },
  { slug: 'job-review', name: 'Web › Interview reviews', path: '/job-review' },
  { slug: 'job-review-post', name: 'Web › Interview review', api: '/api/community?board=job-review&city=nyc&limit=1', detail: '/job-review/' },
  { slug: 'job-review-new', name: 'Web › Write interview review', path: '/job-review/new' },
  { slug: 'status', name: 'Web › OPT · visa', path: '/status' },
  { slug: 'status-post', name: 'Web › OPT · visa post', api: '/api/community?board=status&city=nyc&limit=1', detail: '/status/' },
  { slug: 'status-new', name: 'Web › Write OPT · visa', path: '/status/new' },
  { slug: 'events', name: 'Web › Events', path: '/events' },
  { slug: 'companies', name: 'Web › Companies', path: '/companies' },
  { slug: 'company', name: 'Web › Company', api: '/api/companies', detail: '/companies/' },
  { slug: 'company-visa', name: 'Web › Company visa', api: '/api/companies', detail: '/companies/', suffix: '/visa' },
  { slug: 'postings', name: 'Web › Postings', path: '/companies/postings' },
  { slug: 'posting', name: 'Web › Posting', postingFrom: '/api/postings?limit=1' },
  { slug: 'credit', name: 'Web › Credit guide', path: '/credit' },
  { slug: 'credits', name: 'Web › Credits', path: '/credits' },
  { slug: 'premium', name: 'Web › Premium', path: '/premium' },
  { slug: 'premium-redeem', name: 'Web › Premium code', path: '/premium/redeem' },
  { slug: 'premium-policy', name: 'Web › Premium policy', path: '/premium/policy' },
  { slug: 'partners', name: 'Web › Partners', path: '/partners' },
  { slug: 'influencers', name: 'Web › Influencers', path: '/influencers' },
  { slug: 'me', name: 'Web › My page', path: '/me' },
  { slug: 'terms', name: 'Web › Terms', path: '/terms-of-use' },
  { slug: 'privacy', name: 'Web › Privacy', path: '/privacy-policy' },
  { slug: 'family-accept', name: 'Web › Family invite', path: '/family/accept' },
  { slug: 'housing-filters', name: 'Web › Housing › Filters', path: '/housing', clicks: ['housing.list.moreFilters'] },
  { slug: 'housing-map', name: 'Web › Housing › Map', path: '/housing?view=map' },
  { slug: 'market-category', name: 'Web › Marketplace › Category', path: '/marketplace', clicks: ['community.market.category'] },
  { slug: 'marketplace-new', name: 'Web › Sell an item', path: '/marketplace/new' },
  { slug: 'food-new', name: 'Web › Write food review', path: '/food/new' },
  { slug: 'anonymous-new', name: 'Web › Write Q&A post', path: '/anonymous/new' },
  { slug: 'roommate-new', name: 'Web › Write roommate post', path: '/roommate/new' },
  { slug: 'events-new', name: 'Web › Write event', path: '/events/new' },
  { slug: 'me-posts', name: 'Web › My posts', path: '/me/posts' },
  { slug: 'me-likes', name: 'Web › Saved', path: '/me/likes' },
  { slug: 'me-inquiries', name: 'Web › Inquiries', path: '/me/inquiries' },
  { slug: 'me-market', name: 'Web › My market chats', path: '/me/market' },
  { slug: 'me-quiz', name: 'Web › Quiz', path: '/me/quiz' },
  { slug: 'me-family', name: 'Web › Family', path: '/me/family' },
  { slug: 'invite-parent', name: 'Web › Parent invite', path: '/invite/parent/ABCDEF' },
  { slug: 'app-terms', name: 'Web › Terms (app view)', path: '/app-view/terms-of-use' },
  // dialogs, sheets and other states
  { slug: 'login-reset', name: 'Web › Password reset', path: '/login', guest: true, clicks: ['auth.login.forgotPassword'] },
  { slug: 'job-review-new-guest', name: 'Web › Write interview review (signed out)', path: '/job-review/new', guest: true },
  { slug: 'job-review-new-guest-2', name: 'Web › Write interview review (signed out, next)', path: '/job-review/new', guest: true, clicks: ['reviews.guest.choose.guestCta'] },
  { slug: 'housing-report', name: 'Web › Listing › Report', api: '/api/housing?city=nyc', detail: '/housing/', clicks: ['housing.report.button'] },
  { slug: 'food-post-report', name: 'Web › Food post › Report', api: '/api/community?board=food&city=nyc&limit=1', detail: '/food/', clicks: ['community.report.action'] },
  { slug: 'job-review-report', name: 'Web › Interview review › Report', api: '/api/community?board=job-review&city=nyc&limit=1', detail: '/job-review/', clicks: ['community.report.action'] },
  { slug: 'market-report', name: 'Web › Marketplace item › Report', api: '/api/community?board=marketplace&city=nyc&limit=1', detail: '/marketplace/', clicks: ['community.report.action'] },
  { slug: 'food-post-guest', name: 'Web › Food post (signed out)', api: '/api/community?board=food&city=nyc&limit=1', detail: '/food/', guest: true },
  { slug: 'marketplace-post-guest', name: 'Web › Marketplace item (signed out)', api: '/api/community?board=marketplace&city=nyc&limit=1', detail: '/marketplace/', guest: true },
  { slug: 'anonymous-post', name: 'Web › Q&A post', api: '/api/community?board=anonymous&city=nyc&limit=1', detail: '/anonymous/' },
  { slug: 'events-post', name: 'Web › Event', api: '/api/community?board=events&city=nyc&limit=1', detail: '/events/' },
  { slug: 'roommate-post-guest', name: 'Web › Roommate post (signed out)', api: '/api/community?board=roommate&city=nyc&limit=1', detail: '/roommate/', guest: true },
  { slug: 'company-guest', name: 'Web › Company (signed out)', api: '/api/companies', detail: '/companies/', guest: true },
  { slug: 'postings-guest', name: 'Web › Postings (signed out)', path: '/companies/postings', guest: true },
  { slug: 'premium-guest', name: 'Web › Premium (signed out)', path: '/premium', guest: true },
  { slug: 'credit-guest', name: 'Web › Credit guide (signed out)', path: '/credit', guest: true },
  { slug: 'housing-empty', name: 'Web › Housing (no match)', path: '/housing?minPrice=99000' },
  { slug: 'companies-empty', name: 'Web › Companies (no match)', path: '/companies?q=zzzzqqq' },
  { slug: 'not-found', name: 'Web › Not found', path: '/housing/does-not-exist' },
  { slug: 'boston', name: 'Web › Boston', path: '', city: 'boston' },
  { slug: 'account-menu', name: 'Web › Account menu', path: '', clicks: ['nav.openAccountMenu'] },
  { slug: 'menu-member', name: 'Web › Menu (signed in)', path: '', clicks: ['nav.openMenu'] },
  { slug: 'job-review-filter', name: 'Web › Interview reviews › Filter', path: '/job-review', clicks: ['community.toolbar.filter'] },
  { slug: 'status-filter', name: 'Web › OPT · visa › Filter', path: '/status', clicks: ['community.toolbar.filter'] },
  { slug: 'food-filter', name: 'Web › Food › Filter', path: '/food', clicks: ['community.toolbar.filter'] },
  { slug: 'anonymous-filter', name: 'Web › Q&A › Filter', path: '/anonymous', clicks: ['community.toolbar.filter'] },
  { slug: 'roommate-filter', name: 'Web › Roommates › Filter', path: '/roommate', clicks: ['housing.list.filters'] },
  { slug: 'housing-filter-sheet', name: 'Web › Housing › Filter sheet', path: '/housing', clicks: ['housing.list.filters'] },
  { slug: 'credit-reviews', name: 'Web › Credit reviews (team)', path: '/team/credit-reviews' },
  { slug: 'me-inquiry', name: 'Web › Inquiry', path: '/me/inquiries/sample' },
  // company site (English only)
  { slug: 'applicants', name: 'Web › Applicants', abs: '/applicants', onlyLocale: 'en' },
  { slug: 'applicants-manage', name: 'Web › Applicants › Manage', abs: '/applicants/manage', onlyLocale: 'en' },
  { slug: 'applicants-role', name: 'Web › Applicants › Role', abs: '/applicants/page', onlyLocale: 'en' },
]

/** Every text carrying a key marker: text nodes (box of the text itself) and labelled attributes. */
function collect() {
  const MARK = /[⁡-⁤]/
  const list = []
  const push = (texts, r) => {
    if (r.width > 0 && r.height > 0) list.push({ texts, x: r.left + window.scrollX, y: r.top + window.scrollY, w: r.width, h: r.height })
  }
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!MARK.test(node.nodeValue)) continue
    const parent = node.parentElement
    if (!parent || parent.closest('script,style,noscript')) continue
    const style = getComputedStyle(parent)
    if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) continue
    const range = document.createRange()
    range.selectNodeContents(node)
    push([node.nodeValue], range.getBoundingClientRect())
  }
  for (const el of document.querySelectorAll('[placeholder],[aria-label],[title],[alt]')) {
    const texts = ['placeholder', 'aria-label', 'title', 'alt'].map((a) => el.getAttribute(a) || '').filter((t) => MARK.test(t))
    if (texts.length) push(texts, el.getBoundingClientRect())
  }
  return list
}

/** Same encoding as translate.ts reviewMarker / the app's Localizer ReviewCapture.marker. */
function marker(key) {
  const A = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_.'
  const D = ['\u2061', '\u2062', '\u2063', '\u2064']
  const idx = [...key].map((c) => A.indexOf(c)).filter((i) => i >= 0).slice(0, 255)
  let out = [6, 4, 2, 0].map((s) => D[(idx.length >> s) & 3]).join('')
  for (const i of idx) out += D[i >> 4] + D[(i >> 2) & 3] + D[i & 3]
  return out
}

/** Clicks the first visible element carrying `key` (its button / link / labelled control). */
async function clickKey(page, key) {
  const found = await page.evaluate((mark) => {
    const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 }
    const hit = [...document.querySelectorAll('[aria-label],[placeholder],[title]')].find((el) =>
      ['aria-label', 'placeholder', 'title'].some((a) => (el.getAttribute(a) || '').includes(mark)) && visible(el))
      ?? [...document.querySelectorAll('button,a,[role=button],[role=tab],[role=option],label,summary,select,li,span,div')]
        .filter((el) => (el.textContent || '').includes(mark) && visible(el))
        .sort((a, b) => a.textContent.length - b.textContent.length)[0]
    if (!hit) return false
    const target = hit.closest('button,a,[role=button],[role=tab],[role=option],label,summary') ?? hit
    document.querySelectorAll('[data-rc-click]').forEach((el) => el.removeAttribute('data-rc-click'))
    target.setAttribute('data-rc-click', '1')
    return true
  }, marker(key))
  if (!found) return false
  await page.click('[data-rc-click]', { timeout: 5000 }).catch(() => {})
  return true
}

const MEMBER_SESSION = {
  configured: true,
  connected: true,
  user: { uid: 'capture-member', email: 'junho@example.com', displayName: 'Junho Park', photoURL: null },
  profile: {
    nickname: 'Junho.Park', firstName: 'Junho', lastName: 'Park', mbti: 'ENFP', gender: 'male', occupationType: 'student',
    schoolEmail: 'jp1234@nyu.edu', schoolEmailVerified: true, verifiedSchoolId: 'nyu', verifiedSchoolName: 'New York University',
    communitySpace: 'ko', profileComplete: true,
  },
}

const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  for (const locale of locales) {
    const dir = join(out, locale)
    mkdirSync(dir, { recursive: true })
    const contextFor = async (member) => {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale })
      if (member) {
        await context.route('**/api/agent-auth/session', (route) =>
          route.request().method() === 'GET'
            ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MEMBER_SESSION) })
            : route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }))
      }
      return context
    }
    const guestContext = await contextFor(false)
    const memberContext = await contextFor(true)
    const guestPage = await guestContext.newPage()
    const memberPage = await memberContext.newPage()
    const prefix = `${base}/${locale}/nyc`
    for (const [index, spec] of PAGES.entries()) {
      if (only && !only.has(spec.slug)) continue
      if (spec.onlyLocale && spec.onlyLocale !== locale) continue
      const page = spec.guest ? guestPage : memberPage
      try {
        let url = spec.abs ? `${base}${spec.abs}` : `${spec.city ? `${base}/${locale}/${spec.city}` : prefix}${spec.path ?? ''}`
        if (spec.postingFrom) {
          const list = await (await fetch(`${base}${spec.postingFrom}`)).json()
          url = `${prefix}/companies/postings/${list.postings?.[0]?.id ?? list.items?.[0]?.id ?? list[0]?.id}`
        }
        if (spec.api) {
          const data = await (await fetch(`${base}${spec.api}`)).json()
          const first = (data.posts ?? data.listings ?? data.postings ?? data.companies ?? [])[0]
          if (!first) { console.log(`${locale} ${spec.slug}: nothing to open`); continue }
          url = `${prefix}${spec.detail}${first.slug ?? first.id}${spec.suffix ?? ''}`
        }
        if (spec.from) {
          await page.goto(`${prefix}${spec.from}`, { waitUntil: 'networkidle', timeout: 60000 })
          const href = await page.$$eval('a[href]', (as) => as.map((a) => a.getAttribute('href')))
          const hit = href.find((h) => h && spec.link.test(h.split('?')[0]) && !/\/(new|share|edit)$/.test(h.split('?')[0]))
          if (!hit) { console.log(`${locale} ${spec.slug}: no link found`); continue }
          url = new URL(hit, base).toString().split('?')[0] + (spec.suffix ?? '')
        }
        await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 })
        await page.waitForTimeout(1500)
        const missed = []
        for (const step of spec.clicks ?? []) {
          if (step === '@up') await page.mouse.wheel(0, 700)
          else if (!(await clickKey(page, step))) missed.push(step)
          await page.waitForTimeout(1200)
        }
        const elements = await page.evaluate(collect)
        const size = await page.evaluate(() => ({ w: document.documentElement.scrollWidth, h: Math.min(document.documentElement.scrollHeight, 12000) }))
        await page.screenshot({ path: join(dir, `${spec.slug}.png`), fullPage: true, clip: { x: 0, y: 0, width: size.w, height: size.h } })
        writeFileSync(join(dir, `${spec.slug}.json`), JSON.stringify({
          slug: spec.slug, name: spec.name, order: 2000 + index * 10, locale, scale: 2,
          width: size.w * 2, height: size.h * 2, elements, missedClicks: missed,
        }))
        console.log(`${locale} ${spec.slug}: ${elements.length} marked texts${missed.length ? ` (missed ${missed.join(', ')})` : ''}`)
      } catch (error) {
        console.log(`${locale} ${spec.slug}: ${error.message.split('\n')[0]}`)
      }
    }
    await guestContext.close()
    await memberContext.close()
  }
} finally {
  await browser.close()
}
