import { enc, protectRest, ProtectTableMissing } from './supabaseRest.server'
import type { ScrapeSignal } from './readGuard'

/**
 * Suspicious-account flags for the Super Admin (owner 2026-12-15): table security_flags (supabase/review_protection.sql),
 * shown in the ERP (Misaeng → Security flags) with "reviewed" / "dismiss". One row per (subject, kind): a repeat bumps
 * hit_count, merges the signals and reopens a dismissed row. Nothing here bans or suspends anyone.
 * The Super Admin gets one ERP alert per subject per day (ERP notify type `security_flag`, Super Admin only).
 * Never throws (the read guard calls it in the background).
 */

type FlagRow = {
  id: string
  subject: string
  signals: string[] | null
  hit_count: number
  status: 'open' | 'reviewed' | 'dismissed'
}

export type ScrapeFlagInput = {
  subject: string
  uid: string | null
  email: string | null
  ip: string | null
  signals: ScrapeSignal[]
  detail: Record<string, unknown>
}

const ALERT_EVERY_MS = 24 * 60 * 60 * 1000
const lastAlertAt = new Map<string, number>()

function erpBaseUrl() {
  return (process.env.ELLIEO_ERP_BASE_URL || 'https://ellieo.io').replace(/\/+$/, '')
}

async function alertSuperAdmin(input: ScrapeFlagInput, hitCount: number) {
  const now = Date.now()
  if ((lastAlertAt.get(input.subject) ?? 0) > now - ALERT_EVERY_MS) return
  lastAlertAt.set(input.subject, now)
  if (lastAlertAt.size > 5000) {
    for (const [key, at] of lastAlertAt) if (at < now - ALERT_EVERY_MS) lastAlertAt.delete(key)
  }
  const secret = process.env.MISAENG_ERP_NOTIFY_SECRET?.trim()
  if (!secret) return
  const who = input.email || (input.uid ? `uid ${input.uid}` : `IP ${input.ip || 'unknown'}`)
  const res = await fetch(`${erpBaseUrl()}/api/misaeng-admin/notify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` },
    body: JSON.stringify({
      type: 'security_flag',
      title: 'Possible review scraping',
      body: [
        `${who} — ${input.signals.join(', ')}`,
        `Hits: ${hitCount}. Slowed down for an hour automatically (no ban).`,
        'Misaeng → Security flags',
      ].join('\n'),
    }),
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) console.error('[security flag] ERP alert failed:', res.status)
}

export async function recordScrapeFlag(input: ScrapeFlagInput): Promise<void> {
  let hitCount = 1
  try {
    const existing = await protectRest<FlagRow[]>(
      `security_flags?subject=eq.${enc(input.subject)}&kind=eq.scraping&select=id,subject,signals,hit_count,status&limit=1`,
    )
    const row = existing?.[0]
    const now = new Date().toISOString()
    if (row) {
      hitCount = (row.hit_count || 0) + 1
      await protectRest(`security_flags?id=eq.${enc(row.id)}`, {
        method: 'PATCH',
        prefer: 'return=minimal',
        body: JSON.stringify({
          signals: [...new Set([...(row.signals ?? []), ...input.signals])],
          hit_count: hitCount,
          last_at: now,
          detail: input.detail,
          uid: input.uid,
          email: input.email,
          ip: input.ip,
          ...(row.status === 'dismissed' ? { status: 'open' } : {}),
        }),
      })
    } else {
      await protectRest('security_flags', {
        method: 'POST',
        prefer: 'return=minimal,resolution=merge-duplicates',
        body: JSON.stringify({
          subject: input.subject,
          uid: input.uid,
          email: input.email,
          ip: input.ip,
          kind: 'scraping',
          signals: input.signals,
          detail: input.detail,
          first_at: now,
          last_at: now,
        }),
      })
    }
  } catch (error) {
    if (!(error instanceof ProtectTableMissing)) console.error('[security flag] save failed:', error)
  }
  await alertSuperAdmin(input, hitCount).catch((error) => console.error('[security flag] alert error:', error))
}
