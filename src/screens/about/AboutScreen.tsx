'use client'

import Image from 'next/image'

import { AboutTeamSection } from './AboutTeamSection'
import type { AboutTeamMember } from '@lib/about/team'

/** What Misaeng does today (moved from Roadmap, owner 12-21). Photos: Unsplash License. */
const TODAY = [
  {
    tag: 'Careers & Visa',
    title: 'Land the job, keep the visa',
    subtitle: 'Daily postings · Program tracker · Sponsor data',
    image: '/img/roadmap/careers.jpg',
    alt: 'Student working on a laptop',
    description:
      'New internships and jobs every morning, summarized in your language. Know which companies sponsor H-1B and green cards before you apply.',
  },
  {
    tag: 'Community',
    title: 'Your people, in your language',
    subtitle: '7 language communities',
    image: '/img/about-community.jpg',
    alt: 'Students gathered around a table, looking at a tablet together',
    description:
      'Korean, Vietnamese, Chinese, Taiwanese, Japanese, Thai and Global communities. Ask anything and get answers from people who have been there.',
  },
  {
    tag: 'Housing',
    title: 'Find your first home',
    subtitle: 'Licensed agents · Roommates · Sublets',
    image: '/img/about-housing.jpg',
    alt: 'Two roommates high-fiving while unpacking boxes in their new apartment',
    description:
      'Rent safely with New York–licensed agents, or find a roommate or sublet from students you can trust.',
  },
  {
    tag: 'Mentors',
    title: 'Learn from people inside',
    subtitle: 'Coffee chats · Interview reviews',
    image: '/img/about-coffee-chat.jpg',
    alt: 'A student smiling during a coffee chat',
    description:
      'Read real interview reviews and book a coffee chat with verified people already working where you want to be.',
  },
] as const

export type AboutStats = {
  members: number
  postings: number
  hiringCompanies: number
  new24h: { companies: number; postings: number }
  new7d: number
  companies: number
  h1b: number | null
  greenCard: number | null
  updatedAt: number
}

const fmt = (n: number) => n.toLocaleString('en-US')

