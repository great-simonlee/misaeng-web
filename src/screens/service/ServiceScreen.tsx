import Image from 'next/image'
import Link from 'next/link'
import { AppStoreBadge, GooglePlayBadge } from '@components/StoreBadges'
import { MISAENG_APP_STORE_URL, MISAENG_PLAY_STORE_URL } from '@widgets/nyc/MisaengStoreButtons'
import { FinalCta } from '@screens/home/HomeShowcase'
import { FeedMock, HeroCollage, HousingMock, JobsMock, ProgramsMock, TrustMock, VisaMock } from './ServiceMocks'

/**
 * Our Service (misaeng.com/our-service) — 2026-12-21 리디자인
 * Hero(앱 콜라주) → How it works 두 트랙 → 기능 쇼케이스 5개(앱 화면 예시)
 * → Verified Standard(신뢰) → Premium → 비즈니스 모델·뉴욕 → 다운로드 CTA
 */

function Eyebrow({ children, light = false }: { children: React.ReactNode; light?: boolean }) {
  return (
    <span className={`inline-block text-[10px] font-semibold uppercase tracking-[0.28em] ${light ? 'text-brand-bright' : 'text-brand'}`}>
      {children}
    </span>
  )
}

function Check({ light = false }: { light?: boolean }) {
  return (
    <span
      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${light ? 'bg-brand text-white' : 'bg-brand/15 text-brand'}`}
      aria-hidden
    >
      ✓
    </span>
  )
}

/* ─── Hero ─── */

const QUICK_LINKS = [
  ['Community', '#community'],
  ['Jobs', '#jobs'],
  ['Internships', '#internships'],
  ['Visa', '#visa'],
  ['Housing', '#housing'],
  ['Trust', '#trust'],
  ['Premium', '#premium'],
] as const

function HeroSection() {
  return (
    <header className='relative overflow-hidden bg-[var(--background)]'>
      <div
        className='absolute inset-0 bg-[radial-gradient(ellipse_60%_70%_at_85%_30%,rgb(var(--brand-rgb)/0.12),transparent_70%)]'
        aria-hidden
      />
      <div className='relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-6 px-4 pt-8 pb-10 sm:px-6 sm:pt-12 lg:grid-cols-[1.05fr_1fr] lg:gap-12 lg:px-8 lg:pt-16 lg:pb-16'>
        <div className='min-w-0 text-center lg:text-left'>
          <Eyebrow>Our Service</Eyebrow>
          <h1 className='mt-3 text-[1.75rem] leading-[1.2] font-bold tracking-tight text-[var(--foreground)] sm:text-4xl lg:text-5xl lg:leading-[1.12]'>
            <span className='inline-flex items-baseline gap-2'>
              <Image
                src='/img/app_icon.png'
                alt=''
                width={44}
                height={44}
                className='h-8 w-8 shrink-0 self-center rounded-lg sm:h-10 sm:w-10 lg:h-11 lg:w-11'
                aria-hidden
              />
              <span className='text-brand'>Misaeng:</span>
            </span>{' '}
            The All-in-One App for International Students in the U.S.
          </h1>
          <p className='mx-auto mt-4 max-w-xl text-sm leading-[1.7] text-[var(--muted-foreground)] sm:text-lg lg:mx-0'>
            Land, find a place, find your people, get hired. Misaeng covers every step of life as an international
            student in the U.S.—from your first apartment to your first offer and your H-1B—in your language.
          </p>
          <div className='mt-5 flex flex-wrap items-center justify-center gap-2 lg:justify-start'>
            {['7 languages', 'iOS & Android', 'Free to start', 'Verified members'].map((t) => (
              <span
                key={t}
                className='inline-flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--foreground)]'
              >
                <span className='h-1.5 w-1.5 rounded-full bg-brand' aria-hidden />
                {t}
              </span>
            ))}
          </div>
          <div className='mt-6 flex flex-wrap items-center justify-center gap-3 lg:justify-start'>
            <AppStoreBadge href={MISAENG_APP_STORE_URL} label='Download Misaeng on the App Store' />
            <GooglePlayBadge href={MISAENG_PLAY_STORE_URL} label='Get Misaeng on Google Play' />
          </div>
        </div>
        <HeroCollage />
      </div>

      {/* 빠른 이동 */}
      <nav aria-label='Features on this page' className='relative border-y border-[var(--border)] bg-[var(--surface)]'>
        <ul className='mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-1.5 px-4 py-3 sm:gap-2 sm:px-6 lg:justify-start lg:px-8'>
          {QUICK_LINKS.map(([label, href]) => (
            <li key={href}>
              <a
                href={href}
                className='inline-flex rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--foreground)] transition hover:border-brand/50 hover:text-brand sm:text-sm'
              >
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  )
}

/* ─── How Misaeng Works: 두 트랙 ─── */

type Step = { title: string; body: React.ReactNode; tags: readonly string[] }

const CAREER_STEPS: readonly Step[] = [
  {
    title: 'Daily job postings in your language',
    body: 'Internship, new-grad and experienced roles are collected every day from company career sites and job boards, then summarized in your language. Get an alert with what just opened—no more checking career pages one by one.',
    tags: ['Intern', 'New grad', 'Experienced'],
  },
  {
    title: 'Internship tracker & company pages',
    body: 'Follow the internship programs you care about and get a reminder before applications open. Each company page puts postings, interview reviews and job reviews side by side, so you walk into every interview prepared.',
    tags: ['Program tracker', 'Interview reviews', 'Coffee chats'],
  },
  {
    title: 'Visa updates & sponsorship data',
    body: (
      <>
        USCIS news and the monthly Visa Bulletin explained in plain language, plus{' '}
        <strong className='font-semibold text-[var(--foreground)]'>
          H-1B, PERM and prevailing-wage history by company from official U.S. Department of Labor data
        </strong>{' '}
        (Premium).
      </>
    ),
    tags: ['Visa news', 'Visa Bulletin', 'H-1B · PERM'],
  },
]

const LIFE_STEPS: readonly Step[] = [
  {
    title: 'Join your community',
    body: 'Join the Korean, Vietnamese, Chinese, Taiwanese, Japanese, Thai or Global community and use the whole app in your language. Ask the questions you would never post on a public forum.',
    tags: ['7 communities', 'Tap to translate'],
  },
  {
    title: 'Find housing & roommates',
    body: (
      <>
        Rent your first U.S. apartment through{' '}
        <strong className='font-semibold text-[var(--foreground)]'>New York–licensed real estate agents</strong>, find a
        roommate or a summer sublet, and read up on the building before you tour.
      </>
    ),
    tags: ['NYC rentals', 'Roommates', 'Sublets'],
  },
  {
    title: 'Marketplace, food & local tips',
    body: 'Furnish your room from the used-goods marketplace, find the restaurant that tastes like home, and pick up local tips from members who arrived a year before you.',
    tags: ['Marketplace', 'Food reviews'],
  },
  {
    title: 'Ask, answer & earn points',
    body: 'Post in the feed and Q&A, answer the question of the day, and earn points when your answer helps the next student who arrives.',
    tags: ['Question of the day', 'Points'],
  },
]

function Track({ eyebrow, title, steps, icon }: { eyebrow: string; title: string; steps: readonly Step[]; icon: React.ReactNode }) {
  return (
    <div>
      <div className='mb-6 flex items-center gap-3'>
        <span className='flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand text-white shadow-lg shadow-brand/25' aria-hidden>
          {icon}
        </span>
        <div>
          <p className='text-[10px] font-semibold uppercase tracking-[0.24em] text-[var(--muted)]'>{eyebrow}</p>
          <h3 className='text-xl font-bold tracking-tight text-[var(--foreground)] sm:text-2xl'>{title}</h3>
        </div>
      </div>
      <ol className='relative space-y-4'>
        <span className='absolute top-6 bottom-6 left-8 w-px bg-gradient-to-b from-brand/50 via-brand/20 to-transparent sm:left-9' aria-hidden />
        {steps.map((step, i) => (
          <li
            key={step.title}
            className='relative flex gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-4 transition hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-[0_16px_40px_-20px_rgba(15,23,42,0.3)] sm:gap-4 sm:p-5'
          >
            <span className='relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-brand bg-[var(--surface-elevated)] text-xs font-bold text-brand'>
              {String(i + 1).padStart(2, '0')}
            </span>
            <div className='min-w-0'>
              <h4 className='text-base font-bold tracking-tight text-[var(--foreground)] sm:text-lg'>{step.title}</h4>
              <p className='mt-1.5 text-sm leading-[1.65] text-[var(--muted-foreground)]'>{step.body}</p>
              <div className='mt-3 flex flex-wrap gap-1.5'>
                {step.tags.map((t) => (
                  <span key={t} className='rounded-full bg-[var(--surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--foreground)]'>
                    {t}
                  </span>
                ))}
              </div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}

function HowItWorksSection() {
  return (
    <section className='bg-[var(--background)] py-14 sm:py-20 md:py-24' aria-labelledby='how-heading'>
      <div className='mx-auto max-w-7xl px-4 sm:px-6 lg:px-8'>
        <div className='mx-auto max-w-3xl text-center'>
          <Eyebrow>How Misaeng works</Eyebrow>
          <h2
            id='how-heading'
            className='mt-3 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-4xl md:text-[2.75rem] md:leading-[1.15]'
          >
            Two tracks, one app—
            <br />
            <span className='text-brand'>from arrival to offer letter.</span>
          </h2>
        </div>
        <div className='mt-10 grid gap-10 sm:mt-14 lg:grid-cols-2 lg:gap-12'>
          <Track
            eyebrow='Career & Visa'
            title='Build your career in the U.S.'
            steps={CAREER_STEPS}
            icon={
              <svg className='h-5 w-5' fill='none' viewBox='0 0 24 24' stroke='currentColor' strokeWidth={2}>
                <path strokeLinecap='round' strokeLinejoin='round' d='M9 6V5a2 2 0 012-2h2a2 2 0 012 2v1m-9 0h12a2 2 0 012 2v10a2 2 0 01-2 2H6a2 2 0 01-2-2V8a2 2 0 012-2zm-2 6h16' />
              </svg>
            }
          />
          <Track
            eyebrow='Life & Community'
            title='Settle in and belong'
            steps={LIFE_STEPS}
            icon={
              <svg className='h-5 w-5' fill='none' viewBox='0 0 24 24' stroke='currentColor' strokeWidth={2}>
                <path strokeLinecap='round' strokeLinejoin='round' d='M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6h-6v6H4a1 1 0 01-1-1v-9z' />
              </svg>
            }
          />
        </div>
      </div>
    </section>
  )
}

/* ─── 기능 쇼케이스 ─── */

const SPOTLIGHTS = [
  {
    id: 'community',
    eyebrow: 'Feed & communities',
    title: 'Ask in your language. Hear from people who have been there.',
    body: 'Seven communities—Korean, Vietnamese, Chinese, Taiwanese, Japanese, Thai and Global—each with its own feed, Q&A and boards. Tap to translate any post into your language, answer the question of the day, and earn points when your answer helps.',
    points: ['7 communities, 7 app languages', 'Tap-to-translate on posts and messages', 'Points for helpful answers'],
    Mock: FeedMock,
  },
  {
    id: 'jobs',
    eyebrow: 'Jobs & interview reviews',
    title: 'Every new opening, summarized—plus the people who got the offer.',
    body: 'Intern, new-grad and experienced roles are collected daily from company career sites and job boards and summarized in your language. Company pages bring postings, interview reviews and job reviews together, and members with a verified offer take coffee chats and career questions.',
    points: ['New-postings alerts', 'Interview & job reviews with an “Offer verified” badge', 'Coffee chats & career questions with verified mentors'],
    Mock: JobsMock,
  },
  {
    id: 'internships',
    eyebrow: 'Internship program tracker',
    title: 'Follow the programs that open once a year.',
    body: 'Summer Analyst, Summer Associate, quant and consulting internships often open months early and fill fast. Follow a program to see whether it is open or closed, when it opened last year and when it is expected to open this year.',
    points: ['Open / closed status at a glance', 'Last year’s opening date and this year’s estimate', 'Reminder 30 days before opening, with a prep checklist (Premium)'],
    Mock: ProgramsMock,
  },
  {
    id: 'visa',
    eyebrow: 'Visa & sponsorship',
    title: 'Know who sponsors—before you apply.',
    body: 'Get USCIS visa news as a Monday and Friday digest and the monthly Visa Bulletin explained in plain language. With Premium, see each company’s H-1B (LCA), PERM green-card and prevailing-wage history from official U.S. Department of Labor data.',
    points: ['Visa news digests every Monday & Friday', 'Monthly Visa Bulletin, employment-based', 'H-1B · PERM · prevailing wage by company (Premium)'],
    Mock: VisaMock,
  },
  {
    id: 'housing',
    eyebrow: 'Housing, market & food',
    title: 'Your first apartment, without the guesswork.',
    body: 'Browse New York City rentals from New York–licensed agents with real photos, prices and the net rent after free months. Find a roommate or a sublet, check the building before you tour, then furnish your room from the marketplace and find food that tastes like home.',
    points: ['Gross and net rent, side by side', 'Roommates, sublets and building info', 'Used-goods marketplace and food reviews'],
    Mock: HousingMock,
  },
] as const

function SpotlightsSection() {
  return (
    <section className='border-t border-[var(--border)] bg-[var(--surface)] py-14 sm:py-20 md:py-24' aria-label='Misaeng features'>
      <div className='mx-auto max-w-7xl space-y-16 px-4 sm:space-y-24 sm:px-6 lg:px-8'>
        {SPOTLIGHTS.map(({ id, eyebrow, title, body, points, Mock }, i) => (
          <article id={id} key={id} className='grid scroll-mt-24 grid-cols-1 items-center gap-8 md:grid-cols-2 md:gap-14' aria-labelledby={`${id}-heading`}>
            <div className={i % 2 === 1 ? 'min-w-0 md:order-2' : 'min-w-0'}>
              <div className='flex items-center gap-3'>
                <span className='text-sm font-bold text-brand/70' aria-hidden>
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span className='h-px w-8 bg-brand/40' aria-hidden />
                <Eyebrow>{eyebrow}</Eyebrow>
              </div>
              <h2
                id={`${id}-heading`}
                className='mt-3 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl md:text-4xl md:leading-[1.15]'
              >
                {title}
              </h2>
              <p className='mt-3 text-sm leading-relaxed text-[var(--muted-foreground)] sm:mt-4 sm:text-lg'>{body}</p>
              <ul className='mt-5 space-y-2.5'>
                {points.map((p) => (
                  <li key={p} className='flex items-start gap-2.5 text-sm font-medium text-[var(--foreground)] sm:text-base'>
                    <span className='mt-0.5'>
                      <Check />
                    </span>
                    {p}
                  </li>
                ))}
              </ul>
            </div>
            <div className={i % 2 === 1 ? 'min-w-0 md:order-1' : 'min-w-0'}>
              <Mock />
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}

/* ─── Misaeng Verified Standard (신뢰 & 안전) ─── */

const VERIFIED_GROUPS = [
  {
    title: 'Trusted sources',
    items: [
      'Postings from company career sites & job boards',
      'Visa data from the U.S. Department of Labor & USCIS',
      'Rentals through New York–licensed agents',
    ],
  },
  {
    title: 'Verified people',
    items: ['School email verification', 'Workplace verification', '“Offer verified” interview reviews'],
  },
  {
    title: 'Safety tools',
    items: ['Report & block on every post and message', 'Clear community rules, reviewed by our team'],
  },
] as const

function TrustSection() {
  return (
    <section id='trust' className='relative scroll-mt-24 overflow-hidden bg-[var(--foreground)] py-14 sm:py-20 md:py-24' aria-labelledby='trust-heading'>
      <div className='absolute inset-0 bg-[radial-gradient(ellipse_60%_60%_at_15%_0%,rgb(var(--brand-rgb)/0.22),transparent_60%)]' aria-hidden />
      <div className='relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-[1.2fr_1fr] lg:gap-14 lg:px-8'>
        <div>
          <Eyebrow light>Trust & safety</Eyebrow>
          <h2 id='trust-heading' className='mt-3 text-2xl font-bold tracking-tight text-white sm:text-4xl md:leading-[1.15]'>
            The Misaeng Verified Standard
          </h2>
          <p className='mt-4 text-sm leading-relaxed text-white/75 sm:text-lg'>
            We draw on official and first-hand sources, verify members through their school or workplace, and give
            everyone the tools to stay safe—so you can make big decisions about your career, visa and home with
            confidence.
          </p>
          <div className='mt-8 grid gap-6 sm:grid-cols-3'>
            {VERIFIED_GROUPS.map((g) => (
              <div key={g.title}>
                <h3 className='text-xs font-semibold uppercase tracking-widest text-brand-bright'>{g.title}</h3>
                <ul className='mt-3 space-y-2.5'>
                  {g.items.map((item) => (
                    <li key={item} className='flex items-start gap-2.5 text-sm font-medium text-white'>
                      <span className='mt-0.5'>
                        <Check light />
                      </span>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className='mt-8 text-sm leading-relaxed text-slate-400'>
            Mentors who offer coffee chats and answer career questions are members who verified an interview, an offer or
            their job. Parents can link to a student&apos;s account.
          </p>
        </div>
        <TrustMock />
      </div>
    </section>
  )
}

/* ─── Premium ─── */

const PREMIUM_BENEFITS = [
  ['Visa sponsorship by company', 'H-1B and green-card filings over the last 3 years, with trends, from official Department of Labor data.'],
  ['Base salary by role and area', 'Median base pay and range by role for New York, Boston and the U.S.'],
  ['Visa policies at a glance', 'H-1B sponsorship, E-Verify and OPT/CPT eligibility for each company.'],
  ['Internship forecasts & reminders', 'Last year’s opening date, this year’s estimate and a reminder 30 days before opening.'],
  ['New job alerts every weekday', 'Fresh postings in your notifications around 1 PM, Monday to Friday.'],
  ['Reviews from other communities', 'Interview, job and visa reviews from every community, translated into your language.'],
] as const

function PremiumSection() {
  return (
    <section id='premium' className='scroll-mt-24 bg-[var(--background)] py-14 sm:py-20 md:py-24' aria-labelledby='premium-heading'>
      <div className='mx-auto max-w-7xl px-4 sm:px-6 lg:px-8'>
        <div className='overflow-hidden rounded-3xl border border-brand/20 bg-gradient-to-br from-[var(--brand-soft)] via-[var(--surface-elevated)] to-[var(--surface-elevated)] p-5 shadow-[0_24px_60px_-30px_rgb(var(--brand-rgb)/0.35)] sm:p-10 lg:p-12'>
          <div className='grid gap-8 lg:grid-cols-[0.9fr_1.4fr] lg:gap-12'>
            <div>
              <span className='inline-flex rounded-full bg-brand px-3 py-1 text-xs font-bold text-white'>Misaeng Premium</span>
              <h2 id='premium-heading' className='mt-4 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-4xl md:leading-[1.15]'>
                Everyday tools are free.
                <br />
                <span className='text-brand'>Go deeper when you need to.</span>
              </h2>
              <p className='mt-4 text-sm leading-relaxed text-[var(--muted-foreground)] sm:text-base'>
                Communities, job postings, visa news, housing and the marketplace stay free. Premium is an optional
                subscription for members who want deeper data for their job search and visa planning. New Premium
                features are included at no extra cost.
              </p>
              <div className='mt-6 flex items-start gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-4'>
                <span className='flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand/15 text-base' aria-hidden>
                  👪
                </span>
                <div>
                  <p className='text-sm font-bold text-[var(--foreground)]'>Parents can link and pay</p>
                  <p className='mt-0.5 text-xs leading-relaxed text-[var(--muted-foreground)]'>
                    A parent can link to their student&apos;s account and pay for Premium from their own phone.
                  </p>
                </div>
              </div>
            </div>
            <ul className='grid gap-3 sm:grid-cols-2'>
              {PREMIUM_BENEFITS.map(([title, body]) => (
                <li key={title} className='rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-4 sm:p-5'>
                  <div className='flex items-center gap-2.5'>
                    <Check />
                    <h3 className='text-sm font-bold text-[var(--foreground)] sm:text-base'>{title}</h3>
                  </div>
                  <p className='mt-2 text-xs leading-relaxed text-[var(--muted-foreground)] sm:text-sm'>{body}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ─── 비즈니스 모델 + 뉴욕 ─── */

const REVENUE_ITEMS = [
  'Misaeng Premium, an optional subscription with visa sponsorship data, salary data and more alerts',
  "Premium paid by parents who link to their student's account",
  'Rental brokerage in New York City through New York–licensed real estate agents',
]

function CompanySection() {
  return (
    <section className='border-t border-[var(--border)] bg-[var(--surface)] py-14 sm:py-20' aria-labelledby='business-heading'>
      <div className='mx-auto grid max-w-7xl gap-6 px-4 sm:px-6 lg:grid-cols-2 lg:px-8'>
        <div className='rounded-3xl border border-[var(--border)] bg-[var(--surface-elevated)] p-6 sm:p-8'>
          <Eyebrow>Business model</Eyebrow>
          <h2 id='business-heading' className='mt-3 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl'>
            Free at the core
          </h2>
          <p className='mt-3 text-sm leading-relaxed text-[var(--muted-foreground)] sm:text-base'>
            The core of Misaeng—communities, job postings, visa news, housing and the marketplace—is free to use. We earn
            revenue in ways that add value for members:
          </p>
          <ul className='mt-5 space-y-3'>
            {REVENUE_ITEMS.map((item) => (
              <li key={item} className='flex items-start gap-3'>
                <span className='mt-2 h-2 w-2 shrink-0 rounded-full bg-brand' aria-hidden />
                <span className='min-w-0 text-sm font-medium text-[var(--foreground)] sm:text-base'>{item}</span>
              </li>
            ))}
          </ul>
          <p className='mt-5 text-sm leading-relaxed text-[var(--muted-foreground)]'>
            Points reward helpful contributions, so the community keeps getting more useful as it grows.
          </p>
        </div>
        <div className='overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface-elevated)]'>
          <div className='relative aspect-[2/1] w-full'>
            <Image
              src='/img/map_2.png'
              alt="Map of New York City, Misaeng's home base"
              fill
              className='object-cover'
              sizes='(max-width: 1024px) 100vw, 40rem'
            />
            <span className='absolute bottom-3 left-3 rounded-full bg-brand px-3 py-1 text-xs font-semibold text-white shadow-md'>
              New York City · Live now
            </span>
          </div>
          <div className='p-6 sm:p-8'>
            <Eyebrow>Based in New York</Eyebrow>
            <h2 className='mt-3 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl'>A local team in NYC</h2>
            <p className='mt-3 text-sm leading-relaxed text-[var(--muted-foreground)] sm:text-base'>
              Misaeng LLC is based in New York City. Our local team supports members, works with New York–licensed real
              estate agents, and keeps housing and city content up to date. Jobs, visa and community features work
              wherever you study in the U.S.; local housing and city guides start in New York, then grow along the East
              Coast.
            </p>
            <Link href='/contact' className='mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline'>
              Contact us <span aria-hidden>→</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}

export function ServiceScreen() {
  return (
    <div className='min-h-screen min-w-0 overflow-x-hidden bg-[var(--background)]'>
      <HeroSection />
      <HowItWorksSection />
      <SpotlightsSection />
      <TrustSection />
      <PremiumSection />
      <CompanySection />
      <FinalCta />
    </div>
  )
}
