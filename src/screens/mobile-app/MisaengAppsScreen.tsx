import { BrandAppCards } from '@widgets/BrandApps'

/** misaeng.com/mobile-app — 미생 앱 다운로드 (7개 언어) */
export function MisaengAppsScreen() {
  return (
    <div className='min-w-0 overflow-x-hidden bg-[var(--surface)]'>
      <section className='relative overflow-hidden'>
        <div
          className='pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,rgb(var(--brand-rgb)/0.14),transparent)]'
          aria-hidden
        />
        <div className='relative mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20'>
          <div className='mx-auto max-w-2xl text-center'>
            <p className='text-[11px] font-semibold uppercase tracking-[0.2em] text-brand'>Mobile app</p>
            <h1 className='mt-3 text-[2rem] font-bold leading-[1.1] tracking-tight text-[var(--foreground)] sm:mt-4 sm:text-5xl'>
              Get the app
              <br />
              <span className='text-brand'>in your language.</span>
            </h1>
            <p className='mt-4 text-sm leading-relaxed text-[var(--muted-foreground)] sm:text-lg'>
              Internships and jobs, visa updates, housing and roommates, and community—in 7 languages, on iOS and Android.
            </p>
          </div>
          <BrandAppCards className='mt-8 sm:mt-12' headingLevel={2} />
        </div>
      </section>
    </div>
  )
}
