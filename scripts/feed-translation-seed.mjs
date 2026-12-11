#!/usr/bin/env node
/**
 * Feed translation seed (owner 2026-12-11): every feed post in every community, in that community's language, with an
 * English version in each (language switch). See scripts/feed-translation-seed.README.md.
 *
 *   node scripts/feed-translation-seed.mjs                       # DRY RUN (default) — prints what would change
 *   node scripts/feed-translation-seed.mjs --apply               # write
 *   node scripts/feed-translation-seed.mjs --env .env.production --apply
 *   node scripts/feed-translation-seed.mjs --create-sources --apply   # STAGING ONLY: first create the snapshot posts
 *   node scripts/feed-translation-seed.mjs --build-data <snapshot.json> <translations.json>   # writes the data file
 *   node scripts/feed-translation-seed.mjs --self-check          # sourceHash / segments match src/lib/translations/content.ts
 *
 * Data: scripts/data/feed-seed-2026-12-11.json = { snapshot: [posts as the public API returned them],
 *   translations: { <postId>: { en|vi|zh-Hans|zh-Hant|ja: { title, contentHtml, pollOptions?: { <optionId>: text } },
 *                                en@<locale>?: same shape — the English of a copy localized for its community } } }
 *
 * What --apply does (idempotent):
 *   1. each source post that exists in Storage: testData: true + translations.en (fresh sourceHash). Nothing else changes.
 *   2. one copy per other space — vi (vi), cn (zh-Hans), tw (zh-Hant), ja (ja): translated title / body / poll options,
 *      translations.en, testData: true, seedCopyOf: <source id>, createdAt = source + 1s, zero counts, no votes,
 *      comments, likes or saves. A copy that already exists (same seedCopyOf + space) is left alone.
 * The server list cache is 60 s; nothing is invalidated.
 *
 * Env (shell first, then --env file, else the first of .env.local / .env.production.local / .env.production / .env):
 * NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_HOUSING_BUCKET (default housing).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DATA_FILE = join(ROOT, 'scripts/data/feed-seed-2026-12-11.json')
const PROD_REF = 'nibpfpeovmfpufyzpatk'
const SEED_BY = 'seed-2026-12-11'

const args = process.argv.slice(2)
const flag = (name) => args.includes(name)
const APPLY = flag('--apply')
const CREATE_SOURCES = flag('--create-sources')

/** Copy spaces and their source language (src/lib/community/space.ts SPACE_LOCALES, native first) */
const COPY_SPACES = [
  { space: 'vi', locale: 'vi' },
  { space: 'cn', locale: 'zh-Hans' },
  { space: 'tw', locale: 'zh-Hant' },
  { space: 'ja', locale: 'ja' },
]
const LOCALES_NEEDED = ['en', ...COPY_SPACES.map((item) => item.locale)]

// ---------------------------------------------------------------------------------------------------------------
// Same as src/lib/translations/content.ts (postSegments + segmentsHash) — checked by --self-check against the TS
// ---------------------------------------------------------------------------------------------------------------
const text = (value) => (typeof value === 'string' ? value.trim() : '')
const CPT_OPT_ENTRY_FIELDS = ['stageLabel', 'prepared', 'submitted', 'resultReceived', 'nextStep', 'stageReviewHtml']
const JOB_REVIEW_ENTRY_FIELDS = ['stageLabel', 'platform', 'documentsSubmitted', 'interviewRound', 'stageReviewHtml', 'outcome']
const POST_FIELDS = ['title', 'contentHtml', 'location', 'detail', 'cptOptTips', 'jobReviewTips', 'jobReviewIndustry']

function addListSegments(out, prefix, list, fields) {
  for (const entry of Array.isArray(list) ? list : []) {
    const id = text(entry?.id)
    if (!id) continue
    for (const field of fields) {
      const value = text(entry?.[field])
      if (value) out[`${prefix}.${id}.${field}`] = value
    }
  }
}

export function postSegments(post) {
  const out = {}
  for (const field of POST_FIELDS) {
    const value = text(post[field])
    if (value) out[field] = value
  }
  addListSegments(out, 'cptOptTimeline', post.cptOptTimeline, CPT_OPT_ENTRY_FIELDS)
  addListSegments(out, 'jobReviewTimeline', post.jobReviewTimeline, JOB_REVIEW_ENTRY_FIELDS)
  addListSegments(out, 'menuItems', post.menuItems, ['name', 'caption'])
  addListSegments(out, 'galleryPhotos', post.galleryPhotos, ['caption'])
  return out
}

