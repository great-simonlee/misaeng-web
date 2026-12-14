/**
 * Which community spaces see a job posting (owner 2026-12-14):
 *   - a job in Korea only in the Korean space, Vietnam → vi, Japan → ja, Thailand → th;
 *   - a job in China (incl. Hong Kong / Macau) or Taiwan → both Chinese spaces (cn and tw);
 *   - the Global space (every other country) sees all of them;
 *   - jobs in the US, in any other country, or with no known place are seen by every space.
 * A posting with places in several countries is seen by every space that one of them allows (Seoul + New York → all).
 * Places come from the posting's `regions` labels ("Seoul", "Tokyo, Japan", "Incheon (Songdo), South Korea", …);
 * the ERP collectors use the same words (ellieo-erp src/app/util/atsJobRules.mjs atsPlace).
 */
import type { CommunitySpace } from '@lib/community/space'

export type PostingCountry = 'KR' | 'VN' | 'JP' | 'CN' | 'TW' | 'TH'

// Taiwan before China ("Taipei, Taiwan, Republic of China"); Korea checks South Korea / Seoul, not "Korea" alone.
const COUNTRY_PATTERNS: [PostingCountry, RegExp][] = [
  ['KR', /\b(seoul|incheon|songdo|south korea|republic of korea)\b|대한민국|서울|인천|송도/i],
  ['TW', /\b(taiwan|taipei|new taipei|hsinchu|taichung|kaohsiung|tainan|taoyuan)\b|台灣|台湾|臺灣|台北|臺北/i],
  ['VN', /\b(vietnam|viet nam|hanoi|ha noi|ho chi minh|hcmc|saigon|da nang|danang|hai phong)\b|việt nam|hà nội|hồ chí minh/i],
  ['JP', /\b(japan|tokyo|osaka|kyoto|yokohama|nagoya|fukuoka|sapporo|kobe)\b|日本|東京|大阪/i],
  ['TH', /\b(thailand|bangkok|chiang mai|phuket)\b|ประเทศไทย|กรุงเทพ/i],
  [
    'CN',
    /\b(china|prc|beijing|shanghai|shenzhen|guangzhou|hangzhou|chengdu|suzhou|nanjing|wuhan|tianjin|xi'?an|hong kong|macau|macao)\b|中国|中國|北京|上海|深圳|香港|澳門|澳门/i,
  ],
]

/** The country of one region label among the ones that have their own space, or null (US, elsewhere, unknown). */
export function regionCountry(label: string | null | undefined): PostingCountry | null {
  const text = String(label || '').trim()
  if (!text) return null
  return COUNTRY_PATTERNS.find(([, re]) => re.test(text))?.[0] ?? null
}

/** Spaces that see jobs in each country (Global sees everything). */
const COUNTRY_SPACES: Record<PostingCountry, readonly CommunitySpace[]> = {
  KR: ['ko'],
  VN: ['vi'],
  JP: ['ja'],
  TH: ['th'],
  CN: ['cn', 'tw'],
  TW: ['cn', 'tw'],
}

/** Can a member of `space` see this posting. */
export function isPostingVisibleInSpace(posting: { regions?: string[] | null }, space: CommunitySpace): boolean {
  if (space === 'global') return true
  const regions = posting.regions || []
  if (!regions.length) return true
  return regions.some((region) => {
    const country = regionCountry(region)
    return !country || COUNTRY_SPACES[country].includes(space)
  })
}

export function forCommunitySpace<T extends { regions?: string[] | null }>(postings: T[], space: CommunitySpace): T[] {
  return postings.filter((p) => isPostingVisibleInSpace(p, space))
}
