import type { Locale } from '@lib/i18n/locales'

/**
 * misaeng.com 사이트 설정. 회사 페이지(영어) + 도시 서비스(한국어 기본, 영어)
 * 화면 코드는 `BRAND_CONFIG` 값만 읽는다.
 */
export type BrandConfig = {
  name: string
  /** 정식 사이트 주소 (끝 슬래시 없음) */
  siteUrl: string
  /** 항상 운영 도메인 (NEXT_PUBLIC_SITE_URL과 무관). 메일 링크 등에 쓴다 */
  productionUrl: string
  /** 도시 서비스에서 고를 수 있는 언어 */
  serviceLocales: readonly Locale[]
  /** URL 접두사 없이 보여 주는 언어 (`/nyc/...`). 나머지는 `/en/nyc/...` */
  serviceDefaultLocale: Locale
  /** 검색에 노출하는 언어. 나머지는 noindex */
  indexedLocales: readonly Locale[]
  /** 지원하지 않는 언어를 고른 사용자에게 보여 줄 언어 */
  fallbackLocale: Locale
  /** 브랜드 색. globals.css의 `--brand` 토큰과 같아야 한다 (OG 이미지 등 CSS 밖에서 쓸 때) */
  colors: { brand: string; brandHover: string }
  /** 로고·아이콘 (public/ 경로) */
  assets: {
    /** 가로형 로고 (헤더) */
    banner: { src: string; width: number; height: number }
    /** 정사각형 아이콘 (로딩, 푸터) */
    square: string
    favicon: string
  }
}

export const BRAND_CONFIG: BrandConfig = {
  name: 'Misaeng',
  siteUrl: siteUrlFromEnv('https://misaeng.com'),
  productionUrl: 'https://misaeng.com',
  serviceLocales: ['ko', 'en'],
  serviceDefaultLocale: 'ko',
  indexedLocales: ['ko'],
  fallbackLocale: 'en',
  colors: { brand: '#F64310', brandHover: '#d93a0e' },
  assets: {
    banner: { src: '/banner.png', width: 560, height: 120 },
    square: '/img/logo_square.png',
    favicon: '/favicon.ico',
  },
}

function siteUrlFromEnv(fallback: string) {
  return (process.env.NEXT_PUBLIC_SITE_URL?.trim() || fallback).replace(/\/+$/, '')
}

/** 서비스 경로. `serviceLocalePath('en', '/nyc')` → `/en/nyc`, 기본 언어(ko)는 접두사 없음 */
export function serviceLocalePath(locale: Locale, path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`
  if (locale === BRAND_CONFIG.serviceDefaultLocale) return normalized
  return normalized === '/' ? `/${locale}` : `/${locale}${normalized}`
}

export function isServiceLocale(locale: Locale): boolean {
  return BRAND_CONFIG.serviceLocales.includes(locale)
}

/** 사용자가 고른 언어를 서비스 언어로 바꾼다. vi → en */
export function resolveServiceLocale(locale: Locale | null | undefined): Locale {
  if (!locale) return BRAND_CONFIG.serviceDefaultLocale
  return BRAND_CONFIG.serviceLocales.includes(locale) ? locale : BRAND_CONFIG.fallbackLocale
}
