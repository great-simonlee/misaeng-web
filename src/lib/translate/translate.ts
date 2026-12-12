/*
 * Message "Translate" button (owner 12-12) — shared helpers for POST /api/translate.
 * Pure module (only node:crypto) so node:test can run it directly: translate.test.mjs
 */
import { createHash } from 'node:crypto'

export const TRANSLATE_TARGETS = ['ko', 'en', 'vi', 'zh-Hans', 'zh-Hant', 'ja'] as const
export type TranslateTarget = (typeof TRANSLATE_TARGETS)[number]

export const TRANSLATE_MAX_CHARS = 4000
/** Per-member cap on fresh (uncached) translations per rolling 24 hours. */
export const TRANSLATE_DAILY_CAP = 300
export const TRANSLATE_DAY_MS = 24 * 60 * 60 * 1000
export const TRANSLATE_DEFAULT_MODEL = 'claude-opus-5-5'

const TARGET_NAMES: Record<TranslateTarget, string> = {
  ko: 'Korean',
  en: 'English',
  vi: 'Vietnamese',
  'zh-Hans': 'Simplified Chinese',
  'zh-Hant': 'Traditional Chinese',
  ja: 'Japanese',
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
