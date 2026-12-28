/**
 * Promotion notices (owner 2026-12-27: nothing hardcoded, texts and dates change any time). The ERP
 * (Misaeng › Premium › Promotions) saves the list; the hub banner, the Premium page and the apps' paywall read what is
 * running now. Notices only: who really gets free Premium is decided in lib/premium/launchGift.ts + access.server.ts.
 * Same rules as ellieo-erp src/app/util/misaengPromotions.mjs. No server imports.
 */
export const PROMOTION_LOCALES = ['ko', 'en', 'vi', 'zh-Hans', 'zh-Hant', 'ja', 'th'] as const
export type PromotionLocale = (typeof PROMOTION_LOCALES)[number]

/** app_paywall: "무료로 받는 방법" line in the apps · web_hub: hub banner · web_premium: the same line on the Premium page */
export const PROMOTION_PLACES = ['app_paywall', 'web_hub', 'web_premium'] as const
export type PromotionPlace = (typeof PROMOTION_PLACES)[number]

export const PROMOTION_ICONS = ['gift', 'school', 'work', 'review'] as const
export type PromotionIcon = (typeof PROMOTION_ICONS)[number]

const LINE_FIELDS = { text: 120, reward: 80 } as const
const BANNER_FIELDS = { badge: 40, title: 120, body: 400, button: 40 } as const
export type PromotionLine = Record<keyof typeof LINE_FIELDS, string>
export type PromotionBanner = Record<keyof typeof BANNER_FIELDS, string>

export type Promotion = {
  id: string
  enabled: boolean
  /** ms; shown from startsAt to endsAt, both included */
  startsAt: number
  endsAt: number
  places: PromotionPlace[]
  icon: PromotionIcon
  /** Page of our own site the banner opens, after the city: '/premium' */
  link: string
  line: Partial<Record<PromotionLocale, PromotionLine>>
  banner: Partial<Record<PromotionLocale, PromotionBanner>>
}

/** What /api/promotions sends: one language, no schedule of what comes later. */
export type RunningPromotion = {
  id: string
  endsAt: number
  places: PromotionPlace[]
  icon: PromotionIcon
  link: string
  line: PromotionLine | null
  banner: PromotionBanner | null
}

/** The offer running on 2026-12-27: shown until the ERP saves a list for the first time. */
export const DEFAULT_PROMOTIONS: Promotion[] = [
  {
    id: 'verify-jan-2027',
    enabled: true,
    startsAt: Date.parse('2026-11-23T05:00:00Z'),
    endsAt: Date.parse('2027-02-01T04:59:59Z'),
    places: ['app_paywall', 'web_hub', 'web_premium'],
    icon: 'school',
    link: '/premium',
    line: {
      ko: { text: '1월 31일까지 학교 · 직장 인증', reward: '2027년 3월 31일까지 무료' },
      en: { text: 'Verify your school or workplace by Jan 31', reward: 'Free until Mar 31, 2027' },
      vi: { text: 'Xác minh trường hoặc nơi làm việc đến hết 31/1', reward: 'Miễn phí đến 31/3/2027' },
      'zh-Hans': { text: '1月31日前完成学校或职场认证', reward: '免费至 2027年3月31日' },
      'zh-Hant': { text: '1月31日前完成學校或職場認證', reward: '免費至 2027年3月31日' },
      ja: { text: '1月31日までに学校・勤務先を認証', reward: '2027年3月31日まで無料' },
      th: { text: 'ยืนยันสถานศึกษาหรือที่ทำงานภายใน 31 ม.ค.', reward: 'ฟรีถึง 31 มี.ค. 2027' },
    },
    banner: {
      ko: {
        badge: '런칭 기념',
        title: '1월 31일까지 인증하면 미생 Premium 무료',
        body: '1월 31일까지 학교나 직장을 인증하면 2027년 3월 31일까지 무료예요. 회사별 비자 · 스폰서 이력, 직무별 기본급을 지금 바로 확인해 보세요.',
        button: 'Premium 보기',
      },
      en: {
        badge: 'Launch gift',
        title: 'Verify by Jan 31 for free Misaeng Premium',
        body: 'Verify your school or workplace by Jan 31 and Premium is free until Mar 31, 2027. See visa sponsorship history by company and base pay by role right now.',
        button: 'See Premium',
      },
      vi: {
        badge: 'Quà ra mắt',
        title: 'Xác minh đến hết 31/1 để nhận Misaeng Premium miễn phí',
        body: 'Xác minh trường hoặc nơi làm việc đến hết 31/1 để được miễn phí đến hết 31/3/2027. Xem ngay lịch sử bảo lãnh visa theo công ty và lương cơ bản theo vị trí.',
        button: 'Xem Premium',
      },
    },
  },
]

const isObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)

/** One line of plain text; '' when missing, too long or it looks like markup. */
function plainText(value: unknown, max: number): string {
  if (typeof value !== 'string') return ''
  const text = value.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/ {2,}/g, ' ').trim()
  return text.length > max || /[<>]/.test(text) ? '' : text
}

/** Per language, only complete text sets count: half a set would mix two languages in one notice. */
function textSets<F extends Record<string, number>>(raw: unknown, fields: F) {
  const out: Partial<Record<PromotionLocale, Record<keyof F, string>>> = {}
  if (!isObject(raw)) return out
  for (const locale of PROMOTION_LOCALES) {
    const source = raw[locale]
    if (!isObject(source)) continue
    const entries = Object.entries(fields).map(([key, max]) => [key, plainText(source[key], max)] as const)
    if (entries.every(([, text]) => text)) out[locale] = Object.fromEntries(entries) as Record<keyof F, string>
  }
  return out
}

/** A page of our own site: '/premium'. Never another host, a scheme, '//' or a query. */
export function isOwnPagePath(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 100 && /^(\/[a-z0-9-]+)+$/i.test(value)
}

function toMs(value: unknown): number {
  return typeof value === 'string' ? Date.parse(value) : NaN
}

function normalizePromotion(raw: unknown): Promotion | null {
  if (!isObject(raw)) return null
  const { id } = raw
  if (typeof id !== 'string' || !/^[a-z0-9-]{1,60}$/.test(id)) return null
  const startsAt = toMs(raw.startsAt)
  const endsAt = toMs(raw.endsAt)
  if (!(endsAt > startsAt)) return null
  const places = PROMOTION_PLACES.filter((place) => Array.isArray(raw.places) && raw.places.includes(place))
  if (!places.length || !isOwnPagePath(raw.link)) return null
  return {
    id,
    enabled: raw.enabled === true,
    startsAt,
    endsAt,
    places,
    icon: PROMOTION_ICONS.find((icon) => icon === raw.icon) ?? 'gift',
    link: raw.link,
    line: textSets(raw.line, LINE_FIELDS),
    banner: textSets(raw.banner, BANNER_FIELDS),
  }
}

/** The saved file → clean list, bad entries left out. null when it isn't a promotions file at all. */
export function normalizePromotions(raw: unknown): Promotion[] | null {
  if (!isObject(raw) || !Array.isArray(raw.promotions)) return null
  return raw.promotions.map(normalizePromotion).filter((item): item is Promotion => item !== null)
}

/** On and inside its dates now, in the asked language (English when that language is missing). */
export function runningPromotions(list: Promotion[], locale: PromotionLocale, now = Date.now()): RunningPromotion[] {
  return list.flatMap((item) => {
    if (!item.enabled || now < item.startsAt || now > item.endsAt) return []
    const line = item.line[locale] ?? item.line.en ?? null
    const banner = item.banner[locale] ?? item.banner.en ?? null
    const places = item.places.filter((place) => (place === 'web_hub' ? banner : line))
    if (!places.length) return []
    return [{ id: item.id, endsAt: item.endsAt, places, icon: item.icon, link: item.link, line, banner }]
  })
}

/** Seconds a CDN may keep the reply: at most a minute, and never past the next start or end. */
export function promotionCacheSeconds(list: Promotion[], now = Date.now()): number {
  const changes = list.filter((item) => item.enabled).flatMap((item) => [item.startsAt, item.endsAt]).filter((at) => at > now)
  return Math.max(1, Math.min(60, ...changes.map((at) => Math.ceil((at - now) / 1000))))
}
