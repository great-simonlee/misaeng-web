import { NextResponse, type NextRequest } from 'next/server'

import { BRAND_CONFIG, isServiceLocale, resolveServiceLocale, serviceLocalePath } from '@lib/brand'
import { isCityId } from '@lib/constants/cities'
import {
  isLocale,
  LOCALE_COOKIE,
  parseLocale,
  REMOVED_LOCALE_PREFIXES,
  type Locale,
} from '@lib/i18n/locales'

/**
 * 서비스 언어 라우팅 + 검색 신호.
 *
 * URL
 * - `/nyc/...`      → 기본 언어(ko). 내부적으로 `/ko/nyc/...`로 rewrite
 * - `/en/nyc/...`   → 그 언어. 기본 언어 접두사(`/ko/nyc`)는 접두사 없는 주소로 308
 * - 지원하지 않는 언어(`/vi/nyc`)는 대체 언어로 308
 * - 삭제한 언어(`/ja`, `/zh-CN`, `/zh-TW`, `/id`)는 같은 경로의 대체 언어 주소로 301
 *
 * 언어 선택 (접두사 없는 주소로 들어왔을 때만)
 * 1. 언어 쿠키 — 언어 메뉴·마이페이지·가입에서 고른 언어
 * 2. 같은 사이트의 이전 페이지 언어(Referer) — 접두사 없이 만든 링크를 눌러도 언어가 유지되게
 * 브라우저 언어로 자동 이동하지 않는다 (기본 언어 고정 + 검색 로봇은 쿠키 없이 기본 언어를 본다).
 *
 * 검색 (HTTP Link 헤더)
 * - 검색에 노출하는 언어(`indexedLocales`)만 canonical·hreflang을 단다
 */

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  const segments = pathname.split('/').filter(Boolean)
  const first = segments[0]

  const removed = removedLocalePrefix(first)
  if (removed) {
    const rest = `/${segments.slice(1).join('/')}`
    // 도시 서비스 경로는 대체 언어로, 그 밖의 경로는 접두사만 뗀다
    const target =
      rest === '/' || isCityId(segments[1])
        ? serviceLocalePath(BRAND_CONFIG.fallbackLocale, rest === '/' ? '/nyc' : rest)
        : rest
    return redirectTo(request, target, 301)
  }

  if (isLocale(first)) {
    const rest = `/${segments.slice(1).join('/')}`
    if (!isCityId(segments[1])) {
      // `/vi` 단독 → 그 언어의 기본 도시
      if (segments.length === 1) return redirectTo(request, `/${first}/nyc`, 307)
      return NextResponse.next()
    }
    if (!isServiceLocale(first)) {
      return redirectTo(request, serviceLocalePath(resolveServiceLocale(first), rest), 308)
    }
    if (first === BRAND_CONFIG.serviceDefaultLocale) {
      return redirectTo(request, rest, 308)
    }
    return withSearchHeaders(NextResponse.next(), first, rest)
  }

  if (isCityId(first)) {
    const chosen = request.method === 'GET' ? preferredLocale(request) : null
    if (chosen && chosen !== BRAND_CONFIG.serviceDefaultLocale) {
      return redirectTo(request, `/${chosen}${pathname}`, 307)
    }
    const url = request.nextUrl.clone()
    url.pathname = `/${BRAND_CONFIG.serviceDefaultLocale}${pathname}`
    return withSearchHeaders(
      NextResponse.rewrite(url),
      BRAND_CONFIG.serviceDefaultLocale,
      pathname,
    )
  }

  return NextResponse.next()
}

function removedLocalePrefix(segment: string | undefined) {
  if (!segment) return null
  const lower = segment.toLowerCase()
  return REMOVED_LOCALE_PREFIXES.find((code) => code.toLowerCase() === lower) ?? null
}

function redirectTo(request: NextRequest, pathname: string, status: 301 | 307 | 308) {
  const url = request.nextUrl.clone()
  url.pathname = pathname
  return NextResponse.redirect(url, status)
}

function preferredLocale(request: NextRequest): Locale | null {
  const fromCookie = parseLocale(request.cookies.get(LOCALE_COOKIE)?.value)
  if (fromCookie) return resolveServiceLocale(fromCookie)

  const referer = request.headers.get('referer')
  if (!referer) return null
  try {
    const ref = new URL(referer)
    if (ref.host !== request.nextUrl.host) return null
    const refFirst = ref.pathname.split('/').filter(Boolean)[0]
    return isLocale(refFirst) && isServiceLocale(refFirst) ? refFirst : null
  } catch {
    return null
  }
}

/** `path`는 언어 접두사를 뗀 서비스 경로 (`/nyc/food/123`) */
function withSearchHeaders(response: NextResponse, locale: Locale, path: string) {
  const links: string[] = []

  const site = BRAND_CONFIG.siteUrl
  if (BRAND_CONFIG.indexedLocales.includes(locale)) {
    links.push(`<${site}${serviceLocalePath(locale, path)}>; rel="canonical"`)
  }

  for (const alt of BRAND_CONFIG.indexedLocales) {
    links.push(`<${site}${serviceLocalePath(alt, path)}>; rel="alternate"; hreflang="${alt}"`)
  }
  links.push(
    `<${site}${serviceLocalePath(BRAND_CONFIG.serviceDefaultLocale, path)}>; rel="alternate"; hreflang="x-default"`,
  )

  response.headers.set('Link', links.join(', '))
  return response
}

export const config = {
  // API·정적 파일·Next 내부 경로는 건너뛴다
  matcher: ['/((?!api|_next|.*\\..*).*)'],
}
