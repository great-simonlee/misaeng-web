/**
 * 서비스(도시 사이트)에서 쓰는 언어. BCP 47 태그이고 URL 접두사·번역 저장 키로 그대로 쓴다.
 * Misaeng·Ellieo 모두 en·ko·vi만 쓴다 (2026-11-05 결정).
 * ja·zh-CN·zh-TW·id는 삭제했다. 옛 주소는 proxy가 대체 언어로 301, 저장된 번역의 옛 키는 isLocale로 걸러진다.
 * ellieo-erp의 POSTING_LOCALES와 같은 코드를 써야 한다.
 */
export const LOCALES = ['en', 'ko', 'vi'] as const

/** 삭제한 언어 접두사. 옛 링크(`/ja/nyc/...`)를 대체 언어 주소로 301 한다. */
export const REMOVED_LOCALE_PREFIXES = ['ja', 'zh-CN', 'zh-TW', 'id'] as const

export type Locale = (typeof LOCALES)[number]

/** 삭제한 언어 값인가 (`ja`, `zh-Hant`, `id-ID`, `in` …). 옛 앱·옛 프로필이 보낸 값을 오류 대신 대체 언어로 넘길 때 쓴다. */
export function isRemovedLocale(value: string | null | undefined): boolean {
  const raw = String(value || '').trim().replace('_', '-').toLowerCase()
  if (!raw) return false
  const base = raw.split('-')[0]
  return base === 'ja' || base === 'zh' || base === 'id' || base === 'in'
}

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value)
}

/**
 * 앱에서만 쓰는 언어 (owner 2026-12-11): 중국어 커뮤니티(zh)의 简体中文·繁體中文, 일본 커뮤니티(ja)의 日本語,
 * 태국 커뮤니티(th)의 ไทย (owner 2026-12-14).
 * 웹 UI·API 오류·메일은 en/ko/vi만 있어서 이 언어로 온 요청은 영어로 보낸다 (`textLocale`).
 * 푸시·알림함(owner 2026-12-15: 모든 알림은 회원의 앱 언어로)은 7개 언어 모두 — `pushLocale`, 문구는
 * src/messages/app-only/{locale}.json (messages.server.ts).
 * 프로필 preferredLocale과 푸시 기기 locale에는 그대로 저장한다 (앱이 언어를 되살릴 때 쓴다).
 */
export const APP_ONLY_LOCALES = ['zh-Hans', 'zh-Hant', 'ja', 'th'] as const
export type AppOnlyLocale = (typeof APP_ONLY_LOCALES)[number]
/** 앱 언어 = 웹 언어 + 앱 전용 언어 */
export type AppLocale = Locale | AppOnlyLocale

export const APP_LOCALES = [...LOCALES, ...APP_ONLY_LOCALES] as const

export function isAppOnlyLocale(value: unknown): value is AppOnlyLocale {
  return typeof value === 'string' && (APP_ONLY_LOCALES as readonly string[]).includes(value)
}

/** 정확한 코드만 (`zh-Hans`, `ja`, `ko` …). 저장된 sourceLocale·번역 키를 읽을 때 쓴다 */
export function isAppLocale(value: unknown): value is AppLocale {
  return isLocale(value) || isAppOnlyLocale(value)
}

/** `zh-Hans`·`zh-CN`·`zh_SG` → zh-Hans, `zh-Hant`·`zh-TW`·`zh-HK`·`zh-MO` → zh-Hant, `ja`·`ja-JP` → ja, `th`·`th-TH` → th, 그 밖은 parseLocale */
export function parseAppLocale(value: string | null | undefined): AppLocale | null {
  const raw = String(value || '').trim().replace(/_/g, '-').toLowerCase()
  if (!raw) return null
  const [base, ...rest] = raw.split('-')
  if (base === 'ja') return 'ja'
  if (base === 'th') return 'th'
  if (base === 'zh') {
    return rest.some((part) => part === 'hant' || part === 'tw' || part === 'hk' || part === 'mo') ? 'zh-Hant' : 'zh-Hans'
  }
  return parseLocale(raw)
}

/**
 * 푸시·알림함 문구의 언어 (owner 2026-12-15: 커뮤니티와 상관없이 회원의 앱 언어로). push_devices.locale = 앱이
 * 토큰 등록·언어 변경 때 보낸 앱 언어(Localizer)다. 7개 언어 그대로, 모르는 값·빈 값은 영어.
 */
export function pushLocale(value: string | null | undefined): AppLocale {
  return parseAppLocale(value) ?? 'en'
}