export function segmentsHash(segments) {
  const source = JSON.stringify(
    Object.keys(segments)
      .sort()
      .map((key) => [key, segments[key]]),
  )
  let hash = 0x811c9dc5
  for (let i = 0; i < source.length; i += 1) {
    hash ^= source.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

/**
 * The segments the server hashes are built from the NORMALIZED post (src/lib/supabase/community.server.ts):
 * contentHtml falls back to the description. Feed posts have no timelines / menus, so only this differs from raw JSON.
 */
function normalizedForSegments(raw) {
  const contentHtml = String(raw.contentHtml || raw.description || '').trim()
  const description = String(raw.description || '').trim()
  return { ...raw, contentHtml: contentHtml || `<p>${escapeHtml(description)}</p>` }
}

function escapeHtml(value) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** Same as src/lib/community/html.ts htmlToPlainText (the create route stores description = this, ≤ 240 chars) */
function htmlToPlainText(html) {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim()
}

// ---------------------------------------------------------------------------------------------------------------
// Self-check: compare with the real content.ts (through jiti, which the repo already has) or a fixed fixture
// ---------------------------------------------------------------------------------------------------------------
const FIXTURE = {
  title: '  아… 케타에 우리집 문 닫는데…',
  contentHtml: '<p>지금 있는 위치에서 12월 24일까지</p><p>$1 메뉴도 있어 "야채" & 잡채</p>',
  location: '일상',
  detail: '',
  galleryPhotos: [{ id: 'photo-1', imageUrl: 'x', caption: '' }, { id: 'photo-2', imageUrl: 'y', caption: '메뉴판 ' }],
}
/** segmentsHash(postSegments(FIXTURE)) from content.ts, computed 2026-12-11 */
const FIXTURE_HASH = '920af696'

async function loadContentTs() {
  try {
    const { createJiti } = await import('jiti')
    const jiti = createJiti(import.meta.url, { alias: { '@lib': join(ROOT, 'src/lib'), '@': join(ROOT, 'src') } })
    return await jiti.import(join(ROOT, 'src/lib/translations/content.ts'))
  } catch {
    return null
  }
}

async function selfCheck(samples = []) {
  const mine = segmentsHash(postSegments(FIXTURE))
  if (FIXTURE_HASH !== '__FIXTURE_HASH__' && mine !== FIXTURE_HASH) {
    throw new Error(`self-check: fixture hash ${mine} ≠ ${FIXTURE_HASH} (content.ts changed? update this script)`)
  }
  const ts = await loadContentTs()
  if (!ts) {
    console.log(`self-check: fixture hash ${mine} OK (content.ts not loadable here — jiti missing — fixture only)`)
    return mine
  }
  let checked = 0
  for (const sample of [FIXTURE, ...samples]) {
    const a = postSegments(sample)
    const b = ts.postSegments(sample)
    if (JSON.stringify(a) !== JSON.stringify(b) || segmentsHash(a) !== ts.segmentsHash(b)) {
      throw new Error(`self-check: segments / hash differ from content.ts for ${sample.id || 'fixture'}`)
    }
    checked += 1
  }
  console.log(`self-check: postSegments + segmentsHash match content.ts on ${checked} sample(s) (fixture ${mine})`)
  return mine
}

// ---------------------------------------------------------------------------------------------------------------
// --build-data
// ---------------------------------------------------------------------------------------------------------------
function buildData(snapshotPath, translationsPath) {
  const snapshotRaw = JSON.parse(readFileSync(snapshotPath, 'utf8'))
  const snapshot = Array.isArray(snapshotRaw) ? snapshotRaw : snapshotRaw.posts || snapshotRaw.snapshot || []
  const translations = existsSync(translationsPath) ? JSON.parse(readFileSync(translationsPath, 'utf8')) : {}
  const problems = []
  const kept = {}
  for (const post of snapshot) {
    const entry = translations[post.id]
    if (!entry) {
      problems.push(`${post.id}: no translations`)
      continue
    }
    kept[post.id] = entry
    for (const locale of LOCALES_NEEDED) {
      const item = entry[locale]
      if (!item || !text(item.title) || !text(item.contentHtml)) {
        problems.push(`${post.id}: ${locale} missing title / contentHtml`)
        continue
      }
      for (const option of post.poll?.options ?? []) {
        if (!text(item.pollOptions?.[option.id])) problems.push(`${post.id}: ${locale} poll option ${option.id} missing`)
      }
    }
  }
  mkdirSync(dirname(DATA_FILE), { recursive: true })
  writeFileSync(DATA_FILE, `${JSON.stringify({ snapshot, translations: kept }, null, 2)}\n`)
  console.log(`wrote ${DATA_FILE}: ${snapshot.length} posts, translations for ${Object.keys(kept).length}`)
  if (problems.length) {
    console.log(`${problems.length} gap(s) — those copies / translations are skipped until filled:`)
    for (const line of problems) console.log(`  - ${line}`)
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------------------------------------------
function loadEnv() {
  const envIndex = args.indexOf('--env')
  const files = envIndex > -1 ? [args[envIndex + 1]] : ['.env.local', '.env.production.local', '.env.production', '.env']
  for (const name of files) {
    const path = resolve(process.cwd(), name || '')
    if (!name || !existsSync(path)) continue
    for (const line of readFileSync(path, 'utf8').split('\n')) {
      const match = line.match(/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
      if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^["']|["']$/g, '')
    }
    return name
  }
  return null
}

let URL_BASE = ''
let BUCKET = 'housing'
let headers = {}

async function storage(path, init = {}) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await fetch(`${URL_BASE}${path}`, { ...init, headers: { ...headers, ...(init.headers || {}) } })
    } catch (error) {
      if (attempt >= 3) throw error
      await new Promise((done) => setTimeout(done, 500 * attempt))
    }
  }
}

async function readPost(id) {
  const res = await storage(`/storage/v1/object/${BUCKET}/community/${id}.json`)
  if (res.status === 404 || res.status === 400) return null
  if (!res.ok) throw new Error(`read ${id}: HTTP ${res.status}`)
  const data = await res.json().catch(() => null)
  return data && typeof data === 'object' ? data : null
}

async function writePost(post) {
  const res = await storage(`/storage/v1/object/${BUCKET}/community/${post.id}.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-upsert': 'true' },
    body: JSON.stringify(post),
  })
  if (!res.ok) throw new Error(`write ${post.id}: HTTP ${res.status} ${await res.text().catch(() => '')}`)
}

async function listPostNames() {
  const names = []
  for (let offset = 0; ; offset += 1000) {
    const res = await storage(`/storage/v1/object/list/${BUCKET}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefix: 'community/', limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } }),
    })
    if (!res.ok) throw new Error(`list: HTTP ${res.status}`)
    const items = (await res.json()) || []
    names.push(...items.map((item) => String(item?.name || '')).filter((name) => name.endsWith('.json')))
    if (items.length < 1000) break
  }
  return names.map((name) => name.replace(/^community\//, '').replace(/\.json$/, ''))
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const index = next++
        out[index] = await fn(items[index], index)
      }
    }),
  )
  return out
}

