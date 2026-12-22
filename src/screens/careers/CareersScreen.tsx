'use client'

import Link from 'next/link'
import { Fragment, useState, useEffect } from 'react'

import {
  EMPLOYMENT_LABELS,
  formatApplyBy,
  positionEyebrow,
  richSegments,
  type CareersData,
  type JobPosition,
} from '@lib/careers/careers'

/*
 * misaeng.com/careers (2026-12-21 redesign): hero → mission → why Misaeng → how we work → where we're going →
 * open roles (ERP) → hiring process → closing CTA. Page text + positions still come from the ERP (Admin → Hiring).
 */

const EYEBROW = 'inline-block text-[10px] font-semibold uppercase tracking-[0.28em] text-brand'
const H2 = 'mt-3 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:mt-4 sm:text-4xl md:leading-[1.15]'

function RichText({ value }: { value: string }) {
  return (
    <>
      {richSegments(value).map((segment, i) =>
        'br' in segment ? (
          <Fragment key={i}>
            {' '}
            <br className='hidden sm:block' />
          </Fragment>
        ) : segment.bold ? (
          <strong key={i} className='font-semibold text-[var(--foreground)]'>
            {segment.text}
          </strong>
        ) : (
          <Fragment key={i}>{segment.text}</Fragment>
        )
      )}
    </>
  )
}

/* ── Content (facts only) ───────────────────────────────────────────────────────────────────────────────────────── */

const HERO_FACTS = ['7 languages', '7 communities', 'iOS & Android', 'New York City'] as const

const PRODUCT = [
  { icon: '💼', title: 'Jobs & internships', body: 'New roles every morning, summarized in 7 languages.' },
  { icon: '🛂', title: 'Visa', body: 'Visa news in plain language and DOL sponsorship data by company.' },
  { icon: '🏠', title: 'Housing', body: 'Apartments with NY-licensed agents, plus roommates and sublets.' },
  {
    icon: '💬',
    title: 'Communities',
    body: 'Korean, Vietnamese, Chinese, Taiwanese, Japanese, Thai and Global.',
  },
] as const

const WHY = [
  {
    title: 'A problem you have lived',
    body: 'Finding a sponsoring employer, an apartment without a U.S. credit history, people who get it. You will work on problems you or your friends have actually had.',
  },
  {
    title: 'Small team, big ownership',
    body: 'No layers between you and the result. You own real pieces of the product and the business, and you see what they change.',
  },
  {
    title: 'Built for a multilingual community',
    body: 'One product, seven languages, many cultures. Your language and background are part of how we build, not a footnote.',
  },
  {
    title: 'Ship fast, in New York',
    body: 'We work out of New York City and release to iOS, Android and the web every week. Ideas reach real users in days, not quarters.',
  },
] as const

const VALUES = [
  { n: '01', title: 'Users first', body: 'We talk to students and young professionals every week and build from what they tell us.' },
  { n: '02', title: 'Ownership', body: 'Pick it up, see it through, and say so early when something is off.' },
  { n: '03', title: 'Speed with care', body: 'Ship small and often, but never at the cost of trust: housing, visas and jobs matter.' },
  { n: '04', title: 'Clear and kind', body: 'Write it down, say it plainly, and assume good intent across languages and cultures.' },
] as const

const EXPANSION: { region: string; status: string; note?: string }[] = [
  { region: 'New York · NJ · CT · RI', status: 'Live in New York' },
  { region: 'Boston · MA · NH · ME', status: 'Next' },
  { region: 'DC · VA · MD', status: 'In progress', note: 'Now expanding' },
  { region: 'NC · SC · GA · FL', status: 'Planned' },
]

const PROCESS = [
  { title: 'Apply', body: 'Send your resume and a short note about why Misaeng.' },
  { title: 'Intro chat', body: 'A casual conversation about you, the role and how we work.' },
  { title: 'Task or interview', body: 'A small, role-relevant task or a deeper interview with the team.' },
  { title: 'Offer', body: 'We move quickly and keep you updated at every step.' },
] as const

/* ── Pieces ─────────────────────────────────────────────────────────────────────────────────────────────────────── */

function Tag({ children, accent }: { children: React.ReactNode; accent?: boolean }) {
  return (
    <span
      className={
        accent
          ? 'rounded-full bg-brand/10 px-2.5 py-1 text-[11px] font-semibold text-brand'
          : 'rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--muted-foreground)]'
      }
    >
      {children}
    </span>
  )
}

