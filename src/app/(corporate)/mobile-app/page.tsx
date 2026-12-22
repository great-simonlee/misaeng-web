import type { Metadata } from 'next'

import { getSiteStats } from '@lib/stats/siteStats.server'
import { MisaengAppsScreen } from '@screens/mobile-app/MisaengAppsScreen'

/** 앱 소개: 미생 앱 (7개 언어) */
export const metadata: Metadata = {
  title: 'Mobile App — Misaeng',
  description:
    'Download Misaeng: Study & Work in US for iOS and Android. Internships and jobs, visa updates, housing and roommates, and community in 7 languages.',
}

export const dynamic = 'force-dynamic'

export default async function MobileAppPage() {
  const stats = await getSiteStats().catch(() => null)
  return (
    <MisaengAppsScreen
      stats={stats ? { members: stats.members, postings: stats.jobs.postings, new7d: stats.jobs.new7d } : null}
    />
  )
}
