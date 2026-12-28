import { AboutScreen } from '@screens/about/AboutScreen'
import { getSiteStats } from '@lib/stats/siteStats.server'

export const dynamic = 'force-dynamic'

export default async function AboutPage() {
  const stats = await getSiteStats().catch(() => null)
  return (
    <AboutScreen
      stats={
        stats
          ? {
              members: stats.members,
              postings: stats.jobs.postings,
              hiringCompanies: stats.jobs.companies,
              new24h: stats.jobs.new24h,
              new7d: stats.jobs.new7d,
              new7dCompanies: stats.jobs.new7dCompanies,
              companies: stats.companies.total,
              h1b: stats.companies.h1b,
              greenCard: stats.companies.greenCard,
              updatedAt: stats.updatedAt,
            }
          : null
      }
    />
  )
}
