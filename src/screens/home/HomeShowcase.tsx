import { AppStoreBadge, GooglePlayBadge } from '@components/StoreBadges'
import { MISAENG_APP_STORE_URL, MISAENG_PLAY_STORE_URL } from '@widgets/nyc/MisaengStoreButtons'

/**
 * 회사 사이트 홈의 쇼케이스 섹션 (2026-12-21 리디자인)
 * - JourneySection: 도착 → 정착 → 커뮤니티 → 취업 → 비자, 단계마다 미생이 하는 일
 * - SpotlightSection: 앱 화면을 닮은 카드로 핵심 기능 3개 (예시 데이터)
 * - LanguageStrip / FinalCta
 */

const LANGUAGES = ['English', '한국어', 'Tiếng Việt', '简体中文', '繁體中文', '日本語', 'ไทย'] as const

export function LanguageStrip() {
  return (
    <div className='mt-6 flex flex-wrap items-center justify-center gap-1.5 sm:mt-7 sm:gap-2'>
      {LANGUAGES.map((lang) => (
        <span
          key={lang}
          className='rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white/90 backdrop-blur-sm sm:px-3 sm:text-xs'
        >
          {lang}
        </span>
      ))}
    </div>
  )
}

const JOURNEY = [
  {
    step: '01',
    title: 'Arrive',
    body: 'Ask your community anything—banking, phone plans, the first week—in your own language.',
  },
  {
    step: '02',
    title: 'Settle in',
    body: 'Find an apartment with licensed agents, a roommate or a sublet, and furniture from neighbors.',
  },
  {
    step: '03',
    title: 'Connect',
    body: 'Meet verified students and professionals who came before you, from your school and beyond.',
  },
  {
    step: '04',
    title: 'Get hired',
    body: 'New internships every morning, real interview reviews and coffee chats with people inside.',
  },
  {
    step: '05',
    title: 'Stay',
    body: 'Follow visa news and the Visa Bulletin, and see which employers actually sponsor.',
  },
] as const

