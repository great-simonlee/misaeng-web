import type { Metadata } from 'next'

import { loadCareers } from '@lib/careers/careers.server'
import { withoutEllieo } from '@lib/careers/defaults'
import { CareersScreen } from '@screens/careers/CareersScreen'

// Positions and page text are edited in the ERP (Admin → Hiring): re-read at most every 60 s
export const revalidate = 60

export const metadata: Metadata = {
  title: 'Careers | Misaeng',
  description:
    'Join Misaeng LLC in New York City and help build the all-in-one app for international students and young professionals in the U.S.',
}

export default async function CareersPage() {
  return <CareersScreen data={withoutEllieo(await loadCareers())} />
}
