import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { BRAND } from '@lib/brand'
import { getMessages } from '@lib/i18n/messages.server'
import { createTranslator } from '@lib/i18n/translate'
import { ApplicantsScreen } from '@screens/applicants/ApplicantsScreen'

/** Misaeng only (ellieo.com redirects corporate paths to misaeng.com in proxy.ts). Not indexed: shared by link. */
export async function generateMetadata(): Promise<Metadata> {
  const t = createTranslator(await getMessages('en'), 'en')
  return { title: t('applicants.meta.title'), description: t('applicants.meta.description'), robots: { index: false, follow: false } }
}

export default function ApplicantsPage() {
  if (BRAND !== 'misaeng') notFound()
  return <ApplicantsScreen />
}
