/**
 * Which community spaces see a job posting (owner 2026-12-14):
 *   - a job in Korea only in the Korean space, Vietnam → vi, Japan → ja, Thailand → th;
 *   - a job in China (incl. Hong Kong / Macau) or Taiwan → both Chinese spaces (cn and tw);
 *   - the Global space (every other country) sees all of them;
 *   - jobs in the US, in any other country, or with no known place are seen by every space.
 * A posting with places in several countries is seen by every space that one of them allows (Seoul + New York → all).
 *
 * Which countries are shown at all (owner 2026-12-15): the whole US, Korea, China (incl. Hong Kong / Macau), Japan,
 * Taiwan, Singapore, Vietnam, Thailand, the Philippines, Ireland, the UK, France, Germany. Postings saved earlier in
 * other countries are hidden by isPostingCountryCovered (jobPostings.server.ts), with no DB change.
 *
 * Places come from the posting's `regions` labels ("Seoul", "Tokyo, Japan", "Incheon (Songdo), South Korea", …).
 * Twin of Misaeng ERP Web src/app/util/postingCountries.mjs (the collectors use the same words and rule) — keep identical.
 */
import type { CommunitySpace } from '@lib/community/space'

export type PostingCountry = 'KR' | 'VN' | 'JP' | 'CN' | 'TW' | 'TH'

const COMMUNITY_COUNTRIES: readonly PostingCountry[] = ['KR', 'VN', 'JP', 'CN', 'TW', 'TH']

