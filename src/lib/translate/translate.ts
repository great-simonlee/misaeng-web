/*
 * Message "Translate" button (owner 12-12) — shared helpers for POST /api/translate.
 * Pure module (only node:crypto) so node:test can run it directly: translate.test.mjs
 */
import { createHash } from 'node:crypto'

export const TRANSLATE_TARGETS = ['ko', 'en', 'vi', 'zh-Hans', 'zh-Hant', 'ja', 'th'] as const
export type TranslateTarget = (typeof TRANSLATE_TARGETS)[number]

/** Longest stored chat message is 2000 (support) / 1000 (중고거래); anything longer is not a real message. */
export const TRANSLATE_MAX_CHARS = 4000
/** Haiku (owner 12-13): chat lines are short, and every tap costs money. TRANSLATE_MODEL overrides it. */
export const TRANSLATE_DEFAULT_MODEL = 'claude-haiku-5-5'

/*
 * Burst guards (owner 12-13: no daily cap — a translation is stored once in message_translations and reused, so only
 * bursts need stopping). Only fresh translations count; stored ones are free.
 */
export const TRANSLATE_MINUTE_MS = 60 * 1000
export const TRANSLATE_HOUR_MS = 60 * 60 * 1000
export const TRANSLATE_PER_MEMBER_PER_MINUTE = 10
export const TRANSLATE_PER_MEMBER_PER_HOUR = 100
/** Circuit breaker: fresh translations per rolling hour across everyone, then new ones pause and the Super Admin is alerted. */
export const TRANSLATE_GLOBAL_PER_HOUR = 500

/** Which chat the message id belongs to: support_messages (housing chat, 문의/건의) or marketplace_inquiry_messages (중고거래). */
export const TRANSLATE_KINDS = ['support', 'market'] as const
export type TranslateKind = (typeof TRANSLATE_KINDS)[number]

export function isTranslateKind(value: unknown): value is TranslateKind {
  return typeof value === 'string' && (TRANSLATE_KINDS as readonly string[]).includes(value)
}

/** Message ids are uuids; anything else never reaches PostgREST. */
export function isMessageId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value)
}

const TARGET_NAMES: Record<TranslateTarget, string> = {
  ko: 'Korean',
  en: 'English',
  vi: 'Vietnamese',
  'zh-Hans': 'Simplified Chinese',
  'zh-Hant': 'Traditional Chinese',
  ja: 'Japanese',
  th: 'Thai',
}

export function isTranslateTarget(value: unknown): value is TranslateTarget {
  return typeof value === 'string' && (TRANSLATE_TARGETS as readonly string[]).includes(value)
}

export function translateSystemPrompt(target: TranslateTarget): string {
  const language = TARGET_NAMES[target]
  return [
    `You translate chat messages sent between people on Misaeng, a community app for international students and young professionals in the US.`,
    `Translate the user's message into natural, casual ${language} — the way a young native ${language} speaker would write it in a chat. Keep the tone and politeness level of the original.`,
    `Keep these exactly as they are: amounts and prices, addresses, dates and times, phone numbers, emails, URLs, emoji, people's and place names, and US visa/immigration terms (OPT, STEM OPT, CPT, H-1B, F-1, J-1, I-20, EAD, SEVIS, green card, etc.).`,
    `Output only the translation — no quotes, notes, explanations or the original text. If the message is already in ${language}, output it unchanged.`,
  ].join('\n')
}

/**
 * Only a normal finish is a usable translation: `max_tokens` is cut off and `refusal` isn't a translation,
 * so both become a 502 and are never cached.
 */
export function isUsableStopReason(stopReason: unknown): boolean {
  return stopReason !== 'max_tokens' && stopReason !== 'refusal'
}

/** sha256(target + text) — the in-memory cache key. */
export function translateCacheKey(target: string, text: string): string {
  return createHash('sha256').update(`${target}\u0000${text}`).digest('hex')
}

/** In-memory key for a stored message translation. */
export function messageCacheKey(kind: TranslateKind, id: string, target: TranslateTarget): string {
  return `${kind}|${id.toLowerCase()}|${target}`
}

/** Tiny LRU on top of Map insertion order. */
export class LruCache<V> {
  private readonly map = new Map<string, V>()
  private readonly max: number
  constructor(max: number) {
    this.max = max
  }

  get(key: string): V | undefined {
    const value = this.map.get(key)
    if (value === undefined) return undefined
    this.map.delete(key)
    this.map.set(key, value)
    return value
  }

  set(key: string, value: V): void {
    if (this.map.has(key)) this.map.delete(key)
    this.map.set(key, value)
    while (this.map.size > this.max) {
      const oldest = this.map.keys().next().value
      if (oldest === undefined) break
      this.map.delete(oldest)
    }
  }

  get size(): number {
    return this.map.size
  }
}

/** Sliding-window limiter per key (e.g. uid): `hit()` returns false once `max` calls landed inside `windowMs`. */
export class SlidingWindowLimiter {
  private readonly hits = new Map<string, number[]>()
  private readonly max: number
  private readonly windowMs: number
  constructor(max: number, windowMs: number) {
    this.max = max
    this.windowMs = windowMs
  }

  hit(key: string, now = Date.now()): boolean {
    const recent = (this.hits.get(key) || []).filter((ts) => now - ts < this.windowMs)
    if (recent.length >= this.max) {
      this.hits.set(key, recent)
      return false
    }
    recent.push(now)
    this.hits.set(key, recent)
    if (this.hits.size > 5000) {
      for (const [k, list] of this.hits) {
        if (!list.some((ts) => now - ts < this.windowMs)) this.hits.delete(k)
      }
    }
    return true
  }
}
