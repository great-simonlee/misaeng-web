'use client'

import Image from 'next/image'
import Link from 'next/link'

/* ─── Hero: Careers/다른 페이지와 동일한 타이틀 블록 ─── */
function HeroSection() {
  return (
    <header className='bg-[var(--background)]'>
      <div className='mx-auto max-w-7xl px-4 py-8 text-center sm:px-6 sm:py-8 sm:text-left lg:px-8 lg:py-10'>
        <p className='text-[10px] font-semibold uppercase tracking-[0.28em] text-[var(--muted)]'>
          Our Service
        </p>
        <h1 className='mt-3 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-4xl lg:text-[2.75rem] lg:leading-[1.15]'>
          <span className='inline-flex items-baseline gap-2'>
            <Image
              src='/img/app_icon.png'
              alt=''
              width={40}
              height={40}
              className='h-8 w-8 shrink-0 rounded-lg self-center sm:h-9 sm:w-9 lg:h-10 lg:w-10'
              aria-hidden
            />
            <span className='text-brand'>Misaeng:</span>
          </span>{' '}
          The All-in-One App for International Students in the U.S.
        </h1>
        <p className='mt-3 max-w-xl text-sm leading-[1.65] text-[var(--muted-foreground)] sm:mt-4 sm:text-base sm:leading-[1.7]'>
          Land, find a place, find your people, get hired. <br className='sm:hidden' /> Misaeng
          covers every step of life as an international student in the U.S.—from your first
          apartment to your first offer and your H-1B—in your language.
        </p>
      </div>
    </header>
  )
}

/* ─── How Misaeng Works: Career & Visa | Life & Community + 공유 신뢰 레이어 ─── */
const AGENT_STEPS = [
  {
    num: 1,
    title: 'Daily Job Postings in Your Language',
    description:
      'Internship, new-grad and experienced roles are collected every day from company career sites and job boards, then summarized in your language. Get a daily alert with what just opened — no more checking career pages one by one.',
  },
  {
    num: 2,
    title: 'Internship Tracker & Company Pages',
    description:
      'Track the internship programs you care about and get a reminder the day applications open. Each company page puts postings, interview reviews and job reviews side by side, so you walk into every interview prepared.',
  },
  {
    num: 3,
    title: 'Visa Updates & Sponsorship Data',
    description: (
      <>
        See which companies sponsored H-1B visas and PERM green cards — and at what wages — with{' '}
        <strong className='text-[var(--foreground)]'>sponsorship history from official U.S. Department of Labor data</strong>{' '}
        (Premium). Weekday USCIS news and monthly Visa Bulletin updates keep you current, and you
        can ask a verified engineer at the company you&apos;re interviewing with for a coffee chat.
      </>
    ),
  },
]

const ROOM_SEEKER_STEPS = [
  {
    num: 1,
    title: 'Join Your Community',
    description:
      'Join the Korean, Vietnamese, Chinese, Taiwanese, Japanese, Thai or Global community and use the whole app in your language. Ask the questions you would never post on a public forum.',
  },
  {
    num: 2,
    title: 'Find Housing & Roommates',
    description: (
      <>
        Rent your first U.S. apartment through{' '}
        <strong className='text-[var(--foreground)]'>New York–licensed real estate agents</strong>,
        find a roommate or a summer sublet, and read up on the building before you tour. Live in
        New York City.
      </>
    ),
  },
  {
    num: 3,
    title: 'Marketplace, Food & Local Tips',
    description:
      'Furnish your room from the used-goods marketplace, find the restaurant that tastes like home, and pick up local tips from members who arrived a year before you.',
  },
  {
    num: 4,
    title: 'Ask, Answer & Earn Points',
    description:
      'Post in the feed, Q&A and boards, answer the daily question, and earn points when your answer helps the next student who arrives.',
  },
]

