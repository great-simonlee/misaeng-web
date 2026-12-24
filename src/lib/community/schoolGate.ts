import {
  cityPath,
  DEFAULT_CITY_ID,
  getCityFromPathname,
  localePrefixOf,
} from '@lib/constants/cities'

/** 글·댓글 작성에 필요한 학생/직장인 인증 게이트 — the rules live in writeGateRules.ts */
export * from './writeGateRules'

/** 마이페이지에서 인증 시트를 여는 URL */
export function getSchoolVerifyHref(nextPath?: string): string {
  return getIdentityVerifyHref(nextPath)
}

/** 마이페이지 인증 시트: identity = 고르는 시트, school / workplace(회사 이메일) / workplaceDocs(재직·전 직장 서류) */
export type IdentityVerifyKind = 'identity' | 'school' | 'workplace' | 'workplaceDocs'

export function getIdentityVerifyHref(nextPath?: string, kind: IdentityVerifyKind = 'identity'): string {
  const params = new URLSearchParams()
  params.set('verify', kind)
  if (nextPath?.trim()) {
    params.set('next', nextPath.trim())
  }
  const city = nextPath?.trim()
    ? getCityFromPathname(nextPath)
    : DEFAULT_CITY_ID
  return `${localePrefixOf(nextPath)}${cityPath(city, '/me')}?${params.toString()}`
}
