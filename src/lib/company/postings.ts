import type { PostingPay, PreviousPay } from '@lib/company/postingPay'
import type { MinDegree } from '@lib/company/postingList'
import type { ContentI18n } from '@lib/translations/content'
import type { CityId } from '@lib/constants/cities'
import type { DegreeLevel, JobFunction } from '@lib/constants/postingCopy'

/** 사용자에게 보이는 채용 공고 (승인된 인턴·신입·경력 공고) */
export type PostingLevel = 'intern' | 'new_grad' | 'experienced'

/** 학생 대상 레벨. 경력(experienced) 공고를 모르는 예전 앱에는 이 레벨만 보낸다 (/api/postings ?levels=all 이 없을 때). */
export const STUDENT_POSTING_LEVELS: PostingLevel[] = ['intern', 'new_grad']
export type WorkArrangement = 'onsite' | 'hybrid' | 'remote' | 'unknown'

export type PublicPosting = {
  id: string
  /**
   * 링크만 있는 공고 (국제기구, owner 2026-12-14, src/lib/jobs/linkOnly.ts): 기관의 영어 제목·지역·레벨·마감일·공식 링크만
   * 있고 요약·번역이 없다 (summary 항목은 모두 비어 있음). 화면은 요약 대신 "공식 페이지에서 확인" 안내를 보여 준다.
   */
  linkOnly: boolean
  company: { id: string; slug: string; name: string; logoUrl: string | null; industry: string }
  title: string
  level: PostingLevel
  /**
   * 인턴 시작 시즌 "YYYY-season" (season: spring|summer|fall|winter), 예: "2026-summer".
   * 인턴 공고만, 모르면 null. src/lib/jobs/internTerm.ts
   */
  internTerm: string | null
  /** null: 직무 분류 전 (job_posting_function.sql 실행 전) */
  jobFunction: JobFunction | null
  workArrangement: WorkArrangement
  regions: string[]
  /** ISO countries of `regions` ("US", "KR", "GB" …; HK / Macau → CN) for the apps' country filter, owner 12-14; covered countries only (12-15) */
  countries: string[]
  summary: {
    overview: string[]
    qualifications: string[]
    /** 우대 사항 (상세 요약, 2026-11~). 예전 요약은 빈 배열 */
    preferred: string[]
    /** 급여 (공고에 있을 때만), 예: "연봉 $120,000–$150,000 (뉴욕 기준)" */
    compensation: string | null
    /** 복지·혜택 (공고에 있을 때만) */
    benefits: string[]
    workType: string
    location: string
    /** 지원 팁 (수시 심사, 지원 횟수 제한, 제출 서류 등) */
    applyNotes: string[]
    /** 빨리 지원할수록 유리 (수시 심사 등) */
    earlyApply: boolean
    /** 상시 모집 (마감일 없이 채용될 때까지) — 마감일을 모르는 것과는 다르다 */
    alwaysOpen: boolean
    /** 지원 대상: 학부생 / 대학원생 / 둘 다 / 공고에 없음 */
    degree: DegreeLevel
    /** 지원 팁에 "빨리 지원할수록 유리" 내용이 이미 있음 (같은 말을 두 번 하지 않게) */
    earlyApplyMentioned?: boolean
  }
  /** 공고에 "비자 스폰서십 불가" 문구가 있음 */
  noSponsorship: boolean
  /** 자동 태그: korean_preferred(한국어 우대), korea_based(한국 근무), intern, new_grad */
  tags: string[]
  /** 지원 마감일 "YYYY-MM-DD" (없으면 null). 마감이 지난 공고는 내려오지 않는다. */
  applyBy: string | null
  applyUrl: string
  postedAt: number
  /** 급여 단위·범위 (요약에 저장된 숫자, 없으면 급여 문장에서 추정, 없으면 null). src/lib/company/postingPay.ts */
  pay?: PostingPay | null
  /** 지원 가능 학력 (앱 필터): 요약에 저장된 값, 없으면 제목·자격요건에서 추정. src/lib/company/postingList.ts */
  minDegree?: MinDegree
  /** 같은 포지션의 지난 시즌 공고 급여 (연도만 다른 제목, 최근 시즌부터) */
  previousPay?: PreviousPay[]
  /** 마감된 공고 목록(?closed=1)에서만: 마감된 때 (ms) */
  closedAt?: number | null
  /** 요약을 보는 언어로 바꾼 상태 (API 응답에만 있음, src/lib/translations/postings.ts) */
  i18n?: ContentI18n
}