/** Intl 날짜·숫자 형식용 태그. th는 앱처럼 서기(그레고리력) — 기본값인 불기 2569년이 아니다 */
export function intlLocaleTag(locale: AppLocale): string {
  return locale === 'th' ? 'th-TH-u-ca-gregory' : locale
}

/** 서버 문구(API 오류·메일)를 쓸 언어: 웹 언어는 그대로, 앱 전용·삭제한 언어(zh·ja·th·id)는 영어 */
export function textLocale(value: string | null | undefined): Locale | null {
  return parseLocale(value) ?? (isRemovedLocale(value) || parseAppLocale(value) ? 'en' : null)
}

/** 대소문자·구분자가 달라도 (`VI`, `en_US`) 같은 언어로 읽는다. */
export function parseLocale(value: string | null | undefined): Locale | null {
  const raw = String(value || '').trim().replace('_', '-').toLowerCase()
  if (!raw) return null
  const exact = LOCALES.find((locale) => locale.toLowerCase() === raw)
  if (exact) return exact
  const base = raw.split('-')[0]
  return LOCALES.find((locale) => locale === base) ?? null
}

/** Accept-Language / navigator.languages 순서대로 처음 맞는 언어 */
export function matchLocale(
  candidates: readonly string[],
  supported: readonly Locale[],
): Locale | null {
  for (const candidate of candidates) {
    const locale = parseLocale(candidate)
    if (locale && supported.includes(locale)) return locale
  }
  return null
}

export function parseAcceptLanguage(header: string | null | undefined): string[] {
  return String(header || '')
    .split(',')
    .map((part) => {
      const [tag, ...params] = part.trim().split(';')
      const q = params.find((p) => p.trim().startsWith('q='))
      return { tag: tag.trim(), q: q ? Number(q.trim().slice(2)) || 0 : 1 }
    })
    .filter((entry) => entry.tag && entry.tag !== '*')
    .sort((a, b) => b.q - a.q)
    .map((entry) => entry.tag)
}

/** 언어 메뉴에 그 언어 글자로 보여 주는 이름 */
export const LOCALE_NATIVE_NAMES: Record<Locale, string> = {
  en: 'English',
  ko: '한국어',
  vi: 'Tiếng Việt',
}

/** Intl.DisplayNames용 코드 */
const DISPLAY_CODES: Record<Locale, string> = {
  en: 'en',
  ko: 'ko',
  vi: 'vi',
}

/** 앱 전용 언어의 이름 (콘텐츠 원문 언어 표시용 — 웹 언어 메뉴에는 없다) */
const APP_ONLY_NATIVE_NAMES: Record<AppOnlyLocale, string> = {
  'zh-Hans': '简体中文',
  'zh-Hant': '繁體中文',
  ja: '日本語',
  th: 'ไทย',
}

/** Flag of a content language for "🇰🇷 한국어에서 번역됨" (owner 12-15); '' for an unknown code */
const LOCALE_FLAGS: Record<string, string> = {
  ko: '🇰🇷',
  en: '🇺🇸',
  vi: '🇻🇳',
  'zh-Hans': '🇨🇳',
  'zh-Hant': '🇹🇼',
  ja: '🇯🇵',
  th: '🇹🇭',
}

export function localeFlag(locale: string | null | undefined): string {
  return LOCALE_FLAGS[String(locale || '')] ?? ''
}

/** `localeDisplayName('vi', 'ko')` → `베트남어`. 원문 언어가 앱 전용(zh-Hans·zh-Hant·ja·th)이어도 이름을 준다 */
export function localeDisplayName(locale: AppLocale, inLocale: Locale): string {
  const fallback = isAppOnlyLocale(locale) ? APP_ONLY_NATIVE_NAMES[locale] : LOCALE_NATIVE_NAMES[locale]
  try {
    const names = new Intl.DisplayNames([inLocale], { type: 'language' })
    return names.of(isAppOnlyLocale(locale) ? locale : DISPLAY_CODES[locale]) || fallback
  } catch {
    return fallback
  }
}

/** Open Graph `og:locale` 값 */
export const OG_LOCALES: Record<Locale, string> = {
  en: 'en_US',
  ko: 'ko_KR',
  vi: 'vi_VN',
}

/** 언어 쿠키. 언어 메뉴·마이페이지·가입 때 고른 언어. 브라우저 언어 자동 감지는 저장하지 않는다. */
export const LOCALE_COOKIE = 'misaeng_locale'
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365
