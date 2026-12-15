/**
 * Personal-info guard at submit (owner 2026-12-15, legal safety): reviews, Q&A, comments, 맛집 / 중고거래 posts must not
 * carry other people's (or the author's own) contact details or identifiers. The routes answer
 * 400 { error, code: PERSONAL_INFO_CODE, kinds, samples } and the composer asks the author to remove / mask them.
 *
 * Regex only (cheap, no Claude call). Deliberately conservative — every rule needs a strong shape or context, so
 * ordinary posts (dates "2026-01-29", prices, years, zip codes, salaries, req ids, company HQ addresses, "이번 면접관")
 * pass:
 *   phone    US "(212) 555-1234" / "212-555-1234" / "212.555.1234" / "+1 212 555 1234", KR "010-1234-5678" /
 *            "01012345678", international "+82 10 1234 5678". A run of 10+ bare digits is not a phone (ids, numbers).
 *            Not checked on 맛집 (a restaurant's number is public business info).
 *   email    name@domain.tld (also "name [at] domain [dot] com"). Misaeng's own addresses are allowed.
 *   ssn      US SSN "123-45-6789", KR 주민등록번호 "900101-1234567".
 *   address  a street address WITH a home unit ("123 Main St Apt 4B", "#12C", "101동 1203호") — a person's home, not
 *            an office ("200 West St" alone passes). `kind: 'food' | 'market'` skip this rule (places / pickup spots).
 *   name     a private person's name next to an interview role: "interviewer John Smith", "my recruiter was Jane Doe",
 *            "Mr. Kim", "면접관 김철수", "김철수 팀장", "김철수님". Only checked on reviews / Q&A / comments.
 * Masked text passes: "010-****-5678", "김OO 팀장", "J. S.", "Mr. K".
 */

export const PERSONAL_INFO_CODE = 'PERSONAL_INFO'

export type PersonalInfoKind = 'phone' | 'email' | 'ssn' | 'address' | 'name'

/** What is being checked: names only on reviews / Q&A / comments, home addresses not on 맛집 / 중고거래. */
export type PersonalInfoScope = 'review' | 'qna' | 'comment' | 'food' | 'market' | 'post'

export type PersonalInfoHit = {
  kind: PersonalInfoKind
  /** The matched text with most characters masked (safe to echo back / log) */
  sample: string
}

const ALLOWED_EMAIL_DOMAINS = ['misaeng.com', 'ellieo.com', 'ellieo.io', 'example.com']

const PHONE_PATTERNS: RegExp[] = [
  // +1 / +82 / +84 … international with separators
  /(?<![\w+])\+\d{1,3}[\s.-]?\(?\d{1,4}\)?(?:[\s.-]?\d{2,4}){2,3}(?!\w)/g,
  // US (212) 555-1234 / 212-555-1234 / 212.555.1234 / 212 555 1234
  /(?<![\w-])\(?[2-9]\d{2}\)?[\s.-]\d{3}[\s.-]\d{4}(?![\w-])/g,
  // KR mobile 010-1234-5678 / 010 1234 5678 / 01012345678
  /(?<!\d)01[016789][\s.-]?\d{3,4}[\s.-]?\d{4}(?!\d)/g,
  // KR landline 02-123-4567 / 031-1234-5678
  /(?<![\w-])0(?:2|[3-6][1-5])-\d{3,4}-\d{4}(?![\w-])/g,
]

const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
const OBFUSCATED_EMAIL = /[A-Za-z0-9._%+-]{2,}\s*[([]\s*at\s*[)\]]\s*[A-Za-z0-9-]+\s*[([]\s*dot\s*[)\]]\s*[A-Za-z]{2,}/gi

const SSN_PATTERNS: RegExp[] = [
  /(?<![\d-])\d{3}-\d{2}-\d{4}(?![\d-])/g,
  // 주민등록번호 YYMMDD-[1-8]XXXXXX
  /(?<!\d)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\s?-\s?[1-8]\d{6}(?!\d)/g,
]