// ---------------------------------------------------------------------------------------------------------------
// Building posts
// ---------------------------------------------------------------------------------------------------------------
/** English (or any) translation entry: segments for title / body (+ poll option texts, not part of the hash) */
function translationEntry(sourcePost, item) {
  const segments = { title: text(item.title), contentHtml: text(item.contentHtml) }
  for (const option of normalizePoll(sourcePost.poll)?.options ?? []) {
    const value = text(item.pollOptions?.[option.id])
    if (value) segments[`poll.options.${option.id}.text`] = value
  }
  return {
    segments,
    sourceHash: segmentsHash(postSegments(normalizedForSegments(sourcePost))),
    by: SEED_BY,
    at: new Date().toISOString(),
  }
}

function sameTranslation(a, b) {
  return Boolean(a && b && a.sourceHash === b.sourceHash && JSON.stringify(a.segments) === JSON.stringify(b.segments))
}

/** Stored poll { options: [{id, text}], multi, endsAt, createdAt } from a stored poll or the API's poll view */
function normalizePoll(raw, fallbackCreatedAt) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.options)) return null
  const options = raw.options
    .map((option) => ({ id: text(option?.id), text: text(option?.text) }))
    .filter((option) => option.id && option.text)
  const endsAt = Number(raw.endsAt)
  if (options.length < 2 || !(endsAt > 0)) return null
  return {
    options,
    multi: raw.multi === true,
    endsAt,
    createdAt: Number(raw.createdAt) > 0 ? Number(raw.createdAt) : Number(fallbackCreatedAt) || endsAt,
  }
}

