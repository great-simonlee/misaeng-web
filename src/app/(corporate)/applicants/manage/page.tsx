import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { BRAND } from '@lib/brand'
import { getMessages } from '@lib/i18n/messages.server'
import { createTranslator } from '@lib/i18n/translate'
import { ApplicantManageScreen } from '@screens/applicants/ApplicantManageScreen'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const t = createTranslator(await getMessages('en'), 'en')
  return { title: t('applicants.manage.title'), robots: { index: false, follow: false }, referrer: 'no-referrer' }
}

/** Link in the confirmation email: /applicants/manage?token=… */
export default async function ApplicantManagePage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  if (BRAND !== 'misaeng') notFound()
  const { token } = await searchParams
  return <ApplicantManageScreen token={typeof token === 'string' ? token.slice(0, 200) : ''} />
}
