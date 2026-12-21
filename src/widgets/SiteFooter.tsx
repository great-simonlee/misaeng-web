'use client'

import { usePathname } from 'next/navigation'

import { isAppViewPathname, isCitySitePathname } from '@lib/constants/cities'
import { AppDownloadBar, AppDownloadBarSpacer } from '@widgets/AppDownloadBar'
import { CorporateFooter } from '@widgets/CorporateFooter'
import { NycFooter } from '@widgets/NycFooter'

export function SiteFooter() {
  const pathname = usePathname()
  // Native app in-app viewer: document only
  if (isAppViewPathname(pathname)) return null
  const isCitySite = isCitySitePathname(pathname)

  if (isCitySite) {
    return <NycFooter />
  }

  // 회사 사이트: 하단에 앱 다운로드 바 (앱 소개 페이지 자체에서는 숨김)
  const showAppBar = pathname !== '/mobile-app'
  return (
    <>
      <CorporateFooter />
      {showAppBar ? (
        <>
          <AppDownloadBarSpacer />
          <AppDownloadBar />
        </>
      ) : null}
    </>
  )
}