/** The country of one region label among the ones that have their own space, or null (US, elsewhere, unknown). */
export function regionCountry(label: string | null | undefined): PostingCountry | null {
  const code = placeCountry(label)
  return COMMUNITY_COUNTRIES.includes(code as PostingCountry) ? (code as PostingCountry) : null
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
export function isPostingVisibleInSpace(
  posting: { regions?: string[] | null },
  space: CommunitySpace
): boolean {
  if (space === 'global') return true
  const regions = posting.regions || []
  if (!regions.length) return true
  return regions.some((region) => {
    const country = regionCountry(region)
    return !country || COUNTRY_SPACES[country].includes(space)
  })
}

export function forCommunitySpace<T extends { regions?: string[] | null }>(
  postings: T[],
  space: CommunitySpace
): T[] {
  return postings.filter((p) => isPostingVisibleInSpace(p, space))
}

/* ───────────── Countries (owner 2026-12-14 country filter, 2026-12-15 covered countries) ─────────────
 * ISO 3166-1 alpha-2 codes; Hong Kong / Macau count as CN (owner: 중국 전체). A label no rule knows adds nothing
 * ("Remote", a town we have no rule for); a posting with no known country has `countries: []` and only shows
 * under "All".
 */

/** ISO codes Misaeng shows jobs in. Hong Kong / Macau labels count as CN (owner: 중국 전체); HK / MO listed anyway. */
export const ALLOWED_POSTING_COUNTRIES: readonly string[] = [
  'US',
  'KR',
  'CN',
  'HK',
  'MO',
  'JP',
  'TW',
  'SG',
  'VN',
  'TH',
  'PH',
  'IE',
  'GB',
  'FR',
  'DE',
  // owner 2026-12-15: Switzerland too (Geneva / Zurich)
  'CH',
]
const ALLOWED = new Set<string>(ALLOWED_POSTING_COUNTRIES)

export const isAllowedPostingCountry = (code: string | null | undefined): boolean =>
  ALLOWED.has(String(code || '').toUpperCase())

/** Whole-word, case-insensitive (accents count as letters); `cjk` alternatives match anywhere. */
function words(alternatives: string, cjk = ''): RegExp {
  const latin = `(?<![\\p{L}\\p{N}])(?:${alternatives})(?![\\p{L}\\p{N}])`
  return new RegExp(cjk ? `${latin}|${cjk}` : latin, 'iu')
}

/**
 * Country names, in order (the first match wins): Taiwan before China ("Taipei, Taiwan, Republic of China"),
 * Northern Ireland before Ireland, North Korea before Korea, South Sudan before Sudan, Papua New Guinea before Guinea.
 * Georgia (the country) is left out on purpose — "Georgia" alone is the US state; Tbilisi is in the city list.
 */
type CountryWords = [string, RegExp, string?]
const COUNTRY_NAMES: CountryWords[] = [
  ['KP', words("north korea|democratic people'?s republic of korea|dprk")],
  ['KR', words('south korea|republic of korea|korea,? republic of|korea'), '대한민국|한국'],
  ['TW', words('taiwan'), '台灣|台湾|臺灣'],
  [
    'CN',
    words("china|prc|people'?s republic of china|hong kong|macau|macao"),
    '中国|中國|香港|澳門|澳门',
  ],
  ['JP', words('japan'), '日本'],
  ['VN', words('vietnam|viet nam|việt nam')],
  ['TH', words('thailand'), 'ประเทศไทย'],
  ['SG', words('singapore')],
  ['PH', words('philippines')],
  [
    'GB',
    words(
      'united kingdom|great britain|britain|(?<!new )england|scotland|(?<!new south )wales|northern ireland|uk|u\\.k\\.'
    ),
  ],
  ['IE', words('ireland|éire')],
  ['FR', words('france')],
  ['DE', words('germany|deutschland')],
  ['CA', words('canada')],
  ['MX', words('(?<!new )mexico|(?<!new )méxico')],
  ['BR', words('brazil|brasil')],
  ['AR', words('argentina')],
  ['CL', words('chile')],
  ['CO', words('colombia')],
  ['PE', words('peru')],
  ['EC', words('ecuador')],
  ['BO', words('bolivia')],
  ['VE', words('venezuela')],
  ['UY', words('uruguay')],
  ['PY', words('paraguay')],
  ['PA', words('panama')],
  ['CR', words('costa rica')],
  ['GT', words('guatemala')],
  ['HN', words('honduras')],
  ['SV', words('el salvador')],
  ['NI', words('nicaragua')],
  ['CU', words('cuba')],
  ['DO', words('dominican republic')],
  ['HT', words('haiti')],
  ['JM', words('jamaica')],
  ['TT', words('trinidad')],
  ['BB', words('barbados')],
  ['BS', words('bahamas')],
  ['CH', words('switzerland|suisse|schweiz')],
  ['AT', words('austria')],
  ['NL', words('netherlands|holland')],
  ['BE', words('belgium')],
  ['LU', words('luxembourg')],
  ['ES', words('spain|españa')],
  ['PT', words('portugal')],
  ['IT', words('italy|italia')],
  ['DK', words('denmark')],
  ['SE', words('sweden')],
  ['NO', words('norway')],
  ['FI', words('finland')],
  ['IS', words('iceland')],
  ['PL', words('poland')],
  ['CZ', words('czechia|czech republic')],
  ['SK', words('slovakia')],
  ['HU', words('hungary')],
  ['RO', words('romania')],
  ['BG', words('bulgaria')],
  ['GR', words('greece')],
  ['HR', words('croatia')],
  ['RS', words('serbia')],
  ['SI', words('slovenia')],
  ['BA', words('bosnia')],
  ['ME', words('montenegro')],
  ['MK', words('north macedonia|macedonia')],
  ['AL', words('albania')],
  ['XK', words('kosovo')],
  ['UA', words('ukraine')],
  ['BY', words('belarus')],
  ['MD', words('moldova')],
  ['LT', words('lithuania')],
  ['LV', words('latvia')],
  ['EE', words('estonia')],
  ['RU', words('russia|russian federation')],
  ['TR', words('turkey|türkiye|turkiye')],
  ['CY', words('cyprus')],
  ['MT', words('malta')],
  ['AM', words('armenia')],
  ['AZ', words('azerbaijan')],
  ['KZ', words('kazakhstan')],
  ['UZ', words('uzbekistan')],
  ['KG', words('kyrgyzstan|kyrgyz republic')],
  ['TJ', words('tajikistan')],
  ['TM', words('turkmenistan')],
  ['MN', words('mongolia')],
  ['IL', words('israel')],
  ['PS', words('palestine')],
  ['JO', words('jordan')],
  ['LB', words('lebanon')],
  ['SY', words('syria|syrian arab republic')],
  ['IQ', words('iraq')],
  ['IR', words('iran')],
  ['SA', words('saudi arabia')],
  ['AE', words('united arab emirates|uae')],
  ['QA', words('qatar')],
  ['KW', words('kuwait')],
  ['BH', words('bahrain')],
  ['OM', words('oman')],
  ['YE', words('yemen')],
  ['EG', words('egypt')],
  ['LY', words('libya')],
  ['TN', words('tunisia')],
  ['DZ', words('algeria')],
  ['MA', words('morocco')],
  ['SS', words('south sudan')],
  ['SD', words('sudan')],
  ['IN', words('india')],
  ['PK', words('pakistan')],
  ['BD', words('bangladesh')],
  ['LK', words('sri lanka')],
  ['NP', words('nepal')],
  ['BT', words('bhutan')],
  ['MV', words('maldives')],
  ['AF', words('afghanistan')],
  ['MM', words('myanmar')],
  ['KH', words('cambodia')],
  ['LA', words("lao people'?s democratic republic|laos|lao pdr")],
  ['MY', words('malaysia')],
  ['ID', words('indonesia')],
  ['TL', words('timor-leste|east timor')],
  ['BN', words('brunei')],
  ['AU', words('australia')],
  ['NZ', words('new zealand')],
  ['PG', words('papua new guinea')],
  ['FJ', words('fiji')],
  ['WS', words('samoa')],
  ['TO', words('tonga')],
  ['VU', words('vanuatu')],
  ['SB', words('solomon islands')],
  ['FM', words('micronesia')],
  ['NG', words('nigeria')],
  ['NE', words('niger')],
  ['GH', words('ghana')],
  ['KE', words('kenya')],
  ['ET', words('ethiopia')],
  ['TZ', words('tanzania')],
  ['UG', words('uganda')],
  ['RW', words('rwanda')],
  ['BI', words('burundi')],
  ['CD', words('democratic republic of (?:the )?congo|dr congo|drc|congo,? democratic republic')],
  ['CG', words('congo')],
  ['ZA', words('south africa')],
  ['ZW', words('zimbabwe')],
  ['ZM', words('zambia')],
  ['MW', words('malawi')],
  ['MZ', words('mozambique')],
  ['MG', words('madagascar')],
  ['AO', words('angola')],
  ['NA', words('namibia')],
  ['BW', words('botswana')],
  ['SN', words('senegal')],
  ['ML', words('mali')],
  ['BF', words('burkina faso')],
  ['CI', words("c[oô]te d['’]ivoire|ivory coast")],
  ['GW', words('guinea-bissau')],
  ['GQ', words('equatorial guinea')],
  ['GN', words('guinea')],
  ['SL', words('sierra leone')],
  ['LR', words('liberia')],
  ['GM', words('gambia')],
  ['CM', words('cameroon')],
  ['CF', words('central african republic')],
  ['TD', words('chad')],
  ['GA', words('gabon')],
  ['SO', words('somalia')],
  ['DJ', words('djibouti')],
  ['ER', words('eritrea')],
  ['LS', words('lesotho')],
  ['SZ', words('eswatini|swaziland')],
  ['MU', words('mauritius')],
  ['CV', words('cabo verde|cape verde')],
  ['TG', words('togo')],
  ['BJ', words('benin')],
  ['MR', words('mauritania')],
]

/** Main cities outside the US (the first match wins). A US city with the same name is told apart by its ", ST". */
const COUNTRY_CITIES: CountryWords[] = [
  ['KR', words('seoul|incheon|songdo|busan|pangyo|seongnam'), '서울|인천|송도|부산'],
  ['TW', words('taipei|new taipei|hsinchu|taichung|kaohsiung|tainan|taoyuan'), '台北|臺北'],
  ['VN', words('hanoi|ha noi|hà nội|ho chi minh|hồ chí minh|hcmc|saigon|da nang|danang|hai phong')],
  ['JP', words('tokyo|osaka|kyoto|yokohama|nagoya|fukuoka|sapporo|kobe'), '東京|大阪'],
  ['TH', words('bangkok|chiang mai|phuket'), 'กรุงเทพ'],
  [
    'CN',
    words(
      "beijing|shanghai|shenzhen|guangzhou|hangzhou|chengdu|suzhou|nanjing|wuhan|tianjin|xi'?an"
    ),
    '北京|上海|深圳',
  ],
  ['PH', words('manila|metro manila|makati|taguig|cebu|quezon city|pasig')],
  ['IE', words('dublin|cork|galway|limerick')],
  [
    'GB',
    words('london|manchester|edinburgh|glasgow|birmingham|bristol|leeds|liverpool|belfast|oxford'),
  ],
  ['FR', words('paris|lyon|marseille|toulouse|bordeaux|lille|grenoble|sophia antipolis')],
  [
    'DE',
    words(
      'berlin|munich|münchen|frankfurt|hamburg|cologne|köln|stuttgart|düsseldorf|dusseldorf|bonn|heidelberg|darmstadt'
    ),
  ],
  ['CA', words('toronto|vancouver|montreal|montréal|ottawa|calgary|waterloo|edmonton')],
  ['CH', words('zurich|zürich|geneva|genève|basel|lausanne|bern')],
  ['NL', words('amsterdam|rotterdam|the hague|eindhoven|utrecht')],
  ['BE', words('brussels')],
  ['AT', words('vienna')],
  ['DK', words('copenhagen')],
  ['SE', words('stockholm')],
  ['NO', words('oslo')],
  ['FI', words('helsinki')],
  ['ES', words('madrid|barcelona|valencia')],
  ['IT', words('rome|milan|milano|turin|brindisi|florence')],
  ['PL', words('warsaw|krakow|kraków|wroclaw|wrocław')],
  ['CZ', words('prague')],
  ['HU', words('budapest')],
  ['RO', words('bucharest')],
  ['RS', words('belgrade')],
  ['AL', words('tirana')],
  ['UA', words('kyiv|kiev')],
  ['TR', words('istanbul|ankara')],
  ['GE', words('tbilisi')],
  ['IL', words('tel aviv|haifa')],
  ['AE', words('dubai|abu dhabi')],
  ['QA', words('doha')],
  ['SA', words('riyadh')],
  ['IR', words('tehran|teheran')],
  ['IQ', words('baghdad|erbil')],
  ['JO', words('amman')],
  ['LB', words('beirut')],
  ['SY', words('damascus')],
  ['PS', words('gaza|ramallah')],
  ['EG', words('cairo')],
  [
    'IN',
    words(
      'bangalore|bengaluru|hyderabad|mumbai|pune|gurgaon|gurugram|new delhi|delhi|chennai|noida'
    ),
  ],
  ['PK', words('islamabad|karachi|lahore')],
  ['BD', words('dhaka')],
  ['NP', words('kathmandu')],
  ['LK', words('colombo')],
  ['AF', words('kabul')],
  ['MN', words('ulaanbaatar')],
  ['LA', words('vientiane')],
  ['TL', words('dili')],
  ['ID', words('jakarta')],
  ['MY', words('kuala lumpur')],
  ['AU', words('sydney|melbourne|brisbane|canberra')],
  ['NZ', words('auckland|wellington')],
  ['FJ', words('suva')],
  ['BR', words('são paulo|sao paulo|rio de janeiro|brasília|brasilia')],
  ['MX', words('mexico city|guadalajara|monterrey')],
  ['AR', words('buenos aires')],
  ['CL', words('santiago')],
  ['CO', words('bogotá|bogota|medellín|medellin')],
  ['HT', words('port-au-prince')],
  ['KE', words('nairobi')],
  ['ET', words('addis ababa')],
  ['UG', words('kampala|entebbe')],
  ['TZ', words('dar es salaam|arusha')],
  ['CD', words('kinshasa|goma')],
  ['SS', words('juba')],
  ['SD', words('khartoum')],
  ['NG', words('lagos|abuja')],
  ['GH', words('accra')],
  ['SN', words('dakar')],
  ['ZA', words('johannesburg|cape town|pretoria')],
  ['MG', words('antananarivo')],
]

const US_STATE_CODES =
  'AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC'
/** ", CA" / ", NY 10001" — a US state code after a comma (case-sensitive: "Ca" is not California). */
export const US_STATE_SUFFIX = new RegExp(`,\\s*(${US_STATE_CODES})\\b`)
const US_COUNTRY_SUFFIX =
  /(?:,|\s[-–—]|\()\s*(?:us|usa|u\.s\.a?\.?|united states(?: of america)?)\.?\)?\s*$/i
const US_COUNTRY_PREFIX = /^(?:us|usa|u\.s\.a?\.?|united states(?: of america)?)\s*(?:,|[-–—:])/i

export const US_STATE_NAMES: Record<string, string> = {
  alabama: 'AL',
  alaska: 'AK',
  arizona: 'AZ',
  arkansas: 'AR',
  california: 'CA',
  colorado: 'CO',
  connecticut: 'CT',
  delaware: 'DE',
  florida: 'FL',
  georgia: 'GA',
  hawaii: 'HI',
  idaho: 'ID',
  illinois: 'IL',
  indiana: 'IN',
  iowa: 'IA',
  kansas: 'KS',
  kentucky: 'KY',
  louisiana: 'LA',
  maine: 'ME',
  maryland: 'MD',
  massachusetts: 'MA',
  michigan: 'MI',
  minnesota: 'MN',
  mississippi: 'MS',
  missouri: 'MO',
  montana: 'MT',
  nebraska: 'NE',
  nevada: 'NV',
  'new hampshire': 'NH',
  'new jersey': 'NJ',
  'new mexico': 'NM',
  'new york': 'NY',
  'north carolina': 'NC',
  'north dakota': 'ND',
  ohio: 'OH',
  oklahoma: 'OK',
  oregon: 'OR',
  pennsylvania: 'PA',
  'rhode island': 'RI',
  'south carolina': 'SC',
  'south dakota': 'SD',
  tennessee: 'TN',
  texas: 'TX',
  utah: 'UT',
  vermont: 'VT',
  virginia: 'VA',
  washington: 'WA',
  'west virginia': 'WV',
  wisconsin: 'WI',
  wyoming: 'WY',
  'district of columbia': 'DC',
  'puerto rico': 'PR',
}
// Longest names first so "West Virginia" is not read as "Virginia".
export const US_STATE_NAME_RE = words(
  Object.keys(US_STATE_NAMES)
    .sort((a, b) => b.length - a.length)
    .join('|')
)

/** US words and main cities with no state written ("Seattle", "Austin", "NYC"). */
export const US_CITY_STATES: [RegExp, string][] = [
  [
    words(
      'san francisco|bay area|palo alto|mountain view|sunnyvale|menlo park|san jose|santa clara|san mateo|redwood city|south san francisco|foster city|los angeles|san diego|cupertino|irvine|santa monica|oakland|berkeley|emeryville|sacramento'
    ),
    'CA',
  ],
  [words('new york city|nyc|manhattan|brooklyn'), 'NY'],
  [words('seattle|bellevue|kirkland|redmond'), 'WA'],
  [words('chicago'), 'IL'],
  [words('boston|cambridge,?\\s*(?:ma|massachusetts)'), 'MA'],
  [words('jersey city|hoboken|newark|princeton'), 'NJ'],
  [words('greenwich|stamford|norwalk'), 'CT'],
  [words('austin|dallas|houston|san antonio|plano'), 'TX'],
  [words('atlanta'), 'GA'],
  [words('denver|boulder'), 'CO'],
  [words('miami'), 'FL'],
  [words('philadelphia|pittsburgh'), 'PA'],
  [words('portland'), 'OR'],
  [words('detroit|ann arbor'), 'MI'],
  [words('minneapolis'), 'MN'],
  [words('phoenix|tempe|scottsdale'), 'AZ'],
  [words('salt lake city'), 'UT'],
  [words('charlotte|raleigh|durham'), 'NC'],
  [words('nashville'), 'TN'],
  [words('honolulu'), 'HI'],
  [words('arlington|mclean|reston|herndon'), 'VA'],
  [words('baltimore'), 'MD'],
  [words('columbus|cleveland|cincinnati'), 'OH'],
]
const US_WORDS = words(
  'united states(?: of america)?|usa|u\\.s\\.a?\\.?|washington,?\\s*d\\.?\\s?c\\.?'
)

/** Remote / anywhere with no place of its own. */
const NO_PLACE =
  /^(fully\s+)?(remote|anywhere|virtual|work from home|wfh|distributed|multiple locations?|various locations?|home[\s-]?based|tbd|n\/a)\b[\s,()\-–—:]*(us|usa|u\.s\.a?\.?|united states( of america)?|north america|americas|global|worldwide)?\)?\s*$/i
