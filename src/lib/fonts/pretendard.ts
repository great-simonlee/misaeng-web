import localFont from 'next/font/local'

/**
 * 사이트 기본 글꼴 (Pretendard, 자체 호스팅). 두 벌로 나눈다 (2026-12-08, 페이지가 깜빡이던 문제):
 *
 * 1. pretendardLatin — 영문·숫자·기호만 담은 서브셋(굵기당 약 32KB, unicode-range Latin). preload해서 첫 화면 전에
 *    도착하므로 영문은 처음부터 Pretendard로 그려진다. 만든 방법: fontTools subset, 아래 unicode-range.
 * 2. pretendard — 한글 전체(굵기당 약 0.8MB). display 'optional': 첫 화면까지 오지 않았으면 그 페이지는 시스템 한글
 *    글꼴로 두고 바꾸지 않는다(다음 방문부터 캐시된 Pretendard). 예전 'swap'은 굵기마다 도착할 때 글자가 다시
 *    그려져 깜빡였다.
 *
 * 글꼴 스택은 Latin → 전체 순서 (globals.css --font-sans). 영문만 있는 페이지는 한글 파일을 받지 않는다.
 */

// Font loader options must be literals: the Latin range below is the one the subsets were made with (fontTools
// subset --unicodes, Google Fonts "latin" range); keep both in step.

export const pretendardLatin = localFont({
  src: [
    { path: './Pretendard-Light-latin.woff2', weight: '300', style: 'normal' },
    { path: './Pretendard-Regular-latin.woff2', weight: '400', style: 'normal' },
    { path: './Pretendard-Medium-latin.woff2', weight: '500', style: 'normal' },
    { path: './Pretendard-SemiBold-latin.woff2', weight: '600', style: 'normal' },
    { path: './Pretendard-Bold-latin.woff2', weight: '700', style: 'normal' },
    { path: './Pretendard-Black-latin.woff2', weight: '900', style: 'normal' },
  ],
  variable: '--font-pretendard-latin',
  display: 'swap',
  preload: true,
  declarations: [{ prop: 'unicode-range', value: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+2000-206F, U+20AC, U+2122, U+2190-2193, U+2212, U+2215, U+FEFF, U+FFFD' }],
  // No fallback list here: system fonts have Hangul and would win over the full Pretendard below (only next/font's
  // metric-matched Arial, which has no Hangul, comes before it)
})

export const pretendard = localFont({
  src: [
    { path: './Pretendard-Light.woff2', weight: '300', style: 'normal' },
    { path: './Pretendard-Regular.woff2', weight: '400', style: 'normal' },
    { path: './Pretendard-Medium.woff2', weight: '500', style: 'normal' },
    { path: './Pretendard-SemiBold.woff2', weight: '600', style: 'normal' },
    { path: './Pretendard-Bold.woff2', weight: '700', style: 'normal' },
    { path: './Pretendard-Black.woff2', weight: '900', style: 'normal' },
  ],
  variable: '--font-pretendard',
  display: 'optional',
  preload: false,
  fallback: ['system-ui', '-apple-system', 'BlinkMacSystemFont', 'Apple SD Gothic Neo', 'Malgun Gothic', 'sans-serif'],
})

/** Both CSS variables, for the <body> class. */
export const pretendardVariables = `${pretendardLatin.variable} ${pretendard.variable}`
