import type { Metadata } from 'next'

import { MisaengAppsScreen } from '@screens/mobile-app/MisaengAppsScreen'

/** 앱 소개: 미생 앱 (7개 언어) */
export const metadata: Metadata = {
  title: 'Mobile App — Misaeng',
  description:
    'Download Misaeng: Study & Work in US for iOS and Android. Internships and jobs, visa updates, housing and roommates, and community in 7 languages.',
}

export default function MobileAppPage() {
  return <MisaengAppsScreen />
}