const REMOTE_WORD =
  /(?<![\p{L}\p{N}])(?:fully\s+)?(?:remote|anywhere|virtual|work from home|wfh|distributed|home[\s-]?based)(?![\p{L}\p{N}])/giu
const REGION_WORDS =
  /^(?:us|usa|u\.s\.a?\.?|united states(?: of america)?|north america|americas|emea|apac|latam|europe|eu|asia|global|worldwide|east|west|central|north|south|in|within|only|first|friendly|eligible|based|\s)+$/i

// CJK words have no spaces around them: matched anywhere.
const withCjk = (list: CountryWords[]): [string, RegExp, RegExp | null][] =>
  list.map(([code, re, cjk]) => [code, re, cjk ? new RegExp(cjk) : null])
const NAMES = withCjk(COUNTRY_NAMES)
const CITIES = withCjk(COUNTRY_CITIES)

function firstCountry(list: [string, RegExp, RegExp | null][], text: string): string | null {
  for (const [code, re, cjk] of list) {
    if (re.test(text) || cjk?.test(text)) return code
  }
  return null
}

/** A country named in the label (not a city): its code, or null. */
export function countryNamed(text: string | null | undefined): string | null {
  return firstCountry(NAMES, String(text || ''))
}

/** Is the whole label just a country name ("United States", "Germany", "US")? */
export function isBareCountry(label: string | null | undefined): boolean {
  const text = String(label || '')
    .replace(/[\s.,()]+$/g, '')
    .trim()
  if (!text) return false
  if (REGION_WORDS.test(text) && /(?<![\p{L}])(us|usa|u\.s\.a?|united states)/iu.test(text))
    return true
  for (const [, re] of COUNTRY_NAMES) {
    const m = re.exec(text)
    if (m && m[0].length === text.length) return true
  }
  return false
}