const STREET_SUFFIX =
  '(?:st|street|ave|avenue|rd|road|blvd|boulevard|dr|drive|ln|lane|pl|place|ct|court|way|ter|terrace|pkwy|parkway|hwy|sq|square)'
const UNIT = '(?:apt|apartment|unit|suite|ste|fl|floor|#)'
const ADDRESS_PATTERNS: RegExp[] = [
  // 123 Main St, Apt 4B / 45-12 Union St #3F / 10 W 66th St Unit 12C
  new RegExp(
    `\\b\\d{1,6}(?:-\\d{1,4})?\\s+(?:[NSEW]\\.?\\s+)?(?:[A-Za-z0-9]+\\.?\\s+){1,4}${STREET_SUFFIX}\\.?,?\\s+${UNIT}\\.?\\s*[A-Za-z0-9-]{1,6}\\b`,
    'gi',
  ),
  // 101동 1203호 (apartment block + unit)
  /\d{1,4}\s?동\s?\d{1,5}\s?호/g,
  // 서울시 … 로/길 12, 3층? → only with 호 (a home unit): "역삼로 123 4층" passes, "역삼로 12 301호" is caught
  /[가-힣]+(?:로|길)\s?\d{1,4}(?:-\d{1,4})?(?:\s?,)?\s?\d{1,5}\s?호/g,
]

/** Words that look like a capitalized name after a role word but are not one. */
const NOT_NAMES = new Set(
  [
    'korean', 'american', 'chinese', 'japanese', 'vietnamese', 'indian', 'asian', 'european', 'english', 'french',
    'german', 'spanish', 'thai', 'taiwanese', 'filipino', 'canadian', 'british', 'mexican', 'brazilian',
    'senior', 'junior', 'principal', 'lead', 'head', 'chief', 'staff', 'associate', 'director', 'manager', 'vp',
    'svp', 'analyst', 'engineer', 'partner', 'recruiter', 'interviewer', 'team', 'hr', 'the', 'a', 'an', 'my', 'our',
    'his', 'her', 'their', 'very', 'really', 'super', 'quite', 'so', 'nice', 'kind', 'friendly', 'rude', 'late',
    'from', 'at', 'in', 'on', 'of', 'for', 'with', 'and', 'or', 'but', 'who', 'that', 'this', 'it', 'he', 'she', 'they',
    'was', 'is', 'were', 'are', 'had', 'has', 'asked', 'said', 'told', 'gave', 'called', 'named', 'also', 'then',
    'zoom', 'teams', 'google', 'meet', 'hackerrank', 'codesignal', 'hirevue', 'linkedin', 'phone', 'video', 'onsite',
    'online', 'final', 'first', 'second', 'third', 'round', 'technical', 'behavioral', 'case', 'superday', 'coding',
    'product', 'software', 'data', 'sales', 'marketing', 'finance', 'investment', 'banking', 'consulting', 'tech',
    'new', 'york', 'nyc', 'sf', 'la', 'boston', 'seattle', 'chicago', 'korea', 'seoul', 'usa', 'us', 'uk',
    'mr', 'ms', 'mrs', 'dr', 'professor', 'prof', 'sir', 'madam', 'yes', 'no', 'ok', 'okay', 'thanks', 'thank',
  ].map((word) => word.toLowerCase()),
)

const EN_ROLE =
  '(?:interviewer|recruiter|hiring\\s+manager|hr\\s+(?:rep|manager|partner)|talent\\s+(?:partner|acquisition)|interviewed\\s+by|spoke\\s+with|talked\\s+(?:to|with)|met\\s+with)'
// "interviewer John Smith", "my recruiter was Jane Doe", "interviewed by Jane Doe", "recruiter, Jane Doe"
const EN_ROLE_NAME = new RegExp(
  `\\b${EN_ROLE}\\s*(?:,|:|\\(|was|is|named|called)?\\s*(?:was\\s+|is\\s+|named\\s+|called\\s+)?([A-Z][a-z]{1,15}(?:[\\s-][A-Z][a-z]{1,20})?)`,
  'g',
)
// "Mr. Kim", "Ms Park", "Dr. Smith" (a single masked initial "Mr. K" passes)
const EN_TITLE_NAME = /\b(?:Mr|Ms|Mrs|Miss|Dr)\.?\s+([A-Z][a-z]{1,20})\b/g

