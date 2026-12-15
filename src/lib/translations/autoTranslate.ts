/*
 * Automatic translation of 맛집 (food) and 중고거래 (market) posts into every app language (owner 12-15:
 * "맛집이나 중고거래 글이 올라오면 모든 언어로 자연스럽게 번역해서 해당 언어로 보여지도록").
 *
 * Pure module (no imports) so node:test runs it directly: autoTranslate.test.mjs. The server side
 * (autoTranslate.server.ts) reads the post, calls Claude and stores the result in the same `translations` field the
 * ERP's manual flow writes (src/lib/translations/content.ts) — so every API that already localizes posts
 * (lists, detail, feed cards) shows the translation, and apps already in the stores get the translated text.
 *
 * Segments (same keys and hash as content.ts): `title`, `contentHtml`, `location`, `detail`, `menuItems.<id>.name`,
 * `menuItems.<id>.caption`, `galleryPhotos.<id>.caption`. `location` (an address / neighborhood) and `detail`
 * (the stored cuisine label / price) are never sent to the model: they are copied into every translation as they
 * are (the apps and web show the cuisine in the viewer's language themselves).
 */

export type Segments = Record<string, string>

/** Same codes as APP_LOCALES (src/lib/i18n/locales.ts). */
export const AUTO_LOCALES = ['ko', 'en', 'vi', 'zh-Hans', 'zh-Hant', 'ja', 'th'] as const
export type AutoLocale = (typeof AUTO_LOCALES)[number]

export function isAutoLocale(value: unknown): value is AutoLocale {
  return typeof value === 'string' && (AUTO_LOCALES as readonly string[]).includes(value)
}

/**
 * Only these boards are translated automatically (owner 12-15): 맛집 · 중고거래, and (Premium value, owner 12-15)
 * 면접·취업 후기 + 비자 후기 ('status' and its legacy ids cpt-opt / visa / green-card).
 */
export const AUTO_TRANSLATE_BOARDS = ['food', 'marketplace', 'job-review', 'status', 'cpt-opt', 'visa', 'green-card'] as const

export function isAutoTranslateBoard(board: unknown): boolean {
  return typeof board === 'string' && (AUTO_TRANSLATE_BOARDS as readonly string[]).includes(board)
}

/**
 * Copied, never translated: addresses / neighborhoods and the structured `detail` (cuisine label, price); on reviews
 * `location` is the company, `detail` the role / visa type and `jobReviewIndustry` the industry category.
 */
export const COPIED_SEGMENT_KEYS = ['location', 'detail', 'jobReviewIndustry']

/**
 * Abuse guard: characters sent per post. Bodies are capped at 2000 plain characters (COMMUNITY_BODY_MAX), plus
 * the HTML, a title and up to 12 menu names / captions — a real post stays well under this.
 */
export const AUTO_TRANSLATE_MAX_CHARS = 9000

export const AUTO_TRANSLATE_DEFAULT_MODEL = 'claude-opus-5-5'

const LANGUAGES: Record<AutoLocale, { name: string; style: string }> = {
  ko: {
    name: 'Korean (한국어)',
    style: '자연스러운 한국어. 원문의 말투(반말/존댓말, 해요체)를 살리고 미국에 사는 유학생·직장인이 쓰는 표현을 쓴다.',
  },
  en: { name: 'English', style: 'Natural US English, friendly and plain, like a post by a student in New York.' },
  vi: { name: 'Vietnamese (Tiếng Việt)', style: 'Tiếng Việt tự nhiên, thân thiện, như du học sinh Việt Nam ở Mỹ viết.' },
  'zh-Hans': { name: 'Simplified Chinese (简体中文)', style: '自然的简体中文，像在美国的中国留学生写的帖子。' },
  'zh-Hant': { name: 'Traditional Chinese (繁體中文, Taiwan)', style: '自然的繁體中文（台灣用語），像在美國的台灣留學生寫的貼文。' },
  ja: { name: 'Japanese (日本語)', style: '自然な日本語。原文の口調（タメ口・です/ます）を保ち、アメリカに住む日本人留学生が書いたように。' },
  th: { name: 'Thai (ภาษาไทย)', style: 'ภาษาไทยที่เป็นธรรมชาติ เป็นกันเอง เหมือนนักศึกษาไทยในอเมริกาเขียน' },
}

