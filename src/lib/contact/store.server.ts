/*
 * Contact form inbox (supabase/contact_messages.sql) through PostgREST with the service role key. The table has RLS on
 * and no policies: only server code reaches it. The ERP lists and manages the rows (Misaeng → Support → Contact
 * messages). Never throws: the form must still mail when the table is missing or Supabase is down.
 */

export type ContactSpamReason = 'links' | 'empty' | 'gibberish' | 'name_digits' | 'too_fast'
export type ContactMailStatus = 'sent' | 'failed' | 'skipped'

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '')
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  return url && key ? { url, key } : null
}

async function rest(path: string, init: { method: string; body: unknown; prefer?: string }) {
  const cfg = config()
  if (!cfg) throw new Error('Supabase is not configured.')
  const res = await fetch(`${cfg.url}/rest/v1/${path}`, {
    method: init.method,
    headers: {
      apikey: cfg.key,
      Authorization: `Bearer ${cfg.key}`,
      'Content-Type': 'application/json',
      ...(init.prefer ? { Prefer: init.prefer } : {}),
    },
    body: JSON.stringify(init.body),
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { message?: string; code?: string } | null
    throw new Error(`${data?.code || res.status}: ${data?.message || 'request failed'}`)
  }
  return res
}

/** Saves one message. → its id, or null when it could not be saved (logged; the caller still mails). */
export async function saveContactMessage(input: {
  brand: 'misaeng' | 'ellieo'
  name: string
  email: string
  message: string
  spamReason: ContactSpamReason | null
  ip: string | null
  userAgent: string | null
}): Promise<string | null> {
  try {
    const res = await rest('contact_messages', {
      method: 'POST',
      prefer: 'return=representation',
      body: {
        brand: input.brand,
        name: input.name.slice(0, 100),
        email: input.email.slice(0, 254),
        message: input.message.slice(0, 2000),
        spam_reason: input.spamReason,
        mail_status: 'skipped',
        ip: input.ip,
        user_agent: input.userAgent ? input.userAgent.slice(0, 400) : null,
      },
    })
    const rows = (await res.json().catch(() => [])) as { id?: string }[]
    return rows[0]?.id || null
  } catch (error) {
    console.error('[contact] message not saved:', error instanceof Error ? error.message : error)
    return null
  }
}

/** Records whether the notification mail went out (best effort). */
export async function setContactMailStatus(id: string | null, mailStatus: ContactMailStatus) {
  if (!id) return
  try {
    await rest(`contact_messages?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', body: { mail_status: mailStatus } })
  } catch (error) {
    console.error('[contact] mail status not saved:', error instanceof Error ? error.message : error)
  }
}