export function JourneySection() {
  return (
    <section
      id='journey'
      className='relative overflow-hidden bg-[var(--background)] py-14 sm:py-20 md:py-24'
      aria-labelledby='journey-heading'
    >
      <div className='mx-auto max-w-7xl px-4 sm:px-6 lg:px-8'>
        <div className='mx-auto max-w-3xl text-center'>
          <span className='inline-block text-[10px] font-semibold uppercase tracking-[0.28em] text-brand'>
            Your journey
          </span>
          <h2
            id='journey-heading'
            className='mt-3 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:mt-4 sm:text-4xl md:text-[2.75rem] md:leading-[1.15]'
          >
            One app for every step,
            <br />
            <span className='text-brand'>from day one to your green card.</span>
          </h2>
        </div>

        <ol className='relative mt-10 grid gap-4 sm:mt-14 sm:grid-cols-2 lg:grid-cols-5 lg:gap-0'>
          {/* 단계 사이 연결선 (데스크톱) */}
          <div
            aria-hidden
            className='absolute top-6 right-[10%] left-[10%] hidden h-px bg-gradient-to-r from-brand/10 via-brand/50 to-brand/10 lg:block'
          />
          {JOURNEY.map((item) => (
            <li key={item.step} className='relative flex flex-col items-center px-2 text-center lg:px-4'>
              <span className='relative z-10 flex h-12 w-12 items-center justify-center rounded-full border-2 border-brand bg-[var(--background)] text-sm font-bold text-brand shadow-[0_0_0_6px_var(--background)]'>
                {item.step}
              </span>
              <h3 className='mt-4 text-lg font-bold text-[var(--foreground)]'>{item.title}</h3>
              <p className='mt-1.5 max-w-xs text-sm leading-relaxed text-[var(--muted-foreground)]'>{item.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

/** 앱 화면을 닮은 카드 틀 */
function MockCard({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <div
      role='img'
      aria-label={label}
      className='relative mx-auto w-full max-w-md rounded-3xl border border-[var(--border)] bg-[var(--surface-elevated)] p-4 shadow-[0_30px_60px_-24px_rgba(15,23,42,0.35)] sm:p-5'
    >
      <div className='mb-3 flex items-center justify-between'>
        <div className='flex gap-1.5' aria-hidden>
          <span className='h-2 w-2 rounded-full bg-[var(--border)]' />
          <span className='h-2 w-2 rounded-full bg-[var(--border)]' />
          <span className='h-2 w-2 rounded-full bg-[var(--border)]' />
        </div>
        <span className='text-[10px] font-medium uppercase tracking-wider text-[var(--muted-foreground)]'>Example</span>
      </div>
      {children}
    </div>
  )
}

function JobsMock() {
  const rows = [
    { co: 'Software Engineering Intern', meta: 'Summer 2027 · New York, NY', tag: 'New today' },
    { co: 'Data Analyst, New Grad', meta: 'Full-time · Remote (US)', tag: 'New today' },
    { co: 'Product Design Intern', meta: 'Summer 2027 · San Francisco, CA', tag: 'Closes in 5 days' },
  ]
  return (
    <MockCard label='Example of the daily internship list in the Misaeng app'>
      <div className='flex items-center justify-between rounded-2xl bg-brand/10 px-3 py-2.5'>
        <p className='text-sm font-semibold text-[var(--foreground)]'>☀️ 12 new internships this morning</p>
        <span className='rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold text-white'>Alert</span>
      </div>
      <ul className='mt-3 space-y-2'>
        {rows.map((r) => (
          <li key={r.co} className='rounded-2xl border border-[var(--border)] px-3 py-2.5'>
            <div className='flex items-start justify-between gap-2'>
              <p className='text-sm font-semibold text-[var(--foreground)]'>{r.co}</p>
              <span className='shrink-0 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600'>
                {r.tag}
              </span>
            </div>
            <p className='mt-0.5 text-xs text-[var(--muted-foreground)]'>{r.meta}</p>
          </li>
        ))}
      </ul>
      <p className='mt-3 text-center text-xs text-[var(--muted-foreground)]'>Summaries in English · 한국어 · Tiếng Việt · 中文 · 日本語 · ไทย</p>
    </MockCard>
  )
}

function VisaMock() {
  const bars = [38, 52, 61, 74]
  return (
    <MockCard label='Example of a company visa sponsorship chart in the Misaeng app'>
      <p className='text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]'>Visa sponsorship · sample company</p>
      <div className='mt-3 flex items-end gap-3 rounded-2xl border border-[var(--border)] px-4 pt-4 pb-3'>
        {bars.map((h, i) => (
          <div key={i} className='flex flex-1 flex-col items-center gap-1.5'>
            <div className='w-full rounded-t-lg bg-gradient-to-t from-brand to-brand/60' style={{ height: `${h * 1.2}px` }} />
            <span className='text-[10px] text-[var(--muted-foreground)]'>FY{22 + i}</span>
          </div>
        ))}
      </div>
      <div className='mt-3 grid grid-cols-3 gap-2 text-center'>
        {[
          ['H-1B', 'LCA filings'],
          ['PERM', 'Green cards'],
          ['Wage', 'By role'],
        ].map(([a, b]) => (
          <div key={a} className='rounded-xl bg-[var(--surface)] px-2 py-2'>
            <p className='text-sm font-bold text-[var(--foreground)]'>{a}</p>
            <p className='text-[10px] text-[var(--muted-foreground)]'>{b}</p>
          </div>
        ))}
      </div>
      <p className='mt-3 text-center text-xs text-[var(--muted-foreground)]'>From official U.S. Department of Labor data</p>
    </MockCard>
  )
}

function CommunityMock() {
  const spaces = ['Korean', 'Vietnamese', 'Chinese', 'Taiwanese', 'Japanese', 'Thai', 'Global']
  return (
    <MockCard label='Example of a community post in the Misaeng app'>
      <div className='flex flex-wrap gap-1.5'>
        {spaces.map((s, i) => (
          <span
            key={s}
            className={
              i === 1
                ? 'rounded-full bg-[var(--foreground)] px-2.5 py-1 text-[11px] font-semibold text-[var(--background)]'
                : 'rounded-full border border-[var(--border)] px-2.5 py-1 text-[11px] font-medium text-[var(--muted-foreground)]'
            }
          >
            {s}
          </span>
        ))}
      </div>
      <div className='mt-3 rounded-2xl border border-[var(--border)] p-3'>
        <div className='flex items-center gap-2'>
          <span className='flex h-7 w-7 items-center justify-center rounded-full bg-brand/15 text-xs font-bold text-brand'>L</span>
          <p className='text-xs font-semibold text-[var(--foreground)]'>linh.nguyen</p>
          <span className='rounded-full bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-600'>Verified student</span>
        </div>
        <p className='mt-2 text-sm leading-relaxed text-[var(--foreground)]'>
          Có ai từng xin CPT cho kỳ hè chưa? Cho mình hỏi cần chuẩn bị gì nhé 🙏
        </p>
        <p className='mt-1.5 text-xs text-[var(--muted-foreground)]'>Translate · 8 answers</p>
      </div>
      <div className='mt-2 rounded-2xl bg-[var(--surface)] p-3'>
        <p className='text-xs text-[var(--muted-foreground)]'>
          <span className='font-semibold text-[var(--foreground)]'>Top answer · </span>
          Start with your school&apos;s international office two months early…
        </p>
      </div>
    </MockCard>
  )
}

const SPOTLIGHTS = [
  {
    eyebrow: 'Internships & jobs',
    title: 'Never miss an opening again.',
    body: 'Misaeng collects new internship, new-grad and experienced roles from company career sites and job boards every day and summarizes each one in your language. Follow a program and get a reminder before it opens.',
    points: ['Daily new-postings alert', 'Internship program tracker', 'Company pages with interview reviews'],
    Mock: JobsMock,
  },
  {
    eyebrow: 'Visa & sponsorship',
    title: 'Know who sponsors—before you apply.',
    body: 'See H-1B, PERM green-card and prevailing-wage history by company from official U.S. Department of Labor data, and get USCIS news and the monthly Visa Bulletin explained in plain language.',
    points: ['Sponsorship history by company', 'Weekday visa news digests', 'Monthly Visa Bulletin updates'],
    Mock: VisaMock,
  },
  {
    eyebrow: 'Community',
    title: 'Ask in your language. Hear from people who have been there.',
    body: 'Seven communities—Korean, Vietnamese, Chinese, Taiwanese, Japanese, Thai and Global—with verified students and professionals. Tap to translate any post, and earn points for answers that help.',
    points: ['School & workplace verified members', 'Coffee chats with people at the company', 'Marketplace, food and local tips'],
    Mock: CommunityMock,
  },
] as const

export function SpotlightSection() {
  return (
    <section
      id='features'
      className='relative overflow-hidden border-t border-[var(--border)] bg-[var(--surface)] py-14 sm:py-20 md:py-24'
      aria-label='Misaeng features'
    >
      <div className='mx-auto max-w-7xl space-y-16 px-4 sm:space-y-24 sm:px-6 lg:px-8'>
        {SPOTLIGHTS.map(({ eyebrow, title, body, points, Mock }, i) => (
          <div key={eyebrow} className='grid items-center gap-8 md:grid-cols-2 md:gap-14'>
            <div className={i % 2 === 1 ? 'md:order-2' : undefined}>
              <span className='inline-block text-[10px] font-semibold uppercase tracking-[0.28em] text-brand'>{eyebrow}</span>
              <h2 className='mt-3 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl md:text-4xl md:leading-[1.15]'>
                {title}
              </h2>
              <p className='mt-3 text-sm leading-relaxed text-[var(--muted-foreground)] sm:mt-4 sm:text-lg'>{body}</p>
              <ul className='mt-5 space-y-2'>
                {points.map((p) => (
                  <li key={p} className='flex items-center gap-2.5 text-sm font-medium text-[var(--foreground)] sm:text-base'>
                    <span className='flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand/15 text-[11px] font-bold text-brand' aria-hidden>
                      ✓
                    </span>
                    {p}
                  </li>
                ))}
              </ul>
            </div>
            <div className={i % 2 === 1 ? 'md:order-1' : undefined}>
              <Mock />
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

export function FinalCta() {
  return (
    <section
      id='download'
      className='relative overflow-hidden bg-[var(--foreground)] py-14 sm:py-20'
      aria-labelledby='download-heading'
    >
      <div className='absolute inset-0 bg-[radial-gradient(ellipse_70%_90%_at_50%_120%,rgb(var(--brand-rgb)/0.35),transparent)]' />
      <div className='relative mx-auto max-w-3xl px-4 text-center sm:px-6'>
        <h2 id='download-heading' className='text-2xl font-bold tracking-tight text-white sm:text-4xl'>
          Start your U.S. journey with Misaeng.
        </h2>
        <p className='mt-3 text-sm text-white/80 sm:text-lg'>Free on iOS and Android. Available in 7 languages.</p>
        <div className='mt-7 flex flex-wrap items-center justify-center gap-3'>
          <AppStoreBadge href={MISAENG_APP_STORE_URL} label='Download Misaeng on the App Store' />
          <GooglePlayBadge href={MISAENG_PLAY_STORE_URL} label='Get Misaeng on Google Play' />
        </div>
      </div>
    </section>
  )
}