function WorkflowSection() {
  return (
    <section
      className='relative overflow-hidden bg-gradient-to-b from-white to-[#F8FAFC] py-12 sm:py-16 lg:py-20'
      aria-labelledby='workflow-heading'
    >
      {/* Subtle grid / noise for depth */}
      <div
        className='absolute inset-0 bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-[size:4rem_4rem] opacity-[0.4]'
        aria-hidden
      />

      <div className='relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8'>
        {/* Section header */}
        <div className='text-center sm:text-left'>
          <h2
            id='workflow-heading'
            className='text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl'
          >
            How Misaeng Works
          </h2>
          <p className='mt-4 max-w-xl text-base leading-relaxed text-[var(--muted-foreground)]'>
            From arrival to offer letter <br className='sm:hidden' /> — one app for every
            step.
          </p>
        </div>

        {/* Two-column: Career & Visa | Life & Community */}
        <div className='mt-8 grid grid-cols-1 gap-12 lg:grid-cols-2 lg:gap-16 lg:mt-10'>
          {/* PART 1 — Career & Visa */}
          <div className='relative'>
            <div className='mb-8 flex items-center gap-3'>
              <span
                className='flex h-10 w-10 items-center justify-center rounded-xl bg-brand/10 text-brand'
                aria-hidden
              >
                <svg
                  className='h-5 w-5'
                  fill='none'
                  viewBox='0 0 24 24'
                  stroke='currentColor'
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap='round'
                    strokeLinejoin='round'
                    d='M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4'
                  />
                </svg>
              </span>
              <div>
                <span className='text-xs font-semibold uppercase tracking-widest text-[var(--muted)]'>
                  Career & Visa
                </span>
                <h3 className='mt-0.5 text-xl font-bold tracking-tight text-[var(--foreground)]'>
                  Build Your Career in the U.S.
                </h3>
              </div>
            </div>
            <div className='space-y-5'>
              {AGENT_STEPS.map((step) => (
                <div
                  key={step.num}
                  className='group relative overflow-hidden rounded-2xl border border-[var(--border)]/80 bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-all duration-300 hover:-translate-y-0.5 hover:border-brand/25 hover:shadow-[0_24px_48px_-12px_rgb(var(--brand-rgb)/0.15)] sm:p-7'
                >
                  <span
                    className='absolute left-0 top-0 h-full w-1 bg-gradient-to-b from-brand/0 via-brand/40 to-brand/0 opacity-0 transition-opacity group-hover:opacity-100'
                    aria-hidden
                  />
                  <span className='text-xs font-bold tracking-widest text-brand/80'>
                    Step {String(step.num).padStart(2, '0')}
                  </span>
                  <h4 className='mt-2 text-base font-bold tracking-tight text-[var(--foreground)] sm:text-lg'>
                    {step.title}
                  </h4>
                  <p className='mt-3 text-sm leading-[1.65] text-[var(--muted-foreground)]'>
                    {step.description}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* PART 2 — Life & Community */}
          <div className='relative'>
            <div className='mb-8 flex items-center gap-3'>
              <span
                className='flex h-10 w-10 items-center justify-center rounded-xl bg-brand/10 text-brand'
                aria-hidden
              >
                <svg
                  className='h-5 w-5'
                  fill='none'
                  viewBox='0 0 24 24'
                  stroke='currentColor'
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap='round'
                    strokeLinejoin='round'
                    d='M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z'
                  />
                </svg>
              </span>
              <div>
                <span className='text-xs font-semibold uppercase tracking-widest text-[var(--muted)]'>
                  Life & Community
                </span>
                <h3 className='mt-0.5 text-xl font-bold tracking-tight text-[var(--foreground)]'>
                  Settle In and Belong
                </h3>
              </div>
            </div>
            <div className='space-y-5'>
              {ROOM_SEEKER_STEPS.map((step) => (
                <div
                  key={step.num}
                  className='group relative overflow-hidden rounded-2xl border border-[var(--border)]/80 bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-all duration-300 hover:-translate-y-0.5 hover:border-brand/25 hover:shadow-[0_24px_48px_-12px_rgb(var(--brand-rgb)/0.15)] sm:p-7'
                >
                  <span
                    className='absolute left-0 top-0 h-full w-1 bg-gradient-to-b from-brand/0 via-brand/40 to-brand/0 opacity-0 transition-opacity group-hover:opacity-100'
                    aria-hidden
                  />
                  <span className='text-xs font-bold tracking-widest text-brand/80'>
                    Step {String(step.num).padStart(2, '0')}
                  </span>
                  <h4 className='mt-2 text-base font-bold tracking-tight text-[var(--foreground)] sm:text-lg'>
                    {step.title}
                  </h4>
                  <p className='mt-3 text-sm leading-[1.65] text-[var(--muted-foreground)]'>
                    {step.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Convergence */}
        <div className='mt-14 flex flex-col items-center gap-4 lg:mt-16' aria-hidden>
          <div className='flex items-center gap-2'>
            <span className='h-px w-16 bg-gradient-to-r from-transparent to-brand/40' />
            <span className='flex h-10 w-10 items-center justify-center rounded-full border-2 border-brand/30 bg-white text-brand shadow-lg shadow-brand/10'>
              <svg
                className='h-5 w-5'
                fill='none'
                viewBox='0 0 24 24'
                stroke='currentColor'
                strokeWidth={2}
              >
                <path strokeLinecap='round' strokeLinejoin='round' d='M13 10V3L4 14h7v7l9-11h-7z' />
              </svg>
            </span>
            <span className='h-px w-16 bg-gradient-to-l from-transparent to-brand/40' />
          </div>
          <span className='text-xs font-semibold uppercase tracking-widest text-[var(--muted)]'>
            One App
          </span>
          <svg
            className='h-6 w-6 text-brand/50'
            fill='none'
            viewBox='0 0 24 24'
            stroke='currentColor'
            strokeWidth={2}
          >
            <path strokeLinecap='round' strokeLinejoin='round' d='M19 14l-7 7m0 0l-7-7m7 7V3' />
          </svg>
        </div>

        {/* PART 3 — Shared trust layer */}
        <div className='mt-10 rounded-3xl border border-brand/15 bg-gradient-to-br from-white via-white to-brand/[0.03] p-8 shadow-[0_8px_30px_rgb(var(--brand-rgb)/0.08)] sm:mt-12 sm:p-10 lg:p-12'>
          <div className='flex flex-col gap-6 sm:flex-row sm:items-start sm:gap-8'>
            <span
              className='flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand/10 text-brand'
              aria-hidden
            >
              <svg
                className='h-7 w-7'
                fill='none'
                viewBox='0 0 24 24'
                stroke='currentColor'
                strokeWidth={2}
              >
                <path
                  strokeLinecap='round'
                  strokeLinejoin='round'
                  d='M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z'
                />
              </svg>
            </span>
            <div className='min-w-0 flex-1'>
              <h3 className='text-xl font-bold tracking-tight text-[var(--foreground)] sm:text-2xl'>
                One Verified Community
              </h3>
              <p className='mt-4 text-sm leading-[1.7] text-[var(--muted-foreground)] sm:text-base'>
                Misaeng connects{' '}
                <strong className='font-semibold text-[var(--foreground)]'>
                  international students
                </strong>
                ,{' '}
                <strong className='font-semibold text-[var(--foreground)]'>
                  young professionals
                </strong>
                , and{' '}
                <strong className='font-semibold text-[var(--foreground)]'>
                  verified people working at companies
                </strong>
                . Members verify with a school email or their workplace, so the answers, reviews and
                coffee chats you find come from real people who have walked the same path. Jobs,
                visa and community features work anywhere in the U.S.
              </p>
              <p className='mt-4 text-sm leading-[1.7] text-[var(--muted-foreground)]'>
                Want more? Optional Premium adds visa sponsorship data, salary data and more alerts —
                and parents can link to a student&apos;s account and pay for it.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ─── Misaeng Verified Standard: 프레임워크 3개 카테고리 ─── */
const VERIFIED_GROUPS = [
  {
    title: 'Trusted Sources',
    items: [
      'Postings from Company Career Sites & Job Boards',
      'Visa Data from the U.S. Department of Labor',
      'Rentals through New York–Licensed Agents',
    ],
  },
  {
    title: 'Verified People',
    items: ['School Email Verification', 'Workplace Verification'],
  },
  {
    title: 'Participant Transparency',
    items: ['Reporting, Blocking & Clear Safety Rules'],
    footer: (
      <>
        <p className='mt-4 text-sm leading-relaxed text-slate-400'>
          Students verify with their school email address. Working professionals verify their
          workplace, and the mentors who offer coffee chats and answer career questions are
          verified people working at their companies.
        </p>
        <p className='mt-3 text-sm leading-relaxed text-slate-400'>
          Misaeng also provides built-in safety features, including reporting tools, the ability to
          block unwanted messages, and clear community safety rules. Parents can link to a
          student&apos;s account. These safeguards help prevent fraud and harassment and keep every
          community respectful.
        </p>
      </>
    ),
  },
]

function VerifiedStandardSection() {
  return (
    <section
      className='bg-[var(--surface)] pt-8 pb-20 sm:pt-10 sm:pb-24 lg:pt-12 lg:pb-28'
      aria-labelledby='verified-heading'
    >
      <div className='mx-auto max-w-7xl px-4 sm:px-6 lg:px-8'>
        <div className='text-center sm:text-left'>
          <h2
            id='verified-heading'
            className='text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl'
          >
            Misaeng Verified Standard
          </h2>
          <p className='mt-4 text-[var(--muted-foreground)] leading-relaxed'>
            Misaeng&apos;s Verified Standard is how we keep information reliable and people real.
            We draw on official and first-hand sources, verify members through their school or
            workplace, and give everyone the tools to stay safe — so you can make big decisions
            about your career, visa and home with confidence.
          </p>
        </div>
        <div className='mt-12 rounded-3xl border border-[var(--border)] bg-[var(--foreground)] p-4 shadow-2xl sm:p-10 lg:p-12'>
          {/* 상단 2열: Trusted Sources, Verified People */}
          <div className='grid grid-cols-1 gap-10 sm:grid-cols-2'>
            {VERIFIED_GROUPS.filter((g) => g.title !== 'Participant Transparency').map((group) => (
              <div key={group.title} className='space-y-4'>
                <h3 className='text-xs font-semibold uppercase tracking-widest text-brand'>
                  {group.title}
                </h3>
                <ul className='space-y-3'>
                  {group.items.map((item) => (
                    <li key={item} className='flex items-center gap-4 text-white'>
                      <span
                        className='flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand'
                        aria-hidden
                      >
                        <svg
                          className='h-4 w-4'
                          fill='none'
                          viewBox='0 0 24 24'
                          stroke='currentColor'
                          strokeWidth={2.5}
                        >
                          <path strokeLinecap='round' strokeLinejoin='round' d='M5 13l4 4L19 7' />
                        </svg>
                      </span>
                      <span className='font-medium'>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          {/* 하단 풀폭: Participant Transparency */}
          <div className='mt-8 space-y-4 border-t border-white/10 pt-6 sm:mt-10 sm:pt-10'>
            {VERIFIED_GROUPS.filter((g) => g.title === 'Participant Transparency').map((group) => (
              <div key={group.title}>
                <h3 className='text-xs font-semibold uppercase tracking-widest text-brand'>
                  {group.title}
                </h3>
                <ul className='mt-4 space-y-3'>
                  {group.items.map((item) => (
                    <li key={item} className='flex items-center gap-4 text-white'>
                      <span
                        className='flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand'
                        aria-hidden
                      >
                        <svg
                          className='h-4 w-4'
                          fill='none'
                          viewBox='0 0 24 24'
                          stroke='currentColor'
                          strokeWidth={2.5}
                        >
                          <path strokeLinecap='round' strokeLinejoin='round' d='M5 13l4 4L19 7' />
                        </svg>
                      </span>
                      <span className='font-medium'>{item}</span>
                    </li>
                  ))}
                </ul>
                {'footer' in group && <div className='mt-4'>{group.footer}</div>}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

/* ─── Business Model + New York City: 다크 배경(How we do it 스타일) 안으로 통합 ─── */
const REVENUE_ITEMS = [
  'Misaeng Premium, an optional subscription with visa sponsorship data, salary data and more alerts',
  "Premium paid by parents who link to their student's account",
  'Rental brokerage in New York City through New York–licensed real estate agents',
]

function BusinessModelSection() {
  return (
    <section
      className='relative bg-[var(--foreground)] py-16 sm:py-20 lg:py-24'
      aria-labelledby='business-heading'
    >
      <div
        className='absolute inset-0 bg-[radial-gradient(ellipse_70%_50%_at_50%_0%,rgb(var(--brand-rgb)/0.15),transparent_50%)]'
        aria-hidden
      />
      <div className='relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8'>
        <div className='grid grid-cols-1 gap-12 lg:grid-cols-2 lg:gap-16'>
          <div>
            <h2
              id='business-heading'
              className='text-2xl font-bold tracking-tight text-white sm:text-3xl'
            >
              Business Model
            </h2>
            <p className='mt-4 text-white leading-relaxed'>
              The core of Misaeng — communities, job postings, visa news, housing and the
              marketplace — is free to use. We earn revenue in ways that add value for members.
            </p>
            <p className='mt-3 text-white'>Revenue streams include:</p>
            <ul className='mt-6 space-y-3'>
              {REVENUE_ITEMS.map((item) => (
                <li key={item} className='flex items-start gap-3'>
                  <span className='mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand' aria-hidden />
                  <span className='min-w-0 text-sm font-medium text-white break-words sm:text-base'>
                    {item}
                  </span>
                </li>
              ))}
            </ul>
            <p className='mt-8 text-sm leading-relaxed text-slate-400'>
              Premium is optional: everyone gets the everyday tools, and members who want deeper
              data for their job search and visa planning can upgrade.
            </p>
            <p className='mt-4 text-sm leading-relaxed text-slate-400'>
              Points reward helpful contributions, so the community keeps getting more useful as it
              grows.
            </p>
          </div>
          <div>
            <h2
              id='presence-heading'
              className='text-2xl font-bold tracking-tight text-white sm:text-3xl'
            >
              Based in New York
            </h2>
            <p className='mt-4 text-base leading-relaxed text-white'>
              Misaeng LLC is based in New York City. Our local team supports members, works with
              New York–licensed real estate agents, and keeps housing and city content up to date.
            </p>
            <p className='mt-4 text-base leading-relaxed text-white'>
              Local housing and city content are live in New York, growing along the East Coast—New England,
              the DC area and the Southeast. Jobs, visa and community features work anywhere in the U.S.
            </p>
            <div
              className='relative mt-8 aspect-[2/1] max-w-md overflow-hidden rounded-2xl border border-white/10 bg-white/5'
              aria-hidden
            >
              <Image
                src='/img/map_2.png'
                alt="Map of New York City, Misaeng's home base"
                fill
                className='object-cover'
                sizes='(max-width: 768px) 100vw, 28rem'
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ─── CTA: 풀와이드 브랜드 섹션 ─── */
function CTASection() {
  return (
    <section
      className='relative overflow-hidden bg-[var(--foreground)] py-16 sm:py-20'
      aria-labelledby='cta-heading'
    >
      <div
        className='absolute inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_100%,rgb(var(--brand-rgb)/0.25),transparent_60%)]'
        aria-hidden
      />
      <div className='relative mx-auto max-w-7xl px-4 text-left sm:px-6 sm:text-center lg:px-8'>
        <h2 id='cta-heading' className='text-2xl font-bold tracking-tight text-white sm:text-3xl'>
          Built for international students in the U.S. —
        </h2>
        <p className='mt-3 text-slate-400'>
          careers, visas, housing and community in one app, in 7 languages.
        </p>
        <div className='mt-8 flex justify-start sm:justify-center'>
          <Link
            href='/contact'
            className='inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-[var(--brand)] px-8 py-4 text-base font-semibold text-white shadow-xl shadow-[var(--brand)]/30 transition hover:bg-[var(--brand-hover)] hover:shadow-[var(--brand)]/40 active:scale-[0.98]'
          >
            Contact us
            <span aria-hidden>→</span>
          </Link>
        </div>
      </div>
    </section>
  )
}

export function ServiceScreen() {
  return (
    <div className='min-h-screen min-w-0 overflow-x-hidden bg-[var(--background)]'>
      <HeroSection />
      <WorkflowSection />
      <VerifiedStandardSection />
      <BusinessModelSection />
      <CTASection />
    </div>
  )
}
