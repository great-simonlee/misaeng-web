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

/* ───────────── Countries for the apps' country filter (owner 2026-12-14) ─────────────
 * ISO 3166-1 alpha-2 codes; Hong Kong / Macau count as CN (owner: 중국 전체). A label no rule knows adds nothing
 * ("Remote", a bare city we have no rule for); a posting with no known country has `countries: []` and only shows
 * under "All".
 */

const US_STATES =
  'AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC'
const US_PATTERNS = [
  new RegExp(`,\\s*(${US_STATES})\\b`),
  /\b(united states|usa|u\.s\.|washington,?\s*d\.?\s?c|district of columbia|new york|california|massachusetts|illinois|new jersey|connecticut|texas|florida|georgia|colorado|virginia|pennsylvania|north carolina|oregon|michigan|ohio|minnesota|arizona|utah|hawaii)\b/i,
  /\b(san francisco|bay area|palo alto|mountain view|sunnyvale|menlo park|san jose|santa clara|san mateo|redwood city|foster city|los angeles|san diego|cupertino|nyc|manhattan|brooklyn|seattle|bellevue|kirkland|redmond|chicago|boston|cambridge,?\s*ma|jersey city|hoboken|princeton|greenwich|stamford|austin|dallas|houston|atlanta|denver|boulder|miami|philadelphia|pittsburgh|portland|detroit|minneapolis|phoenix|salt lake city|charlotte|raleigh|nashville|honolulu|arlington|mclean|reston)\b/i,
]

// Countries outside the community ones, by name or main cities (most common in student job postings).
const OTHER_COUNTRIES: [string, RegExp][] = [
  ['SG', /\bsingapore\b/i],
  ['CA', /\b(canada|toronto|vancouver|montreal|montréal|ottawa|calgary|waterloo)\b/i],
  ['GB', /\b(united kingdom|uk|england|scotland|wales|london|manchester|edinburgh|cambridge,?\s*(uk|united kingdom)|oxford)\b/i],
  ['IE', /\b(ireland|dublin)\b/i],
  ['DE', /\b(germany|deutschland|berlin|munich|münchen|frankfurt|hamburg)\b/i],
  ['FR', /\b(france|paris)\b/i],
  ['NL', /\b(netherlands|amsterdam|rotterdam)\b/i],
  ['CH', /\b(switzerland|zurich|zürich|geneva|genève|basel|lausanne)\b/i],
  ['ES', /\b(spain|madrid|barcelona)\b/i],
  ['IT', /\b(italy|rome|milan|milano)\b/i],
  ['SE', /\b(sweden|stockholm)\b/i],
  ['PL', /\b(poland|warsaw|krakow|kraków)\b/i],
  ['IL', /\b(israel|tel aviv|haifa)\b/i],
  ['AE', /\b(united arab emirates|uae|dubai|abu dhabi)\b/i],
  ['IN', /\b(india|bangalore|bengaluru|hyderabad|mumbai|pune|gurgaon|gurugram|new delhi|delhi|chennai|noida)\b/i],
  ['AU', /\b(australia|sydney|melbourne|brisbane)\b/i],
  ['NZ', /\b(new zealand|auckland)\b/i],
  ['PH', /\b(philippines|manila)\b/i],
  ['ID', /\b(indonesia|jakarta)\b/i],
  ['MY', /\b(malaysia|kuala lumpur)\b/i],
  ['BR', /\b(brazil|são paulo|sao paulo|rio de janeiro)\b/i],
  ['MX', /\b(mexico|méxico|mexico city|guadalajara)\b/i],
  ['KE', /\b(kenya|nairobi)\b/i],
  ['AT', /\b(austria|vienna)\b/i],
  ['BE', /\b(belgium|brussels)\b/i],
  ['DK', /\b(denmark|copenhagen)\b/i],
]

/** The ISO country code of one region label, or null when unknown. */
export function regionIsoCountry(label: string | null | undefined): string | null {
  const text = String(label || '').trim()
  if (!text) return null
  // Community countries first (KR / TW / VN / JP / TH / CN), with the same words as the space rule
  const community = regionCountry(text)
  if (community) return community
  // Another country named in the label beats a US-looking city word ("Cambridge, UK", "London, Ontario, Canada")
  const other = OTHER_COUNTRIES.find(([, re]) => re.test(text))?.[0]
  if (other && !/,\s*(USA|United States)\.?$/i.test(text)) return other
  if (US_PATTERNS.some((re) => re.test(text))) return 'US'
  return other ?? null
}

/** Distinct countries of a posting, in the order its places are listed. */
export function postingCountries(regions: string[] | null | undefined): string[] {
  const out: string[] = []
  for (const region of regions || []) {
    const code = regionIsoCountry(region)
    if (code && !out.includes(code)) out.push(code)
  }
  return out
}
