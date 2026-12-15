/**
 * PostgREST with the service role key for the review-protection tables (supabase/review_protection.sql).
 * A missing table (SQL not run yet) throws ProtectTableMissing so callers can fall back to logging.
 */

const SETUP_CODES = new Set(['PGRST205', '42P01', '42501', 'PGRST204'])

export class ProtectTableMissing extends Error {}

const warned = new Set<string>()

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  return url && key ? { url, key } : null
}

export function isProtectStorageConfigured(): boolean {
  return config() !== null
}

export async function protectRest<T>(path: string, init: RequestInit & { prefer?: string } = {}): Promise<T> {
  const c = config()
  if (!c) throw new ProtectTableMissing('Supabase is not configured.')
  const res = await fetch(`${c.url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: c.key,
      Authorization: `Bearer ${c.key}`,
      'Content-Type': 'application/json',
      ...(init.prefer ? { Prefer: init.prefer } : {}),
    },
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  })
  const text = await res.text()
  let data: unknown = null
  try {
    data = text ? (JSON.parse(text) as unknown) : null
  } catch {
    data = null
  }
  if (!res.ok) {
    const code = (data as { code?: string } | null)?.code ?? ''
    if (SETUP_CODES.has(code)) {
      const table = path.split('?')[0]
      if (!warned.has(table)) {
        warned.add(table)
        console.warn(`Review protection: run supabase/review_protection.sql (${table} missing).`)
      }
      throw new ProtectTableMissing(code)
    }
    throw new Error(`Review protection request failed (${res.status} ${code})`)
  }
  return data as T
}

export const enc = encodeURIComponent
