import { PageHeader } from '@widgets/PageHeader'
import { BrandAppCards } from '@widgets/BrandApps'

/** misaeng.com/mobile-app — 미생 앱 다운로드 (7개 언어) */
export function MisaengAppsScreen() {
  return (
    <div className='min-w-0 overflow-x-hidden bg-[var(--background)]'>
      <PageHeader
        eyebrow='Mobile Apps'
        title='Get the Misaeng app'
        description='Internships and jobs, visa updates, housing and community—in 7 languages, on iOS and Android.'
      />
      <section className='mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8'>
        <BrandAppCards headingLevel={2} />
      </section>
    </div>
  )
}