/**
 * Remote with no place of its own: "Remote", "Remote (US)", "US Remote", "Remote - Germany", "Anywhere". A label with
 * a city or state ("San Francisco, CA (Remote)") is a place.
 */
export function isRemoteOnly(label: string | null | undefined): boolean {
  const text = String(label || '').trim()
  if (!text) return false
  if (NO_PLACE.test(text)) return true
  if (!REMOTE_WORD.test(text)) return false
  REMOTE_WORD.lastIndex = 0
  const rest = text
    .replace(REMOTE_WORD, ' ')
    .replace(/[\s,()\-–—:|/]+/g, ' ')
    .trim()
  REMOTE_WORD.lastIndex = 0
  return !rest || REGION_WORDS.test(rest) || isBareCountry(rest)
}

/**
 * The ISO country of one place label, or null when it names no known place (empty, remote-only, "Tirana"-like
 * unknowns). US labels → 'US'; Hong Kong / Macau → 'CN'.
 *   1. ", USA" / "United States - …" → US;
 *   2. a country by name, else a main city ("Paris" → FR);
 *   3. a ", ST" US state code wins over a foreign city of another country ("Dublin, CA", "Paris, TX" → US), but not
 *      over the same country's code ("Berlin, DE" → DE, "Toronto, ON, CA" → CA);
 *   4. US state names and main US cities → US.
 */
