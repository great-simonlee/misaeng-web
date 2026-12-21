'use client'

import { usePathname } from 'next/navigation'

import { isAppViewPathname, isCitySitePathname } from '@lib/constants/cities'
import { Navbar } from '@widgets/Navbar'
import { NycNavbar } from '@widgets/NycNavbar'

export function SiteHeader() {
  const pathname = usePathname()
  // Native app in-app viewer: document only
  if (isAppViewPathname(pathname)) return null
  const isCitySite = isCitySitePathname(pathname)

  if (isCitySite) {
    return <NycNavbar />
  }

  return <Navbar />
}