const BOARD_CONTEXT: Record<string, string> = {
  food: 'a restaurant / cafe review (맛집 후기) with menu names and photo captions',
  marketplace: 'a second-hand marketplace listing (중고거래): an item someone is selling or giving away',
  'job-review':
    'an interview / job hunting review (면접·취업 후기): the hiring steps with dates (application, OA, phone screen, onsite …), the platform used, documents submitted, interview rounds, results and tips for the next applicant. Keep company names, job titles, platform names (LinkedIn, Handshake …) and technical terms (LeetCode, system design …) as written',
  status: 'a visa / immigration status review (CPT, OPT, STEM OPT, H-1B, green card): the steps someone went through with dates, what they prepared and submitted, the results and tips. Keep form names, visa types and agency names (I-20, I-765, USCIS, DSO, RFE, EAD …) exactly as written',
  'cpt-opt': 'a visa / immigration status review (CPT, OPT, STEM OPT, H-1B, green card): the steps someone went through with dates, what they prepared and submitted, the results and tips. Keep form names, visa types and agency names (I-20, I-765, USCIS, DSO, RFE, EAD …) exactly as written',
  visa: 'a visa / immigration status review (CPT, OPT, STEM OPT, H-1B, green card): the steps someone went through with dates, what they prepared and submitted, the results and tips. Keep form names, visa types and agency names (I-20, I-765, USCIS, DSO, RFE, EAD …) exactly as written',
  'green-card': 'a visa / immigration status review (CPT, OPT, STEM OPT, H-1B, green card): the steps someone went through with dates, what they prepared and submitted, the results and tips. Keep form names, visa types and agency names (I-20, I-765, USCIS, DSO, RFE, EAD …) exactly as written',
}

/* ───────────────────────────── plan ───────────────────────────── */

export type TranslationPlan = {
  /** Segments the model translates (changed or new ones, without the copied keys). Empty → nothing to send. */
  send: Segments
  /** Target languages. In detect mode the model picks the source and answers the other six. */
  targets: AutoLocale[]
  /** New post / backfill: the model says which language the text is in (the stored one is the app language). */
  detect: boolean
}

/**
 * What to translate.
 * - `fresh`: languages whose stored translation is already up to date (left alone).
 * - `reuse[locale]`: translated values still valid after an edit (their source text didn't change) — only the
 *   changed segments are sent again.
 */
export function planTranslation({
  segments,
  sourceLocale,
  fresh = [],
  reuse = {},
}: {
  segments: Segments
  sourceLocale: AutoLocale
  fresh?: AutoLocale[]
  reuse?: Partial<Record<AutoLocale, Segments>>
}): TranslationPlan {
  const translatable = Object.keys(segments).filter((key) => !COPIED_SEGMENT_KEYS.includes(key))
  const targets = AUTO_LOCALES.filter((locale) => locale !== sourceLocale && !fresh.includes(locale))
  if (!translatable.length || !targets.length) return { send: {}, targets: [], detect: false }
  const anyReuse = targets.some((locale) => Object.keys(reuse[locale] ?? {}).length > 0)
  // Nothing translated yet: let the model find the real language (a Korean post written with the app in English)
  const detect = fresh.length === 0 && !anyReuse
  const send: Segments = {}
  for (const key of translatable) {
    if (targets.some((locale) => reuse[locale]?.[key] === undefined)) send[key] = segments[key]
  }
  if (!Object.keys(send).length) return { send: {}, targets, detect: false }
  return { send, targets: detect ? [...AUTO_LOCALES] : targets, detect }
}

