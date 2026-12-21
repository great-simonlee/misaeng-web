import type { Metadata } from 'next'

import { MisaengAppsScreen } from '@screens/mobile-app/MisaengAppsScreen'

/** 앱 소개: 미생 앱 (한국어·영어) */
export const metadata: Metadata = {
  title: 'Mobile App — Misaeng',
  description:
    'Download Misaeng (Korean · English) for iOS and Android. Rentals, real estate brokerage, roommate matching, jobs and community.',
}

export default function MobileAppPage() {
  return <MisaengAppsScreen />
}