// 3-syllable Korean name = a common surname + 2 syllables
const SURNAMES =
  '김이박최정강조윤장임한오서신권황안송류유전홍고문양손배백허남심노하곽성차주우구민진나지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용예경봉사부'
const KO_ROLE_AFTER = '(?:팀장|부장|과장|차장|대리|실장|이사|상무|전무|본부장|매니저|면접관|리크루터|선임|책임|수석|님|씨)'
const KO_ROLE_BEFORE = '(?:면접관|리크루터|인사\\s?담당자|채용\\s?담당자|인사팀|담당자|매니저|팀장)'
// 김철수 팀장 / 김철수님 / 김철수 씨
const KO_NAME_ROLE = new RegExp(`(?<![가-힣])([${SURNAMES}][가-힣]{2})\\s?${KO_ROLE_AFTER}`, 'g')
// 면접관 김철수 / 면접관은 김철수 / 담당자: 김철수
const KO_ROLE_NAME = new RegExp(
  `${KO_ROLE_BEFORE}(?:은|는|이|가)?\\s?[:(]?\\s?([${SURNAMES}][가-힣]{2})(?=님|씨|\\s|[.,!?)]|이었|였|이셨|셨|$)`,
  'g',
)
/** 3-syllable words that start with a surname syllable but are not names. */
const KO_NOT_NAMES = new Set([
  '이번주', '이번에', '지원자', '우리팀', '신입사', '전화로', '고객사', '인사팀', '현지인', '한국인', '미국인', '중국인',
  '일본인', '외국인', '지원서', '최종면', '정규직', '계약직', '전문가', '전체적', '전반적', '기본적', '구체적', '조금씩',
  '조용히', '정말로', '정확히', '한국어', '영어로', '한명이', '두명이', '세명이', '여러명', '다른분', '이분이', '그분이',
  '저분이', '원래는', '성격이', '유학생', '주니어', '시니어', '기술면', '임원면', '실무진', '실무자', '부서장', '본부장',
  '사업부', '경력직', '신입이', '인턴십', '박사님', '석사님', '교수님', '선배님', '후배님', '대표님', '사장님', '고객님',
  '선생님', '이사님', '전무님', '상무님', '부장님', '과장님', '차장님', '대리님', '팀장님', '실장님', '매니저', '담당자',
  '김치찌', '한식당', '강남역', '신논현', '정자역', '서울역', '부산역', '이력서', '자기소', '추천인', '지인이', '면접관',
])

function maskSample(text: string): string {
  const value = text.trim()
  if (value.length <= 2) return '*'.repeat(value.length)
  const keep = Math.max(1, Math.floor(value.length / 4))
  return `${value.slice(0, keep)}${value.slice(keep).replace(/[^\s@.\-()]/g, '*')}`
}

function collectStrings(value: unknown, out: string[], depth = 0) {
  if (depth > 5 || value == null) return
  if (typeof value === 'string') {
    if (!/^https?:\/\//i.test(value.trim())) out.push(value)
    return
  }
  if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, out, depth + 1)
    return
  }
  if (typeof value === 'object') {
    for (const item of Object.values(value as Record<string, unknown>)) collectStrings(item, out, depth + 1)
  }
}

function htmlToText(text: string): string {
  return text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
}

/** Strips links (a URL's digits / @ are not contact details) */
function withoutUrls(text: string): string {
  return text.replace(/\b(?:https?:\/\/|www\.)\S+/gi, ' ')
}

function push(hits: PersonalInfoHit[], kind: PersonalInfoKind, match: string) {
  if (hits.length >= 8) return
  const sample = maskSample(match)
  if (!hits.some((hit) => hit.kind === kind && hit.sample === sample)) hits.push({ kind, sample })
}

function digitsOf(text: string) {
  return text.replace(/\D/g, '')
}

