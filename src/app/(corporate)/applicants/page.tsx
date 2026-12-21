import type { Metadata } from 'next'

import { loadCareers } from '@lib/careers/careers.server'
import { getMessages } from '@lib/i18n/messages.server'
import { createTranslator } from '@lib/i18n/translate'
import { ApplicantsScreen } from '@screens/applicants/ApplicantsScreen'

// Open roles come from the ERP (Admin → Hiring): re-read at most every 60 s
export const revalidate = 60

/** Not indexed: shared by link. */
export async function generateMetadata(): Promise<Metadata> {
  const t = createTranslator(await getMessages('en'), 'en')
  return { title: t('applicants.meta.title'), description: t('applicants.meta.description'), robots: { index: false, follow: false } }
}

export default async function ApplicantsPage() {
  const { positions } = await loadCareers()
  return <ApplicantsScreen positions={positions} />
}
