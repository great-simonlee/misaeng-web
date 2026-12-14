import type { Metadata } from 'next'
import { cityPageTitle, pageName } from '@lib/i18n/cityMetadata.server'

import { OpenInApp } from '@components/OpenInApp'
import { BRAND_CONFIG } from '@lib/brand'
import { isLocale } from '@lib/i18n/locales'
import { getT } from '@lib/i18n/server'
import { shareMetadata } from '@lib/share/shareMetadata'
import { getPublicPosting } from '@lib/supabase/jobPostings.server'
import { localizePosting } from '@lib/translations/postings'
import { PostingShareScreen } from '@screens/nyc/PostingShareScreen'

interface PostingPageProps {
  params: Promise<{ locale: string; city: string; id: string }>
}

const pageLocale = (locale: string) => (isLocale(locale) ? locale : BRAND_CONFIG.serviceDefaultLocale)

// 앱에서 공유한 공고 하나. 링크 미리보기는 "Google · Associate Customer Engineer" + 회사 로고.
export async function generateMetadata({ params }: PostingPageProps): Promise<Metadata> {
  const { locale, city, id } = await params
  const t = await getT(pageLocale(locale), 'companies')
  const posting = await getPublicPosting(id).catch(() => null)
  const path = `/${city}/companies/postings/${id}`
  if (!posting) {
    const share = await shareMetadata('postings', locale, { path })
    return { ...share, title: await cityPageTitle(locale, city, await pageName(locale, 'postings')), description: t('meta.postingsDescription', { brand: BRAND_CONFIG.name }) }
  }
  const { summary, title, company, linkOnly } = localizePosting(posting, pageLocale(locale))
  const share = await shareMetadata('posting', locale, {
    path,
    title: `${company.name} · ${title}`,
    logoUrl: company.logoUrl,
  })
  // 링크만 있는 공고(국제기구)는 요약이 없다: 일반 설명("{brand}에서 요약했어요")은 사실이 아니므로 "공식 페이지에서 확인" 안내로.
  // JobPosting JSON-LD 는 이 페이지에 없다. 넣게 되면 linkOnly 공고는 빼야 한다 — 설명·자격 같은 필수 항목을
  // 우리가 갖고 있지 않고 (기관 약관상 내용을 옮기지 않음), 일부 항목만 넣으면 검색엔진에 잘못된 구조화 데이터가 된다.
  const description = linkOnly
    ? t('postings.linkOnly.notice')
    : summary.overview[0] || t('meta.postingsDescription', { brand: BRAND_CONFIG.name })
  return { ...share, title: await cityPageTitle(locale, city, `${company.name} · ${title}`), description }
}

export default async function PostingPage({ params }: PostingPageProps) {
  const { locale, id } = await params
  const posting = await getPublicPosting(id).catch(() => null)
  return (
    <>
      <OpenInApp appPath={`posting/${id}`} />
      <PostingShareScreen posting={posting ? localizePosting(posting, pageLocale(locale)) : null} />
    </>
  )
}
