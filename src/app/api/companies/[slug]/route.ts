import { NextResponse } from 'next/server'
import { resolveAuthenticatedUser } from '../../agent-auth/lib/authHelpers'
import { getRequestContentLocale, getRequestT } from '@lib/i18n/server'
import { hasPremiumAccess } from '@lib/premium/access.server'
import { resolveCityId } from '@lib/constants/cities'
import {
  countReviewsByCompany,
  getActiveCompanyBySlug,
  industryLabelFrom,
  isCompanyStorageConfigured,
  listActiveCompanies,
  listIndustriesFor,
  type CompanyIndustryItem,
  type PublicCompany,
} from '@lib/supabase/companies.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type RouteContext = { params: Promise<{ slug: string }> }

function summary(
  company: PublicCompany,
  counts: Record<string, number>,
  industries: CompanyIndustryItem[],
) {
  return {
    slug: company.slug,
    name: company.name,
    industry: company.industry,
    industryLabel: industryLabelFrom(industries, company.industry),
    logoUrl: company.logoUrl,
    reviewCount: counts[company.id] || 0,
  }
}

/** GET /api/companies/{slug} — 회사 + 모회사 + 자회사 */
export async function GET(request: Request, context: RouteContext) {
  try {
    if (!isCompanyStorageConfigured()) {
      const t = await getRequestT(request, 'api')
      return NextResponse.json({ error: t('common.supabaseNotConfigured') }, { status: 503 })
    }
    const { slug } = await context.params
    const company = await getActiveCompanyBySlug(slug)
    if (!company) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    const { searchParams } = new URL(request.url)
    const city = searchParams.get('city') ? resolveCityId(searchParams.get('city')) : undefined
    const [companies, counts, industries, user] = await Promise.all([
      listActiveCompanies(),
      countReviewsByCompany(city),
      listIndustriesFor(await getRequestContentLocale(request)),
      resolveAuthenticatedUser().catch(() => null),
    ])
    // Visa & sponsorship is Premium: free members get visa null (apps and web hide it; the summary + lock come
    // from /api/companies/{slug}/visa-sponsors).
    const premium = await hasPremiumAccess(user)
    const parent = companies.find((c) => c.id === company.parentCompanyId) ?? null
    const children = companies.filter((c) => c.parentCompanyId === company.id)

    return NextResponse.json({
      company: {
        ...summary(company, counts, industries),
        aliases: company.aliases,
        careersUrl: company.careersUrl,
        studentsUrl: company.studentsUrl,
        isFeatured: company.isFeatured,
        websiteDomain: company.websiteDomain,
        country: company.country,
        atsType: company.atsType,
        visaLocked: !premium,
        visa: premium ? {
          h1bSponsor: company.h1bSponsor,
          eVerify: company.eVerify,
          optCpt: company.optCpt,
          summary: company.visaSummary,
          notice: company.visaNotice,
          sourceUrl: company.visaSourceUrl,
          checkedAt: company.visaCheckedAt,
        } : null,
      },
      parent: parent ? summary(parent, counts, industries) : null,
      children: children.map((c) => summary(c, counts, industries)),
    })
  } catch (error) {
    console.error('Company detail error:', error)
    return NextResponse.json({ error: 'Failed to load company.' }, { status: 500 })
  }
}