function JobCard({ job, onClick }: { job: JobPosition; onClick: () => void }) {
  return (
    <button
      type='button'
      onClick={onClick}
      className='group relative flex w-full min-w-0 cursor-pointer flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-5 text-left transition duration-200 hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-[0_16px_40px_-20px_rgba(15,23,42,0.3)] sm:p-6'
    >
      <div className='flex flex-wrap gap-1.5'>
        <Tag accent>{EMPLOYMENT_LABELS[job.employmentType]}</Tag>
        {job.team && <Tag>{job.team}</Tag>}
        {job.workMode && <Tag>{job.workMode}</Tag>}
      </div>
      <h3 className='mt-4 text-lg font-bold tracking-tight text-[var(--foreground)] sm:text-xl'>{job.title}</h3>
      <p className='mt-2 line-clamp-3 text-sm leading-relaxed text-[var(--muted-foreground)]'>{job.summary}</p>
      <span className='mt-5 inline-flex items-center gap-1 text-sm font-semibold text-brand'>
        View role
        <span className='transition group-hover:translate-x-0.5' aria-hidden>
          →
        </span>
      </span>
    </button>
  )
}

function DetailList({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null
  return (
    <section>
      <h3 className='text-[10px] font-semibold uppercase tracking-[0.22em] text-brand'>{title}</h3>
      <ul className='mt-3 space-y-2'>
        {items.map((item, i) => (
          <li key={i} className='flex gap-2.5 text-sm leading-relaxed text-[var(--muted-foreground)]'>
            <span className='mt-[0.55em] h-1.5 w-1.5 shrink-0 rounded-full bg-brand/60' aria-hidden />
            <span className='min-w-0'>{item}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function JobDetailModal({ job, onClose }: { job: JobPosition; onClose: () => void }) {
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [onClose])

  // Only what the role has set
  const meta = [job.duration, job.compensation, job.applyBy ? `Apply by ${formatApplyBy(job.applyBy)}` : null].filter(
    (part): part is string => Boolean(part)
  )
  const sections = job.sections

  return (
    <div
      className='fixed inset-0 z-[10001] flex items-end justify-center sm:items-center sm:p-4'
      role='dialog'
      aria-modal='true'
      aria-labelledby='job-modal-title'
    >
      <div className='absolute inset-0 bg-black/50 backdrop-blur-sm' onClick={onClose} aria-hidden />
      <div className='relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-[var(--border)] bg-[var(--background)] shadow-2xl sm:max-h-[85vh] sm:rounded-2xl'>
        <div className='flex shrink-0 items-start justify-between gap-4 border-b border-[var(--border)] p-5 sm:p-8'>
          <div className='min-w-0'>
            <p className='text-[10px] font-semibold uppercase tracking-[0.22em] text-brand'>{positionEyebrow(job)}</p>
            <h2 id='job-modal-title' className='mt-1.5 text-xl font-bold tracking-tight text-[var(--foreground)] sm:text-2xl'>
              {job.title}
            </h2>
            {job.team && <p className='mt-1 text-sm text-[var(--muted-foreground)]'>{job.team}</p>}
            {meta.length > 0 && <p className='mt-1.5 text-xs text-[var(--muted-foreground)]'>{meta.join(' · ')}</p>}
          </div>
          <button
            type='button'
            onClick={onClose}
            className='shrink-0 cursor-pointer rounded-lg p-2 text-[var(--muted-foreground)] transition hover:bg-[var(--surface)] hover:text-[var(--foreground)]'
            aria-label='Close'
          >
            <svg className='h-5 w-5' fill='none' viewBox='0 0 24 24' stroke='currentColor' strokeWidth={2}>
              <path strokeLinecap='round' strokeLinejoin='round' d='M6 18L18 6M6 6l12 12' />
            </svg>
          </button>
        </div>
        <div className='min-h-0 flex-1 overflow-y-auto p-5 sm:p-8'>
          <div className='space-y-8'>
            {sections.roleOverview && (
              <section>
                <h3 className='text-[10px] font-semibold uppercase tracking-[0.22em] text-brand'>About the role</h3>
                <p className='mt-3 text-sm leading-relaxed text-[var(--muted-foreground)]'>{sections.roleOverview}</p>
              </section>
            )}
            <DetailList title='What you will do' items={sections.keyResponsibilities} />
            <DetailList title='What we look for' items={sections.requirements} />
            <DetailList title='Nice to have' items={sections.preferred} />
            <DetailList title='Growth & career path' items={sections.performanceCareerPath} />
          </div>

          <div className='mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap'>
            {/* No public apply button (owner 12-15): /applicants is reached only from a link Misaeng sends. */}
            <a
              href='#apply'
              onClick={onClose}
              className='inline-flex min-h-[44px] items-center justify-center rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-hover'
            >
              How to apply
            </a>
            <Link
              href='/contact'
              onClick={onClose}
              className='inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-5 py-2.5 text-sm font-semibold text-[var(--foreground)] transition hover:bg-[var(--surface-elevated)]'
            >
              Contact us
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ── Screen ─────────────────────────────────────────────────────────────────────────────────────────────────────── */

/** misaeng.com/careers: page text + open positions from the ERP (Admin → Hiring), or the built-in copy. */
export function CareersScreen({ data }: { data: CareersData }) {
  const [selectedJob, setSelectedJob] = useState<JobPosition | null>(null)
  const { page, positions } = data
  const exampleRole = positions[0]?.title || 'Partnership & Operations Intern'

  return (
    <div className='min-h-screen min-w-0 overflow-x-hidden bg-[var(--background)]'>
      {/* Hero */}
      <header className='relative overflow-hidden bg-[var(--background)]'>
        <div
          aria-hidden
          className='pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,rgb(var(--brand-rgb)/0.16),transparent_70%)]'
        />
        <div className='relative mx-auto max-w-4xl px-4 pt-14 pb-12 text-center sm:px-6 sm:pt-20 sm:pb-16 md:pt-24 lg:px-8'>
          <span className={EYEBROW}>{page.heroEyebrow}</span>
          <h1 className='mt-4 text-[2rem] font-bold leading-[1.15] tracking-tight text-[var(--foreground)] sm:text-5xl md:text-6xl md:leading-[1.08]'>
            {page.heroTitle}
            <br />
            <span className='text-brand'>Build what we wished we had.</span>
          </h1>
          <p className='mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[var(--muted-foreground)] sm:text-lg'>
            <RichText value={page.heroSubtitle} />
          </p>
          <div className='mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center'>
            <a
              href='#roles'
              className='animate-shimmer inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-7 py-3 text-sm font-semibold text-white shadow-lg shadow-brand/25 transition hover:shadow-brand/35 active:scale-[0.98]'
            >
              See open roles
              <span aria-hidden>↓</span>
            </a>
            <a
              href='#mission'
              className='inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] px-7 py-3 text-sm font-semibold text-[var(--foreground)] transition hover:bg-[var(--surface)] active:scale-[0.98]'
            >
              Our mission
            </a>
          </div>
          <ul className='mt-8 flex flex-wrap items-center justify-center gap-2'>
            {HERO_FACTS.map((fact) => (
              <li
                key={fact}
                className='inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)]'
              >
                <span className='h-1.5 w-1.5 rounded-full bg-brand' aria-hidden />
                {fact}
              </li>
            ))}
          </ul>
        </div>
      </header>

      {/* Mission */}
      <section
        id='mission'
        className='scroll-mt-20 border-t border-[var(--border)] bg-[var(--surface)] py-14 sm:py-20'
        aria-labelledby='mission-heading'
      >
        <div className='mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-16 lg:px-8'>
          <div className='lg:col-span-5'>
            <span className={EYEBROW}>Our mission</span>
            <h2 id='mission-heading' className={H2}>
              Many of us were international students.
            </h2>
            <p className='mt-4 text-sm leading-relaxed text-[var(--muted-foreground)] sm:text-lg'>
              We remember piecing it all together alone: the job search, the visa questions, the first apartment. So we
              are building <strong className='font-semibold text-[var(--foreground)]'>Misaeng</strong>, the all-in-one
              app for international students and young professionals in the U.S. It is live on iOS and Android, built
              by Misaeng LLC in New York City.
            </p>
          </div>
          <div className='grid gap-3 sm:grid-cols-2 sm:gap-4 lg:col-span-7'>
            {PRODUCT.map((item) => (
              <div
                key={item.title}
                className='rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-5'
              >
                <span
                  className='flex h-10 w-10 items-center justify-center rounded-xl bg-brand/10 text-lg'
                  aria-hidden
                >
                  {item.icon}
                </span>
                <h3 className='mt-3 text-base font-bold text-[var(--foreground)]'>{item.title}</h3>
                <p className='mt-1 text-sm leading-relaxed text-[var(--muted-foreground)]'>{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Why Misaeng */}
      <section className='bg-[var(--background)] py-14 sm:py-20' aria-labelledby='why-heading'>
        <div className='mx-auto max-w-7xl px-4 sm:px-6 lg:px-8'>
          <div className='mx-auto max-w-3xl text-center'>
            <span className={EYEBROW}>Why Misaeng</span>
            <h2 id='why-heading' className={H2}>
              What the work is like
            </h2>
          </div>
          <div className='mt-10 grid gap-4 sm:mt-14 sm:grid-cols-2 lg:grid-cols-4'>
            {WHY.map((item, i) => (
              <div
                key={item.title}
                className='relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-6 transition hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-[0_16px_40px_-20px_rgba(15,23,42,0.3)]'
              >
                <span className='text-4xl font-bold tracking-tight text-brand/20' aria-hidden>
                  {String(i + 1).padStart(2, '0')}
                </span>
                <h3 className='mt-3 text-lg font-bold text-[var(--foreground)]'>{item.title}</h3>
                <p className='mt-2 text-sm leading-relaxed text-[var(--muted-foreground)]'>{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How we work */}
      <section
        className='border-t border-[var(--border)] bg-[var(--surface)] py-14 sm:py-20'
        aria-labelledby='values-heading'
      >
        <div className='mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-16 lg:px-8'>
          <div className='lg:col-span-4'>
            <span className={EYEBROW}>How we work</span>
            <h2 id='values-heading' className={H2}>
              Four things we hold onto.
            </h2>
          </div>
          <ol className='grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:col-span-8'>
            {VALUES.map((value) => (
              <li key={value.n} className='border-t-2 border-brand/30 pt-4'>
                <span className='text-xs font-bold text-brand'>{value.n}</span>
                <h3 className='mt-1 text-lg font-bold text-[var(--foreground)]'>{value.title}</h3>
                <p className='mt-1.5 text-sm leading-relaxed text-[var(--muted-foreground)]'>{value.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Where we're going */}
      <section className='bg-[var(--background)] py-14 sm:py-20' aria-labelledby='expansion-heading'>
        <div className='mx-auto max-w-7xl px-4 sm:px-6 lg:px-8'>
          <div className='mx-auto max-w-3xl text-center'>
            <span className={EYEBROW}>Where we&apos;re going</span>
            <h2 id='expansion-heading' className={H2}>
              New York first, then up and down the East Coast.
            </h2>
          </div>
          <ol className='relative mt-10 grid gap-3 sm:mt-14 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0'>
            <div
              aria-hidden
              className='absolute top-6 right-[12%] left-[12%] hidden h-px bg-gradient-to-r from-brand/60 via-brand/30 to-brand/10 lg:block'
            />
            {EXPANSION.map((stop, i) => (
              <li key={stop.region} className='relative flex items-center gap-4 lg:flex-col lg:px-4 lg:text-center'>
                <span
                  className={
                    i === 0
                      ? 'relative z-10 flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-white shadow-[0_0_0_6px_var(--background)]'
                      : 'relative z-10 flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-brand/50 bg-[var(--background)] text-sm font-bold text-brand shadow-[0_0_0_6px_var(--background)]'
                  }
                >
                  {i + 1}
                </span>
                <div className='min-w-0'>
                  <p className='text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--muted-foreground)] lg:mt-3'>
                    {stop.status}
                  </p>
                  <p className='mt-0.5 text-base font-bold text-[var(--foreground)]'>{stop.region}</p>
                  {stop.note && (
                    <span className='mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-brand/10 px-2.5 py-0.5 text-[11px] font-semibold text-brand'>
                      <span className='h-1.5 w-1.5 animate-pulse rounded-full bg-brand' aria-hidden />
                      {stop.note}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Open roles */}
      <section
        id='roles'
        className='scroll-mt-20 border-t border-[var(--border)] bg-[var(--surface)] py-14 sm:py-20'
        aria-labelledby='openings-heading'
      >
        <div className='mx-auto max-w-7xl px-4 sm:px-6 lg:px-8'>
          <div className='flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between'>
            <div>
              <span className={EYEBROW}>Join the team</span>
              <h2 id='openings-heading' className={H2}>
                {page.openingsTitle}
              </h2>
            </div>
            <p className='text-sm text-[var(--muted-foreground)]'>
              {positions.length > 0
                ? `${positions.length} open ${positions.length === 1 ? 'role' : 'roles'} · tap a card for details`
                : 'No open roles right now.'}
            </p>
          </div>

          {positions.length > 0 ? (
            <div className='mt-8 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3'>
              {positions.map((job) => (
                <JobCard key={job.slug} job={job} onClick={() => setSelectedJob(job)} />
              ))}
            </div>
          ) : (
            <p className='mt-8 rounded-2xl border border-dashed border-[var(--border)] px-4 py-8 text-center text-sm text-[var(--muted-foreground)]'>
              No open roles right now. Check back soon, or write to us below.
            </p>
          )}

          {/* How to apply */}
          <div
            id='apply'
            className='mt-8 scroll-mt-20 rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-5 sm:p-7'
            aria-labelledby='apply-heading'
          >
            <h3 id='apply-heading' className='text-[10px] font-semibold uppercase tracking-[0.28em] text-brand'>
              {page.applyTitle}
            </h3>
            <p className='mt-2 text-sm leading-relaxed text-[var(--foreground)] sm:text-base'>
              <RichText value={page.applyBody} />
            </p>
            <dl className='mt-5 grid gap-4 sm:grid-cols-3 sm:gap-x-6'>
              <div className='min-w-0'>
                <dt className='text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--muted-foreground)]'>
                  Email
                </dt>
                <dd className='mt-1'>
                  <a
                    href={`mailto:${page.contactEmail}`}
                    className='break-all font-mono text-sm font-medium text-[var(--foreground)] underline decoration-[var(--border)] underline-offset-2 transition hover:text-brand hover:decoration-brand/50'
                  >
                    {page.contactEmail}
                  </a>
                </dd>
              </div>
              <div className='min-w-0'>
                <dt className='text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--muted-foreground)]'>
                  Subject
                </dt>
                <dd className='mt-1 font-mono text-sm text-[var(--foreground)]'>[Role] Your Name</dd>
              </div>
              <div className='min-w-0'>
                <dt className='text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--muted-foreground)]'>
                  Example
                </dt>
                <dd className='mt-1 break-words font-mono text-sm text-[var(--foreground)]'>[{exampleRole}] Jane Doe</dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {selectedJob && <JobDetailModal job={selectedJob} onClose={() => setSelectedJob(null)} />}

      {/* Hiring process */}
      <section className='bg-[var(--background)] py-14 sm:py-20' aria-labelledby='process-heading'>
        <div className='mx-auto max-w-7xl px-4 sm:px-6 lg:px-8'>
          <div className='mx-auto max-w-3xl text-center'>
            <span className={EYEBROW}>Hiring process</span>
            <h2 id='process-heading' className={H2}>
              Simple, quick and human.
            </h2>
          </div>
          <ol className='mt-10 grid gap-4 sm:mt-14 sm:grid-cols-2 lg:grid-cols-4'>
            {PROCESS.map((step, i) => (
              <li
                key={step.title}
                className='flex gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-5 lg:flex-col lg:gap-3'
              >
                <span className='flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand/10 text-sm font-bold text-brand'>
                  {i + 1}
                </span>
                <div className='min-w-0'>
                  <h3 className='text-base font-bold text-[var(--foreground)]'>{step.title}</h3>
                  <p className='mt-1 text-sm leading-relaxed text-[var(--muted-foreground)]'>{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Closing CTA */}
      <section className='relative overflow-hidden bg-[var(--foreground)] py-14 sm:py-20' aria-labelledby='cta-heading'>
        <div
          aria-hidden
          className='absolute inset-0 bg-[radial-gradient(ellipse_70%_90%_at_50%_120%,rgb(var(--brand-rgb)/0.35),transparent)]'
        />
        <div className='relative mx-auto max-w-3xl px-4 text-center sm:px-6'>
          <h2 id='cta-heading' className='text-2xl font-bold tracking-tight text-[var(--background)] sm:text-4xl'>
            No role that fits? Say hello anyway.
          </h2>
          <p className='mt-3 text-sm text-[var(--background)]/75 sm:text-lg'>
            If you care about helping international students and young professionals build a life in the U.S., we want
            to hear from you.
          </p>
          <div className='mt-7 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center'>
            <a
              href={`mailto:${page.contactEmail}`}
              className='inline-flex min-h-[48px] items-center justify-center rounded-xl bg-brand px-7 py-3 text-sm font-semibold text-white shadow-lg shadow-brand/30 transition hover:bg-brand-hover active:scale-[0.98]'
            >
              Email {page.contactEmail}
            </a>
            <p className='text-xs text-[var(--background)]/60 sm:ml-2 sm:text-left'>
              Misaeng LLC · 45 Rockefeller Plaza, New York, NY
            </p>
          </div>
        </div>
      </section>
    </div>
  )
}
