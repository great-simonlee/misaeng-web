#!/usr/bin/env node
/**
 * Analytics community spaces (owner 12-15, supabase/analytics_communities.sql): fills analytics_user_space — the SQL
 * mirror of each member's community space, nickname, verified flag and status — from the Storage profiles
 * ({uid}/profile.json; profiles are not a SQL table). Run once after analytics_communities.sql; afterwards misaeng-web
 * keeps it current (every profile save, and /api/track when it sees a change). Safe to re-run (upsert by uid).
 * Profiles are only read, never written.
 *
 *   node scripts/analytics/backfill-user-spaces.mjs                      # DRY RUN on .env.local (local dev = staging)
 *   node scripts/analytics/backfill-user-spaces.mjs --apply              # write the rows
 *   node scripts/analytics/backfill-user-spaces.mjs --env prod.env --apply
 *
 * Then, once: select public.analytics_rollup_spaces_range(current_date - 60, current_date);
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
if (!URL_BASE || !KEY) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

// same as src/lib/community/space.ts COMMUNITY_SPACES
const SPACES = ['ko', 'vi', 'cn', 'tw', 'ja', 'th', 'global']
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
  const res = await fetch(`${URL_BASE}/storage/v1/object/${AVATARS}/${encodeURIComponent(uid)}/profile.json`, { headers })
  if (!res.ok) return null
  const data = await res.json().catch(() => null)
  return data && typeof data === 'object' ? data : null
}

// same as src/lib/analytics/userSpace.server.ts userSpaceRow
function rowOf(uid, p) {
  const raw = String(p.communitySpace ?? '').trim().toLowerCase()
  return {
    uid,
    space: SPACES.includes(raw) ? raw : null,
    nickname: String(p.nickname ?? '').trim() || null,
    verified: Boolean(p.schoolEmailVerified) || p.workplaceStatus === 'approved',
    account_type: p.accountType ?? null,
    status: p.status ?? null,
    updated_at: new Date().toISOString(),
  }
}

async function upsert(rows) {
  const res = await fetch(`${URL_BASE}/rest/v1/analytics_user_space?on_conflict=uid`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(rows),
  })
  if (!res.ok) throw new Error(`upsert failed: HTTP ${res.status} ${await res.text().catch(() => '')}`)
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++
        out[i] = await fn(items[i])
      }
    }),
  )
  return out
}

const folders = await listFolders()
console.log(`${folders.length} profile folders in ${AVATARS}`)
const profiles = await mapLimit(folders, 12, async (uid) => {
  const p = await readProfile(uid).catch(() => null)
  return p ? rowOf(uid, p) : null
})
const rows = profiles.filter(Boolean)
const bySpace = {}
for (const r of rows) {
  const key = r.space ?? 'not picked (→ ko)'
  bySpace[key] = (bySpace[key] ?? 0) + 1
}
console.log(`${rows.length} profiles read:`, bySpace, `verified: ${rows.filter((r) => r.verified).length}`)
if (!APPLY) {
  console.log('Dry run — nothing written. Add --apply to upsert analytics_user_space.')
  process.exit(0)
}
for (let i = 0; i < rows.length; i += 500) {
  await upsert(rows.slice(i, i + 500))
  console.log(`upserted ${Math.min(i + 500, rows.length)} / ${rows.length}`)
}
console.log('Done. Next (once): select public.analytics_rollup_spaces_range(current_date - 60, current_date);')
