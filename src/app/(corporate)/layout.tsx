import type { Metadata } from 'next'

import { BRAND_CONFIG } from '@lib/brand'
import { getClientMessages } from '@lib/i18n/messages.server'
import { RootDocument } from '@widgets/RootDocument'
import '../globals.css'

/** 회사 사이트 (about, careers …) — 영어 */
export const metadata: Metadata = {
  metadataBase: new URL(BRAND_CONFIG.siteUrl),
  icons: { icon: BRAND_CONFIG.assets.favicon },
  title: 'Misaeng | The All-in-One App for International Students in the U.S.',
  description:
    'Misaeng LLC runs Misaeng, the all-in-one app for international students and young professionals in the U.S.: internships and jobs, visa news and H-1B sponsor data, interview reviews and coffee chats, housing and roommates, and communities in 7 languages.',
  openGraph: {
    title: 'Misaeng | The All-in-One App for International Students in the U.S.',
    description:
      'Misaeng LLC runs Misaeng, the all-in-one app for international students and young professionals in the U.S.: internships and jobs, visa news and H-1B sponsor data, interview reviews and coffee chats, housing and roommates, and communities in 7 languages.',
    url: 'https://misaeng.com',
    siteName: 'Misaeng',
    locale: 'en_US',
    type: 'website',
    images: [
      {
        url: '/opengraph-image.png',
        width: 1200,
        height: 630,
        alt: 'Misaeng, the app for international students in the U.S.',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Misaeng | The All-in-One App for International Students in the U.S.',
    description:
      'Misaeng LLC runs Misaeng, the all-in-one app for international students and young professionals in the U.S.: internships and jobs, visa news and H-1B sponsor data, interview reviews and coffee chats, housing and roommates, and communities in 7 languages.',
    images: ['/twitter-image.png'],
  },
}

export default async function CorporateLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const messages = await getClientMessages('en')
  return <RootDocument i18n={{ locale: 'en', messages }}>{children}</RootDocument>
}
