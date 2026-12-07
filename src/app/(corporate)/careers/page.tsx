import { loadCareers } from '@lib/careers/careers.server'
import { CareersScreen } from '@screens/careers/CareersScreen'

// Positions and page text are edited in the ERP (Admin → Hiring): re-read at most every 60 s
export const revalidate = 60

export default async function CareersPage() {
  return <CareersScreen data={await loadCareers()} />
}