export function planChars(plan: TranslationPlan): number {
  return Object.values(plan.send).reduce((sum, value) => sum + value.length, 0)
}

/* ───────────────────────────── prompt ───────────────────────────── */

/** Structured output: segment maps have free keys, so they travel as [{ key, text }]. */
export const ANSWER_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['sourceLocale', 'flag', 'translations'],
  properties: {
    sourceLocale: { type: 'string', enum: [...AUTO_LOCALES] },
    flag: { type: 'string' },
    translations: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['locale', 'segments'],
        properties: {
          locale: { type: 'string', enum: [...AUTO_LOCALES] },
          segments: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['key', 'text'],
              properties: { key: { type: 'string' }, text: { type: 'string' } },
            },
          },
        },
      },
    },
  },
} as const

export function systemPrompt(): string {
  return `You translate posts from Misaeng, a community app for international students and young professionals in the US (mostly New York).

# Rules
- Translate the meaning naturally, the way a person from that country living in the US would write it. Keep the writer's tone (casual stays casual, polite stays polite) and keep emoji. Do not add, drop, soften or guess anything.
- Translate every segment, using exactly the same segment keys.
- HTML segments (keys ending in "Html"): translate only the text. Keep every tag and attribute exactly as it is, in the same order, including every <br> and <p> (line breaks). Never translate URLs or attribute values.
- Keep numbers, prices ($1,500), dates, times, emails, phone numbers and links exactly as written.
- Never translate: people's names and nicknames, @mentions, restaurant / cafe / store names, brand and product names, street addresses, neighborhood names (Flushing, Koreatown, Long Island City …), school and company names.
- Menu names (keys "menuItems.<id>.name"): write the translation followed by the original in brackets, e.g. "Spicy vodka rigatoni (매콤 보드카 리가토니)". If the name is already in the target language or is a proper name, keep it as it is.
- Internet slang: translate the feeling (ㅋㅋ → "haha"/"lol" or the local equivalent, ㅠㅠ → a sad emoji or word). A segment with nothing to translate (only emoji, a number) is copied unchanged.
- If the post is spam, an ad for something other than the item, sexual or hateful content, or shows someone's private contact details, do not translate it: put a short English reason in "flag" and return no translations. Otherwise "flag" is "".

# Languages
${AUTO_LOCALES.map((code) => `- "${code}": ${LANGUAGES[code].name}. ${LANGUAGES[code].style}`).join('\n')}

Answer with the JSON object only.`
}

export function userPrompt(plan: TranslationPlan, { board, sourceLocale }: { board: string; sourceLocale: AutoLocale }): string {
  const context = BOARD_CONTEXT[board] ?? 'a community post'
  const task = plan.detect
    ? `Find the language the post is written in (one of ${AUTO_LOCALES.join(', ')}; the writer's app was set to "${sourceLocale}", which may differ) and put it in "sourceLocale". Translate the segments into every OTHER language in the list (six translations; leave out the source language).`
    : `The post is written in "${sourceLocale}" — answer "sourceLocale": "${sourceLocale}". Translate the segments into: ${plan.targets.join(', ')}.`
  return `This is ${context}.
${task}

\`\`\`json
${JSON.stringify({ segments: plan.send }, null, 2)}
\`\`\``
}

/* ───────────────────────────── answer ───────────────────────────── */

/** Tag names, sorted: word order changes between languages, so only the set of tags must match. */
const tagsIn = (html: string) =>
  (String(html).match(/<\/?[a-z][a-z0-9]*/gi) || []).map((tag) => tag.toLowerCase()).sort()