export function placeCountry(label: string | null | undefined): string | null {
  const text = String(label || '').trim()
  if (!text || isRemoteOnly(text)) return null
  if (US_COUNTRY_SUFFIX.test(text) || US_COUNTRY_PREFIX.test(text)) return 'US'
  const foreign = countryNamed(text) || firstCountry(CITIES, text)
  const state = text.match(US_STATE_SUFFIX)?.[1]
  if (state && foreign !== state) return 'US'
  if (foreign) return foreign
  if (
    US_WORDS.test(text) ||
    US_STATE_NAME_RE.test(text) ||
    US_CITY_STATES.some(([re]) => re.test(text))
  )
    return 'US'
  return null
}

/**
 * The labels of a job that are real places: remote-only ones dropped, and when the job is also remote, a bare country
 * ("United States | Remote" = remote anywhere in the US) is not a place either.
 */
export function realPlaces(labels: readonly unknown[] | null | undefined): string[] {
  const list = (Array.isArray(labels) ? labels : [])
    .map((l) => String(l || '').trim())
    .filter(Boolean)
  const remote = list.some(isRemoteOnly)
  return list.filter((l) => !isRemoteOnly(l) && !(remote && isBareCountry(l)))
}

/** Distinct ISO countries of a posting's places, in order. */
export function postingCountries(regions: readonly unknown[] | null | undefined): string[] {
  const out: string[] = []
  for (const region of realPlaces(regions)) {
    const code = placeCountry(region)
    if (code && !out.includes(code)) out.push(code)
  }
  return out
}

/**
 * May this already-saved posting be shown (and counted)? Yes when one of its countries is covered, or when none of its
 * places is a known country (an odd US label is not lost) — but not when every place is remote-only.
 * No regions at all → shown (unknown).
 */
export function isPostingCountryCovered(regions: readonly unknown[] | null | undefined): boolean {
  const list = (Array.isArray(regions) ? regions : []).filter(
    (r): r is string => typeof r === 'string' && !!r.trim()
  )
  if (!list.length) return true
  const places = realPlaces(list)
  if (!places.length) return false
  const countries = postingCountries(places)
  return !countries.length || countries.some(isAllowedPostingCountry)
}

/** The ISO country code of one region label, or null when unknown (kept for older callers). */
export function regionIsoCountry(label: string | null | undefined): string | null {
  return placeCountry(label)
}

/** The posting's countries for the apps' country filter: covered ones only (owner 2026-12-15). */
export function postingFilterCountries(regions: readonly unknown[] | null | undefined): string[] {
  return postingCountries(regions).filter(isAllowedPostingCountry)
}
