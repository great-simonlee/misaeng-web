import { AboutScreen } from '@screens/about/AboutScreen'
import { getAboutTeamMembers } from '@lib/supabase/aboutTeam.server'
import { getSiteStats } from '@lib/stats/siteStats.server'

export const dynamic = 'force-dynamic'

export default async function AboutPage() {
  const [members, stats] = await Promise.all([getAboutTeamMembers(), getSiteStats().catch(() => null)])
  return (
    <AboutScreen
      members={members}
      stats={stats ? { postings: stats.jobs.postings, companies: stats.companies.total, h1b: stats.companies.h1b, greenCard: stats.companies.greenCard } : null}
    />
  )
}
