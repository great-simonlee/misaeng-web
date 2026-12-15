/**
 * Licensed agent display name (owner 2026-12-15). NY advertising rules (19 NYCRR 175.25) want the name on the license,
 * so it stays; an agent who goes by another (English) name adds it as a preferred name, shown in parentheses after the
 * first name: "Seunghoon Lee" + "Simon" → "Seunghoon (Simon) Lee". The server sends the composed name (displayName)
 * so the web, iOS and Android all show the same thing. No @lib imports: tested by agentDisplayName.test.mjs.
 */

export const PREFERRED_NAME_MAX = 30

const squash = (value: unknown) => String(value ?? '').trim().replace(/\s+/g, ' ')

/** Latin letters (accents included), spaces, period, hyphen and apostrophe; starts with a letter. */
const PREFERRED_NAME_RE = /^\p{Script=Latin}[\p{Script=Latin}\p{M} .'’-]*$/u

/**
 * A preferred name as typed → the clean one, null for "clear it", or an error code. 1–30 characters.
 */
export function normalizePreferredName(value: unknown): { ok: true; value: string | null } | { ok: false; code: 'PREFERRED_NAME_INVALID' } {
  const name = squash(value).replace(/’/g, "'")
  if (!name) return { ok: true, value: null }
  if (name.length > PREFERRED_NAME_MAX || !PREFERRED_NAME_RE.test(name)) return { ok: false, code: 'PREFERRED_NAME_INVALID' }
  return { ok: true, value: name }
}

/** Words of a name for comparing (case-insensitive, parentheses dropped). */
const words = (name: string) =>
  name
    .toLowerCase()
    .replace(/[()]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)

/**
 * "Seunghoon Lee" + "Simon" → "Seunghoon (Simon) Lee"; one word → "Seunghoon (Simon)". The license name unchanged
 * when there is no preferred name, it equals the first name, or the license name already holds it ("Simon Lee" +
 * "Simon", "Seunghoon (Simon) Lee" + "Simon").
 */
export function agentDisplayName(holderName: string | null | undefined, preferredName?: string | null): string {
  const holder = squash(holderName)
  const preferred = squash(preferredName)
  if (!holder || !preferred) return holder
  const have = ` ${words(holder).join(' ')} `
  const want = words(preferred).join(' ')
  if (!want || have.includes(` ${want} `)) return holder
  const [first, ...rest] = holder.split(' ')
  return rest.length ? `${first} (${preferred}) ${rest.join(' ')}` : `${first} (${preferred})`
}