/** All personal-info hits in one text (normalized: NFKC, HTML stripped, links removed). */
export function findPersonalInfoInText(raw: string, scope: PersonalInfoScope = 'post'): PersonalInfoHit[] {
  const text = withoutUrls(htmlToText(String(raw || '').normalize('NFKC')))
  if (!text.trim()) return []
  const hits: PersonalInfoHit[] = []

  for (const pattern of SSN_PATTERNS) {
    for (const match of text.matchAll(pattern)) push(hits, 'ssn', match[0])
  }
  const ssnDigits = new Set(hits.filter((hit) => hit.kind === 'ssn').map((hit) => digitsOf(hit.sample)))

  // 맛집: a restaurant's phone number is public business info, not a person's
  for (const pattern of scope === 'food' ? [] : PHONE_PATTERNS) {
    for (const match of text.matchAll(pattern)) {
      const value = match[0]
      const digits = digitsOf(value)
      // a masked number ("010-****-5678") has stars, not digits, in the middle → too few digits to match
      if (digits.length < 9 || digits.length > 15) continue
      // dates like 2026-01-29 / 2026.1.29 never reach 9 digits; a year range "2023 - 2025 2026" is not a phone
      if (/^(?:19|20)\d{2}[\s.-](?:19|20)\d{2}/.test(value.trim())) continue
      if (ssnDigits.has(digits)) continue
      push(hits, 'phone', value)
    }
  }

  for (const match of text.matchAll(EMAIL_PATTERN)) {
    const domain = match[0].split('@')[1]?.toLowerCase() ?? ''
    if (ALLOWED_EMAIL_DOMAINS.some((allowed) => domain === allowed || domain.endsWith(`.${allowed}`))) continue
    push(hits, 'email', match[0])
  }
  for (const match of text.matchAll(OBFUSCATED_EMAIL)) push(hits, 'email', match[0])

  if (scope !== 'food' && scope !== 'market') {
    for (const pattern of ADDRESS_PATTERNS) {
      for (const match of text.matchAll(pattern)) push(hits, 'address', match[0])
    }
  }

  if (scope === 'review' || scope === 'qna' || scope === 'comment') {
    for (const match of text.matchAll(EN_ROLE_NAME)) {
      const name = match[1]
      const words = name.split(/[\s-]/)
      if (words.some((word) => NOT_NAMES.has(word.toLowerCase()))) continue
      push(hits, 'name', match[0])
    }
    for (const match of text.matchAll(EN_TITLE_NAME)) {
      if (NOT_NAMES.has(match[1].toLowerCase())) continue
      push(hits, 'name', match[0])
    }
    for (const pattern of [KO_NAME_ROLE, KO_ROLE_NAME]) {
      for (const match of text.matchAll(pattern)) {
        const name = match[1]
        // a word ending in a particle ("연락이", "면접을") is not a name
        if (KO_NOT_NAMES.has(name) || /[이가을를은는에도로와과의]$/.test(name)) continue
        push(hits, 'name', match[0])
      }
    }
  }
  return hits
}

/** Checks every string inside the given values (title, body HTML, timeline steps, tips, menu items…). */
export function findPersonalInfo(scope: PersonalInfoScope, ...values: unknown[]): PersonalInfoHit[] {
  const texts: string[] = []
  for (const value of values) collectStrings(value, texts)
  const hits: PersonalInfoHit[] = []
  for (const text of texts) {
    for (const hit of findPersonalInfoInText(text, scope)) {
      if (hits.length >= 8) break
      if (!hits.some((item) => item.kind === hit.kind && item.sample === hit.sample)) hits.push(hit)
    }
  }
  return hits
}

/** Distinct kinds in a stable order (phone, email, ssn, address, name). */
export function personalInfoKinds(hits: PersonalInfoHit[]): PersonalInfoKind[] {
  const order: PersonalInfoKind[] = ['phone', 'email', 'ssn', 'address', 'name']
  return order.filter((kind) => hits.some((hit) => hit.kind === kind))
}