function hasCompleteTranslation(sourcePost, item) {
  if (!item || !text(item.title) || !text(item.contentHtml)) return false
  return (normalizePoll(sourcePost.poll)?.options ?? []).every((option) => text(item.pollOptions?.[option.id]))
}

/** Same id format as POST /api/community (`c_<time base36>_<6 chars>`) */
function newPostId(time) {
  return `c_${Number(time).toString(36)}_${Math.random().toString(36).slice(2, 8).padEnd(6, '0')}`
}

const DROP_ON_COPY = [
  'translations',
  'translationReview',
  'sharedFeedPostId',
  'sharedFromPostId',
  'timelineBumpedAt',
  'heldRejectedAt',
  'pendingApproval',
  'moderation',
  'jobReviewSource',
  'jobReviewSourceOrgId',
]

function buildCopy(source, { space, locale }, translations) {
  const native = translations[locale]
  // A copy localized for its community (e.g. "going home to Japan") has its own English: en@<locale>, else the shared en
  const english = translations[`en@${locale}`] ?? translations.en
  const createdAt = Number(source.createdAt) + 1000
  const copy = { ...source }
  for (const key of DROP_ON_COPY) delete copy[key]
  const poll = normalizePoll(source.poll, source.createdAt)
  const contentHtml = text(native.contentHtml)
  Object.assign(copy, {
    id: newPostId(createdAt),
    space,
    sourceLocale: locale,
    title: text(native.title),
    contentHtml,
    description: htmlToPlainText(contentHtml).slice(0, 240),
    createdAt,
    updatedAt: createdAt,
    ...(Number(source.publishedAt) > 0 ? { publishedAt: Number(source.publishedAt) + 1000 } : {}),
    viewCount: 0,
    recommendCount: 0,
    commentCount: 0,
    beenThereCount: 0,
    moderation: null,
    ...(copy.isQuestion === true ? { adoptedCommentId: null, adoptedAt: null } : {}),
    ...(poll
      ? { poll: { ...poll, options: poll.options.map((option) => ({ id: option.id, text: text(native.pollOptions[option.id]) })) } }
      : {}),
    testData: true,
    seedCopyOf: source.id,
  })
  copy.translations = { en: translationEntry(copy, english) }
  return copy
}

/** --create-sources: the stored form of a post the public API returned (view-only fields out, poll / attachment stored) */
const VIEW_ONLY_KEYS = [
  'i18n',
  'author',
  'saveCount',
  'shareCount',
  'recommendedByMe',
  'isMine',
  'authorWorkplaceVerified',
  'authorInstagramVerified',
  'authorParent',
  'authorNicknameTemporary',
  'offerVerified',
  'boostedUntil',
]

function storedFromSnapshot(post) {
  const stored = { ...post }
  for (const key of VIEW_ONLY_KEYS) delete stored[key]
  const poll = normalizePoll(post.poll, post.createdAt)
  if (poll) stored.poll = poll
  else delete stored.poll
  if (post.attachment && typeof post.attachment === 'object' && post.attachment.kind && post.attachment.id) {
    stored.attachment = { kind: post.attachment.kind, id: String(post.attachment.id) }
  } else delete stored.attachment
  if (stored.isQuestion === true) Object.assign(stored, { adoptedCommentId: null, adoptedAt: null })
  stored.testData = true
  return stored
}