export function AboutScreen({ members, stats }: { members: AboutTeamMember[]; stats: AboutStats | null }) {
  const updated = stats
    ? new Date(stats.updatedAt).toLocaleString('en-US', {
        timeZone: 'America/New_York',
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    : null
  return (
    <div className='min-h-screen min-w-0 overflow-x-hidden bg-[var(--background)]'>
      {/* Hero */}
      <header className='bg-[var(--background)]'>
        <div className='mx-auto max-w-7xl px-4 py-8 text-center sm:px-6 sm:py-8 sm:text-left lg:px-8 lg:py-10'>
          <p className='text-[10px] font-semibold uppercase tracking-[0.28em] text-[var(--muted)]'>
            About Us
          </p>
          <p className='mt-3 text-2xl font-light leading-tight tracking-tight text-[var(--foreground)] sm:mt-4 sm:text-4xl md:text-5xl lg:text-6xl lg:leading-[1.1]'>
            Far from home, <span className='font-bold'>never on your own.</span>
          </p>
          <p className='mt-4 text-base font-semibold tracking-tight text-brand sm:mt-6 sm:text-xl md:text-2xl'>
            The All-in-One App <br className='sm:hidden' /> for International Students in the U.S.
          </p>
          <p className='mt-3 text-sm leading-[1.65] text-[var(--muted-foreground)] sm:mt-4 sm:text-base sm:leading-[1.7]'>
            Your first apartment, your first internship, your first visa question—we help international{' '}
            <br className='sm:hidden' />
            students and young professionals build a life in the U.S., in their own language.
          </p>
        </div>
      </header>

      {/* SECTION 1 — What we stand for */}
      <section className='mx-auto max-w-7xl border-t border-[var(--border)] px-4 pt-8 pb-8 text-center sm:px-6 sm:pt-12 sm:pb-14 sm:text-left lg:px-8'>
        <h2 className='text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl'>
          What We Stand For
        </h2>
        <p className='mt-3 text-base text-[var(--muted-foreground)]'>
          Two ideas behind everything we build
        </p>
        <div className='mt-6 space-y-6 sm:mt-10 sm:space-y-10 md:space-y-12'>
          {/* One app — image left, text right */}
          <article className='flex flex-col overflow-hidden rounded-2xl bg-[var(--surface)] shadow-sm md:flex-row md:gap-8'>
            <div className='relative h-44 w-full shrink-0 sm:h-52 md:h-auto md:min-h-[240px] md:w-[36%]'>
              <Image
                src='/img/about-campus-friends.jpg'
                alt='Three students chatting with their notes outside a campus building'
                fill
                className='object-cover object-center'
                sizes='(max-width: 768px) 100vw, 36vw'
              />
            </div>
            <div className='flex min-w-0 flex-col justify-center px-4 py-6 sm:px-6 sm:py-8 md:pl-0 md:pr-10 md:py-10'>
              <p className='text-xs font-semibold uppercase tracking-[0.2em] text-brand'>
                One App
              </p>
              <h2 className='mt-1.5 text-lg font-bold tracking-tight text-[var(--foreground)] sm:mt-2 sm:text-xl md:text-2xl'>
                Everything you need, in one place
              </h2>
              <p className='mt-3 text-sm leading-relaxed text-[var(--muted-foreground)] sm:mt-4'>
                Arriving in the U.S. means figuring out housing, classes, internships and visas all
                at once—usually across scattered apps, group chats and websites. Misaeng puts them in
                one place, in your language, so you spend less time searching and more time living.
              </p>
            </div>
          </article>

          {/* Real people — text left, image right */}
          <article className='flex flex-col overflow-hidden rounded-2xl bg-[var(--surface)] shadow-sm md:flex-row-reverse md:gap-8'>
            <div className='relative h-44 w-full shrink-0 sm:h-52 md:h-auto md:min-h-[240px] md:w-[36%]'>
              <Image
                src='/img/halftherent.jpeg'
                alt='Two friends laughing together in a New York City apartment'
                fill
                className='object-cover object-center'
                sizes='(max-width: 768px) 100vw, 36vw'
              />
            </div>
            <div className='flex min-w-0 flex-col justify-center px-4 py-6 sm:px-6 sm:py-8 md:pl-6 md:pr-0 md:py-10'>
              <p className='text-xs font-semibold uppercase tracking-[0.2em] text-brand'>
                Real People
              </p>
              <h2 className='mt-1.5 text-lg font-bold tracking-tight text-[var(--foreground)] sm:mt-2 sm:text-xl md:text-2xl'>
                More than an app—a place to belong
              </h2>
              <p className='mt-3 text-sm leading-relaxed text-[var(--muted-foreground)] sm:mt-4'>
                The best answers come from people who have been where you are. In our communities,
                verified students and professionals share what they know—from interview tips to
                the best first apartment.
              </p>
            </div>
          </article>
        </div>
      </section>

      {/* What Misaeng does today — photo cards */}
      <section className='mx-auto max-w-7xl border-t border-[var(--border)] px-4 pt-8 pb-8 text-center sm:px-6 sm:pt-12 sm:pb-14 sm:text-left lg:px-8'>
        <h2 className='text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl'>
          What You Can Do with Misaeng
        </h2>
        <p className='mt-3 text-base text-[var(--muted-foreground)]'>
          Career, community, housing and mentors, live today on iOS and Android in 7 languages.
        </p>
        <ul className='mt-6 grid gap-5 text-left sm:mt-8 sm:grid-cols-2 lg:grid-cols-4'>
          {TODAY.map((item) => (
            <li
              key={item.title}
              className='flex flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] shadow-lg'
            >
              <div className='relative aspect-[5/4.4] w-full overflow-hidden'>
                <Image
                  src={item.image}
                  alt={item.alt}
                  fill
                  className='object-cover object-center'
                  sizes='(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw'
                />
                <div className='absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/10' aria-hidden />
                <span className='absolute top-3 left-3 rounded-full bg-white/90 px-2.5 py-1 text-xs font-bold text-[var(--foreground)]'>
                  {item.tag}
                </span>
                <div className='absolute inset-x-0 bottom-0 p-4 sm:p-5'>
                  <h3 className='text-xl font-bold tracking-tight text-white'>{item.title}</h3>
                  <p className='mt-1 text-sm font-semibold text-white/85'>{item.subtitle}</p>
                </div>
              </div>
              <p className='flex-1 p-4 text-sm leading-relaxed text-[var(--muted-foreground)] sm:p-5'>
                {item.description}
              </p>
            </li>
          ))}
        </ul>
      </section>

      {/* Misaeng live — real numbers from the app (owner 12-21) */}
      {stats && (
        <section className='mx-auto max-w-7xl border-t border-[var(--border)] px-4 pt-8 pb-8 sm:px-6 sm:pt-12 sm:pb-14 lg:px-8'>
          <div className='flex flex-col gap-2 text-center sm:flex-row sm:items-end sm:justify-between sm:text-left'>
            <div>
              <h2 className='text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl'>Misaeng, Live</h2>
              <p className='mt-3 text-base text-[var(--muted-foreground)]'>Real numbers from the app, right now.</p>
            </div>
            <p className='inline-flex items-center justify-center gap-2 text-xs font-medium text-[var(--muted-foreground)] sm:justify-end'>
              <span className='relative flex h-2 w-2' aria-hidden>
                <span className='absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75' />
                <span className='relative inline-flex h-2 w-2 rounded-full bg-emerald-500' />
              </span>
              Live · updated {updated} ET
            </p>
          </div>

          <div className='mt-6 grid gap-4 text-left sm:mt-8 lg:grid-cols-3'>
            {/* Headline: new openings today */}
            <div className='relative overflow-hidden rounded-2xl bg-[var(--foreground)] p-6 text-[var(--background)] shadow-lg sm:p-8 lg:col-span-2'>
              <div className='absolute inset-0 bg-[radial-gradient(ellipse_70%_90%_at_100%_0%,rgb(var(--brand-rgb)/0.35),transparent)]' aria-hidden />
              <div className='relative'>
                <p className='text-xs font-semibold uppercase tracking-[0.2em] opacity-70'>
                  {stats.new24h.postings > 0 ? 'Last 24 hours' : 'This week'}
                </p>
                <p className='mt-3 text-5xl font-bold tracking-tight sm:text-6xl'>
                  {fmt(stats.new24h.postings > 0 ? stats.new24h.postings : stats.new7d)}
                </p>
                <p className='mt-2 text-lg font-semibold sm:text-xl'>
                  {stats.new24h.postings > 0 ? (
                    <>
                      new openings at <span className='text-brand'>{fmt(stats.new24h.companies)} companies</span>
                    </>
                  ) : (
                    <>
                      new openings, <span className='text-brand'>{fmt(stats.postings)} open now</span>
                    </>
                  )}
                </p>
                <p className='mt-4 max-w-md text-sm opacity-70'>
                  Internships, new-grad and experienced roles collected from company career sites, summarized in your
                  language every morning.
                </p>
                <div className='mt-6 flex flex-wrap gap-x-8 gap-y-3 border-t border-white/15 pt-5 text-sm'>
                  <p>
                    <span className='block text-2xl font-bold'>{fmt(stats.new7d)}</span>
                    <span className='opacity-70'>new this week</span>
                  </p>
                  <p>
                    <span className='block text-2xl font-bold'>{fmt(stats.postings)}</span>
                    <span className='opacity-70'>open roles now</span>
                  </p>
                  <p>
                    <span className='block text-2xl font-bold'>{fmt(stats.hiringCompanies)}</span>
                    <span className='opacity-70'>companies hiring</span>
                  </p>
                </div>
              </div>
            </div>

            {/* Members */}
            <div className='flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-6 shadow-lg sm:p-8'>
              <div>
                <p className='text-xs font-semibold uppercase tracking-[0.2em] text-[var(--muted-foreground)]'>Members</p>
                <p className='mt-3 text-5xl font-bold tracking-tight text-[var(--foreground)] sm:text-6xl'>{fmt(stats.members)}</p>
                <p className='mt-2 text-sm text-[var(--muted-foreground)]'>international students and young professionals</p>
              </div>
              <p className='mt-6 text-sm font-medium text-[var(--foreground)]'>7 communities · 7 languages</p>
            </div>
          </div>

          {/* Supporting numbers */}
          <dl className='mt-4 grid grid-cols-1 gap-4 text-left sm:grid-cols-3'>
            {[
              { value: stats.companies, label: 'Companies tracked', note: 'with interview reviews and visa history' },
              { value: stats.h1b, label: 'H-1B sponsors', note: 'from U.S. Department of Labor data' },
              { value: stats.greenCard, label: 'Green-card sponsors', note: 'PERM filings by company' },
            ]
              .filter((n) => n.value != null)
              .map((n) => (
                <div key={n.label} className='rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-5 shadow-sm'>
                  <dt className='text-sm font-semibold text-[var(--foreground)]'>{n.label}</dt>
                  <dd className='mt-1 text-3xl font-bold tracking-tight text-brand'>{fmt(n.value as number)}</dd>
                  <dd className='mt-1 text-xs text-[var(--muted-foreground)]'>{n.note}</dd>
                </div>
              ))}
          </dl>
        </section>
      )}

      <AboutTeamSection members={members} />

      {/* Office & Contact */}
      <section className='mx-auto max-w-7xl border-t border-[var(--border)] px-4 pt-8 pb-12 sm:px-6 sm:pt-10 sm:pb-16 lg:px-8'>
        <h2 className='text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl'>
          Get in Touch
        </h2>
        <p className='mt-3 text-base text-[var(--muted-foreground)]'>Office & Contact</p>
        <div className='mt-4 flex flex-col gap-1 text-sm text-[var(--foreground)] sm:mt-5 sm:gap-2'>
          <p className='font-medium'>45 Rockefeller Plaza, Fl 20, New York, NY 10111</p>
          <p>
            <span className='text-[var(--muted-foreground)]'>Email</span>{' '}
            <a
              href='mailto:info@misaeng.com'
              className='font-medium text-brand underline-offset-2 hover:underline'
            >
              info@misaeng.com
            </a>
          </p>
        </div>
      </section>
    </div>
  )
}
