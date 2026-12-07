import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { BRAND } from '@lib/brand'
import { loadCareers, positionBySlug } from '@lib/careers/careers.server'
import { getMessages } from '@lib/i18n/messages.server'
import { createTranslator } from '@lib/i18n/translate'
import { ApplicantsScreen } from '@screens/applicants/ApplicantsScreen'

export const revalidate = 60

type Props = { params: Promise<{ slug: string }> }

const cleanSlug = (value: string) => {
  try {
    return decodeURIComponent(value).trim().toLowerCase().slice(0, 80)
  } catch {
    return ''
  }
}

/** misaeng.com/applicants/<slug>: that role's job description first (the ERP's "copy link"). Not indexed. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = createTranslator(await getMessages('en'), 'en')
  const slug = cleanSlug((await params).slug)
  const { positions } = await loadCareers()
  const position = positions.find((p) => p.slug === slug)
  return {
    title: position ? `${position.title} | Misaeng` : t('applicants.meta.title'),
    description: position?.summary || t('applicants.meta.description'),
    robots: { index: false, follow: false },
  }
}

export default async function ApplicantRolePage({ params }: Props) {
  if (BRAND !== 'misaeng') notFound()
  const slug = cleanSlug((await params).slug)
  const { positions } = await loadCareers()
  const open = positions.some((position) => position.slug === slug)
  // Closed (or unknown) role: a friendly notice + the roles open now; a closed role's title when it still exists
  const closedRole = open ? null : { title: (await positionBySlug(slug))?.title ?? null }
  return <ApplicantsScreen positions={positions} slug={slug} closedRole={closedRole} />
}