/** 도시 사이트별로 먼저 보여 줄 지역 (영문 "New York, NY"와 한국어 "뉴욕 (New York, NY)" 모두) */
const CITY_REGION_PATTERNS: Record<CityId, RegExp> = {
  nyc: /new york|\bnyc\b|manhattan|brooklyn|뉴욕/i,
  boston: /boston|cambridge, ma|providence|보스턴|프로비던스/i,
  dc: /washington,? d\.?c\b|, dc\b|arlington, va|alexandria, va|bethesda|mclean|reston|워싱턴 ?d\.?c/i,
}

/** 보고 있는 도시의 지역을 맨 앞으로 (나머지 순서는 그대로) */
export function cityFirst(regions: string[], city: CityId): string[] {
  const pattern = CITY_REGION_PATTERNS[city]
  if (!pattern) return regions
  return [...regions.filter((r) => pattern.test(r)), ...regions.filter((r) => !pattern.test(r))]
}

/** 요약의 지역 문장 "샬럿 (Charlotte, NC) · 뉴욕 (New York, NY)"도 같은 규칙으로 */
export function cityFirstText(text: string, city: CityId): string {
  const parts = text.split(/\s+·\s+/)
  return parts.length > 1 ? cityFirst(parts, city).join(' · ') : text
}

/** 미국 동부 기준 오늘 "YYYY-MM-DD" */
export function todayInNewYork(now = new Date()) {
  return now.toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
}

/** 마감일까지 남은 날 (오늘 마감이면 0, 지났으면 음수) */
export function daysUntil(isoDate: string, today = todayInNewYork()) {
  const toUtc = (d: string) => {
    const [y, m, day] = d.split('-').map(Number)
    return Date.UTC(y, m - 1, day)
  }
  return Math.round((toUtc(isoDate) - toUtc(today)) / 86_400_000)
}

/** "공고 원문 보기" 클릭 1건 기록. 실패해도 링크 이동은 막지 않는다. */
export function trackPostingClick(postingId: string) {
  const url = `/api/postings/${encodeURIComponent(postingId)}/click`
  try {
    if (navigator.sendBeacon?.(url, new Blob(['{}'], { type: 'application/json' }))) return
  } catch {
    // fall through
  }
  void fetch(url, { method: 'POST', keepalive: true }).catch(() => {})
}

/** 전체 공고, 또는 company(slug)가 있으면 그 회사 공고만 */
export async function fetchPostings(city: CityId, company?: string): Promise<PublicPosting[]> {
  return (await fetchPostingsWithMore(city, company)).postings
}

/** 회사 공고 + 그 회사의 공식 채용 검색 링크 ("더 많은 공고는 …", 관리자가 등록한 감시 검색) */
export async function fetchPostingsWithMore(
  city: CityId,
  company?: string,
): Promise<{ postings: PublicPosting[]; moreUrl: string | null }> {
  // levels=all: 경력 공고 포함 (이 웹은 경력 칩을 안다)
  const params = new URLSearchParams({ city, levels: 'all' })
  if (company) params.set('company', company)
  const res = await fetch(`/api/postings?${params}`, { cache: 'no-store' })
  const data = (await res.json().catch(() => ({}))) as {
    postings?: PublicPosting[]
    moreUrl?: string | null
    error?: string
  }
  // 서버 메시지가 없으면 빈 메시지 — 화면이 현재 언어의 기본 문구를 보여 준다
  if (!res.ok) throw new Error(data.error || '')
  return { postings: data.postings ?? [], moreUrl: data.moreUrl ?? null }
}

/** 공고 목록 구분 필터: 레벨(인턴·신입·경력)과 태그(한국어 우대·한국 근무) 중 하나 */
export type PostingKind = 'all' | 'intern' | 'new_grad' | 'experienced' | 'korean_preferred' | 'korea_based'

export function matchesKind(posting: PublicPosting, kind: PostingKind) {
  if (kind === 'all') return true
  if (kind === 'intern' || kind === 'new_grad' || kind === 'experienced') return posting.level === kind
  return posting.tags.includes(kind)
}

/**
 * 공고 원문을 Google 번역으로 여는 주소 (원문은 저장·재게시하지 않고, 읽는 사람의 브라우저가 번역해서 본다).
 * 영어 화면에서는 null (원문이 대부분 영어).
 */
export function translatedPostingUrl(url: string, locale: string): string | null {
  if (!url || locale === 'en') return null
  return `https://translate.google.com/translate?sl=auto&tl=${encodeURIComponent(locale)}&u=${encodeURIComponent(url)}`
}