const urlsIn = (value: string) => (String(value).match(/https?:\/\/[^\s"'<>)]+/gi) || []).sort()
const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((v, i) => v === b[i])

/** Problems that make a translated segment unusable (formatting or links changed, empty). */
export function segmentProblem(source: string, translated: string, key: string): string | null {
  if (!translated.trim()) return 'empty'
  if (key.endsWith('Html') && !sameList(tagsIn(source), tagsIn(translated))) return 'formatting changed'
  if (!sameList(urlsIn(source), urlsIn(translated))) return 'link changed'
  return null
}

export type ParsedAnswer = {
  sourceLocale: AutoLocale
  flag: string | null
  /** Usable translations: every sent segment present and checked. */
  translations: Partial<Record<AutoLocale, Segments>>
  /** Languages dropped (missing or a segment failed the checks). */
  rejected: Array<{ locale: AutoLocale; reason: string }>
}

export function parseAnswer(
  raw: string,
  plan: TranslationPlan,
  storedSourceLocale: AutoLocale,
): ParsedAnswer | null {
  const text = String(raw || '').trim()
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  let output: { sourceLocale?: unknown; flag?: unknown; translations?: unknown }
  try {
    output = JSON.parse(text.slice(start, end + 1))
  } catch {
    return null
  }
  const sourceLocale = plan.detect && isAutoLocale(output.sourceLocale) ? output.sourceLocale : storedSourceLocale
  const flag = typeof output.flag === 'string' && output.flag.trim() ? output.flag.trim().slice(0, 200) : null
  const translations: Partial<Record<AutoLocale, Segments>> = {}
  const rejected: ParsedAnswer['rejected'] = []
  if (flag) return { sourceLocale, flag, translations, rejected }
  const given = new Map<string, Segments>()
  for (const entry of Array.isArray(output.translations) ? output.translations : []) {
    const locale = (entry as { locale?: unknown })?.locale
    const list = (entry as { segments?: unknown })?.segments
    if (!isAutoLocale(locale) || !Array.isArray(list)) continue
    const segments: Segments = {}
    for (const item of list) {
      const key = (item as { key?: unknown })?.key
      const value = (item as { text?: unknown })?.text
      if (typeof key === 'string' && typeof value === 'string') segments[key] = value.trim()
    }
    given.set(locale, segments)
  }
  for (const locale of plan.targets) {
    if (locale === sourceLocale) continue
    const segments = given.get(locale)
    if (!segments) {
      rejected.push({ locale, reason: 'missing' })
      continue
    }
    let problem: string | null = null
    for (const [key, source] of Object.entries(plan.send)) {
      problem = segments[key] === undefined ? `${key}: missing` : segmentProblem(source, segments[key], key)
      if (problem) {
        problem = problem.startsWith(key) ? problem : `${key}: ${problem}`
        break
      }
    }
    if (problem) rejected.push({ locale, reason: problem })
    else translations[locale] = Object.fromEntries(Object.keys(plan.send).map((key) => [key, segments[key]]))
  }
  return { sourceLocale, flag, translations, rejected }
}

/**
 * The full stored segments of one language: copied keys as they are, values kept from before an edit, then the
 * new answer. Null when a translatable segment would still be missing.
 */
export function assembleSegments(
  segments: Segments,
  reused: Segments | undefined,
  answered: Segments | undefined,
): Segments | null {
  const out: Segments = {}
  for (const [key, source] of Object.entries(segments)) {
    const value = COPIED_SEGMENT_KEYS.includes(key) ? source : (answered?.[key] ?? reused?.[key])
    if (value === undefined) return null
    out[key] = value
  }
  return out
}

/**
 * Old translated values still valid after an edit: the key's source text is the same as when that translation was
 * made. `previous` = the source segments the stored translation was made from.
 */
export function reusableSegments(previous: Segments, current: Segments, translated: Segments): Segments {
  const out: Segments = {}
  for (const [key, value] of Object.entries(current)) {
    if (COPIED_SEGMENT_KEYS.includes(key)) continue
    if (previous[key] === value && typeof translated[key] === 'string') out[key] = translated[key]
  }
  return out
}

/** Rough USD cost of one call (Opus 5.5: $4 / $20 per million tokens; thinking counts as output). */
export function estimateCostUsd(inputTokens: number, outputTokens: number): number {
  return (inputTokens * 4 + outputTokens * 20) / 1_000_000
}
