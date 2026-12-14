#!/usr/bin/env node
/**
 * Community spaces (owner 2026-12-10, reconfirmed 12-12): every EXISTING member goes to the Korean space ('ko') and keeps their
 * preferred language when the Korean space allows it (ko / en); any other language (vi …) becomes 'en'.
 * Members who sign up after this ran have no communitySpace until they pick one in the app.
 *
 * Profiles are JSON in Storage `{uid}/profile.json` (not a SQL table), so this is a script, not SQL.
 * Posts need no backfill: a 질문·자유 post without `space` is a Korean-space post (src/lib/community/space.ts).
 *
 *   node scripts/community-space-backfill.mjs                  # DRY RUN on .env.local (local dev = staging)
 *   node scripts/community-space-backfill.mjs --apply          # write
 *   node scripts/community-space-backfill.mjs --env prod.env --apply
 *   node scripts/community-space-backfill.mjs --list           # print uid + change per member
 *
 * Idempotent: members who already have a valid communitySpace are skipped (their language is left alone).
 * Run it right before the new app build reaches members, together with the web deploy.
 * Env: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_AVATAR_BUCKET (default avatars).
 */
import { existsSync, readFileSync } from 'node:fs'

const envIndex = process.argv.indexOf('--env')
const envFile = envIndex > -1 ? process.argv[envIndex + 1] : '.env.local'
if (envFile && existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split('\n')) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/)
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^["']|["']$/g, '')
  }
}

const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
const AVATARS = process.env.SUPABASE_AVATAR_BUCKET?.trim() || 'avatars'
const APPLY = process.argv.includes('--apply')
const LIST = process.argv.includes('--list')
if (!URL_BASE || !KEY) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

const SPACES = ['ko', 'vi', 'cn', 'tw', 'ja', 'th', 'global']
const KO_LOCALES = ['ko', 'en']
const headers = { apikey: KEY, Authorization: `Bearer ${KEY}` }

async function listFolders() {
  const folders = []
  for (let offset = 0; ; offset += 1000) {
    const res = await fetch(`${URL_BASE}/storage/v1/object/list/${AVATARS}`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefix: '', limit: 1000, offset }),
    })
    if (!res.ok) throw new Error(`list failed: HTTP ${res.status}`)
    const items = await res.json()
    for (const item of items) if (item.id == null && item.name && item.name !== 'community-nicknames') folders.push(item.name)
    if (items.length < 1000) break
  }
  return folders
}

async function readProfile(uid) {
  const res = await fetch(`${URL_BASE}/storage/v1/object/${AVATARS}/${uid}/profile.json`, { headers })
  if (!res.ok) return null
  const data = await res.json().catch(() => null)
  return data && typeof data === 'object' ? data : null
}

async function writeProfile(uid, profile) {
  const res = await fetch(`${URL_BASE}/storage/v1/object/${AVATARS}/${uid}/profile.json`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json', 'x-upsert': 'true' },
    body: JSON.stringify(profile),
  })
  if (!res.ok) throw new Error(`write ${uid} failed: HTTP ${res.status}`)
}

// Same reading as src/lib/i18n/locales.ts parseLocale (en / ko / vi; 'en_US' → en)
function baseLocale(value) {
  const raw = String(value || '').trim().replace('_', '-').toLowerCase()
  return raw ? raw.split('-')[0] : null
}

const uids = await listFolders()
const counts = { profiles: 0, alreadySet: 0, toKo: 0, localeToEn: 0, deleted: 0, failed: 0 }
const rows = []
for (let i = 0; i < uids.length; i += 10) {
  await Promise.all(
    uids.slice(i, i + 10).map(async (uid) => {
      const profile = await readProfile(uid)
      if (!profile) return
      counts.profiles += 1
      if (SPACES.includes(profile.communitySpace)) return void (counts.alreadySet += 1)
      if (profile.status === 'deleted') return void (counts.deleted += 1)
      const locale = baseLocale(profile.preferredLocale)
      const next = { ...profile, communitySpace: 'ko', updatedAt: Date.now() }
      let localeChange = ''
      if (locale && !KO_LOCALES.includes(locale)) {
        next.preferredLocale = 'en'
        counts.localeToEn += 1
        localeChange = ` locale ${profile.preferredLocale} → en`
      }
      counts.toKo += 1
      rows.push(`${uid}\tko${localeChange}`)
      if (!APPLY) return
      try {
        await writeProfile(uid, next)
      } catch (error) {
        counts.failed += 1
        console.error(String(error))
      }
    }),
  )
}

console.log(`Supabase: ${new URL(URL_BASE).host}  ${APPLY ? 'APPLIED' : 'DRY RUN (add --apply to write)'}`)
console.log(
  `Profiles: ${counts.profiles}  already have a space: ${counts.alreadySet}  deleted (skipped): ${counts.deleted}`,
)
console.log(`→ ko: ${counts.toKo}  (language changed to en: ${counts.localeToEn})  failed: ${counts.failed}`)
if (LIST) for (const row of rows) console.log(row)