// ---------------------------------------------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------------------------------------------
async function main() {
  if (flag('--build-data')) {
    const index = args.indexOf('--build-data')
    const snapshotPath = args[index + 1]
    const translationsPath = args[index + 2]
    if (!snapshotPath || !translationsPath) throw new Error('usage: --build-data <snapshot.json> <translations.json>')
    buildData(snapshotPath, translationsPath)
    return
  }

  if (!existsSync(DATA_FILE)) throw new Error(`missing ${DATA_FILE} — run --build-data first`)
  const data = JSON.parse(readFileSync(DATA_FILE, 'utf8'))
  const snapshot = Array.isArray(data.snapshot) ? data.snapshot : []
  const translations = data.translations || {}

  if (flag('--self-check')) {
    await selfCheck(snapshot.map(normalizedForSegments))
    return
  }

  const envFile = loadEnv()
  URL_BASE = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim().replace(/\/$/, '')
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
  BUCKET = (process.env.SUPABASE_HOUSING_BUCKET || '').trim() || 'housing'
  if (!URL_BASE || !key) throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY')
  headers = { apikey: key, Authorization: `Bearer ${key}` }
  const isProd = URL_BASE.includes(PROD_REF)
  console.log(
    `${APPLY ? 'APPLY' : 'DRY RUN'} on ${URL_BASE} (${isProd ? 'PRODUCTION' : 'not production'}), bucket ${BUCKET}, env ${envFile ?? 'shell'}`,
  )
  await selfCheck()

  const summary = { sourcesCreated: 0, sourcesMissing: [], sourcesUpdated: 0, sourcesUnchanged: 0, copiesCreated: 0, copiesExisting: 0, copiesSkipped: [] }

  // 0. staging only: create the snapshot posts themselves
  if (CREATE_SOURCES) {
    if (isProd) throw new Error('--create-sources is for staging only — refusing on the production project')
    for (const post of snapshot) {
      if (await readPost(post.id)) continue
      summary.sourcesCreated += 1
      if (APPLY) await writePost(storedFromSnapshot(post))
      console.log(`  ${APPLY ? 'created' : 'would create'} source ${post.id}`)
    }
  }

  // existing copies: seedCopyOf + space over every stored post
  const names = await listPostNames()
  const existing = new Set()
  await mapLimit(names, 20, async (id) => {
    const raw = await readPost(id).catch(() => null)
    if (raw && typeof raw.seedCopyOf === 'string' && raw.seedCopyOf) existing.add(`${raw.seedCopyOf}|${raw.space}`)
  })
  console.log(`scanned ${names.length} stored posts, ${existing.size} seed copies already there`)

  for (const snap of snapshot) {
    const entry = translations[snap.id] || {}
    let source = await readPost(snap.id)
    if (!source && CREATE_SOURCES && !APPLY) source = storedFromSnapshot(snap)
    if (!source) {
      summary.sourcesMissing.push(snap.id)
      continue
    }
    const space = typeof source.space === 'string' && source.space ? source.space : 'ko'
    if (space !== 'ko') {
      summary.copiesSkipped.push(`${snap.id}: source is in space ${space}, not ko`)
      continue
    }

    // 1. source: testData + translations.en
    if (hasCompleteTranslation(source, entry.en)) {
      const en = translationEntry(source, entry.en)
      const current = source.translations?.en
      if (source.testData === true && sameTranslation(current, en)) summary.sourcesUnchanged += 1
      else {
        summary.sourcesUpdated += 1
        if (APPLY) {
          await writePost({ ...source, testData: true, translations: { ...(source.translations || {}), en } })
        }
      }
    } else {
      summary.copiesSkipped.push(`${snap.id}: no complete English translation (source and copies skipped)`)
      continue
    }

    // 2. copies
    for (const target of COPY_SPACES) {
      if (existing.has(`${snap.id}|${target.space}`)) {
        summary.copiesExisting += 1
        continue
      }
      if (!hasCompleteTranslation(source, entry[target.locale])) {
        summary.copiesSkipped.push(`${snap.id} → ${target.space}: no complete ${target.locale} translation`)
        continue
      }
      const copy = buildCopy(source, target, entry)
      summary.copiesCreated += 1
      if (APPLY) {
        await writePost(copy)
        existing.add(`${snap.id}|${target.space}`)
      }
      console.log(`  ${APPLY ? 'created' : 'would create'} ${target.space} copy ${copy.id} of ${snap.id}: ${copy.title.slice(0, 50)}`)
    }
  }

  const verb = APPLY ? '' : ' (dry run — nothing written)'
  console.log(`\nSummary${verb}`)
  if (CREATE_SOURCES) console.log(`  sources created:         ${summary.sourcesCreated}`)
  console.log(`  sources updated (en):    ${summary.sourcesUpdated}`)
  console.log(`  sources already done:    ${summary.sourcesUnchanged}`)
  console.log(`  sources not in storage:  ${summary.sourcesMissing.length}${summary.sourcesMissing.length ? ` (${summary.sourcesMissing.join(', ')})` : ''}`)
  console.log(`  copies created:          ${summary.copiesCreated}`)
  console.log(`  copies already there:    ${summary.copiesExisting}`)
  console.log(`  skipped:                 ${summary.copiesSkipped.length}`)
  for (const line of summary.copiesSkipped) console.log(`    - ${line}`)
  console.log('The server feed list cache is 60 s — new copies show within a minute.')
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
