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

const VALUES = [
  { n: '01', title: 'Users first', body: 'We talk to students and young professionals every week and build from what they tell us.' },
  { n: '02', title: 'Ownership', body: 'Pick it up, see it through, and say so early when something is off.' },
  { n: '03', title: 'Speed with care', body: 'Ship small and often, but never at the cost of trust: housing, visas and jobs matter.' },
  { n: '04', title: 'Clear and kind', body: 'Write it down, say it plainly, and assume good intent across languages and cultures.' },
] as const

/* ── Pieces ─────────────────────────────────────────────────────────────────────────────────────────────────────── */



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
      {/* Hero: left-aligned, quiet */}
      <header className='border-b border-[var(--border)] bg-[var(--background)]'>
        <div className='mx-auto max-w-6xl px-4 pt-16 pb-14 sm:px-6 sm:pt-24 sm:pb-20 lg:px-8'>
          <p className='text-sm font-medium text-[var(--muted-foreground)]'>{page.heroEyebrow}</p>
          <h1 className='mt-3 max-w-3xl text-4xl font-semibold tracking-tight text-[var(--foreground)] sm:text-5xl md:text-6xl md:leading-[1.05]'>
            {page.heroTitle}
          </h1>
          <p className='mt-6 max-w-2xl text-base leading-relaxed text-[var(--muted-foreground)] sm:text-lg'>
            <RichText value={page.heroSubtitle} />
          </p>
          <div className='mt-10 flex flex-col gap-6 sm:flex-row sm:items-center sm:gap-10'>
            <a
              href='#roles'
              className='inline-flex min-h-[44px] w-fit items-center gap-2 rounded-lg bg-[var(--foreground)] px-5 py-2.5 text-sm font-semibold text-[var(--background)] transition hover:opacity-90'
            >
              View open positions
              <span aria-hidden>→</span>
            </a>
            <dl className='flex flex-wrap gap-x-10 gap-y-3 text-sm'>
              <div>
                <dt className='text-[var(--muted-foreground)]'>Headquarters</dt>
                <dd className='mt-0.5 font-medium text-[var(--foreground)]'>New York, NY</dd>
              </div>
              <div>
                <dt className='text-[var(--muted-foreground)]'>Company</dt>
                <dd className='mt-0.5 font-medium text-[var(--foreground)]'>Misaeng LLC</dd>
              </div>
              <div>
                <dt className='text-[var(--muted-foreground)]'>Open positions</dt>
                <dd className='mt-0.5 font-medium text-[var(--foreground)]'>{positions.length}</dd>
              </div>
            </dl>
          </div>
        </div>
      </header>

      {/* Values */}
      <section className='border-b border-[var(--border)] bg-[var(--background)] py-16 sm:py-24' aria-labelledby='values-heading'>
        <div className='mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-3 lg:gap-16 lg:px-8'>
          <div>
            <h2 id='values-heading' className='text-2xl font-semibold tracking-tight text-[var(--foreground)] sm:text-3xl'>
              Our values
            </h2>
            <p className='mt-3 text-sm leading-relaxed text-[var(--muted-foreground)] sm:text-base'>
              The principles that guide how we build Misaeng and how we work together.
            </p>
          </div>
          <dl className='grid gap-px overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--border)] sm:grid-cols-2 lg:col-span-2'>
            {VALUES.map((value) => (
              <div key={value.n} className='bg-[var(--background)] p-6 sm:p-7'>
                <dt className='flex items-baseline gap-3'>
                  <span className='font-mono text-xs text-brand'>{value.n}</span>
                  <span className='text-base font-semibold text-[var(--foreground)]'>{value.title}</span>
                </dt>
                <dd className='mt-2 text-sm leading-relaxed text-[var(--muted-foreground)]'>{value.body}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Open positions: list rows */}
      <section id='roles' className='scroll-mt-20 bg-[var(--background)] py-16 sm:py-24' aria-labelledby='openings-heading'>
        <div className='mx-auto max-w-6xl px-4 sm:px-6 lg:px-8'>
          <div className='flex items-end justify-between gap-4'>
            <h2 id='openings-heading' className='text-2xl font-semibold tracking-tight text-[var(--foreground)] sm:text-3xl'>
              {page.openingsTitle}
            </h2>
            <p className='text-sm text-[var(--muted-foreground)]'>
              {positions.length} {positions.length === 1 ? 'position' : 'positions'}
            </p>
          </div>

          {positions.length > 0 ? (
            <ul className='mt-8 divide-y divide-[var(--border)] border-y border-[var(--border)]'>
              {positions.map((job) => (
                <li key={job.slug}>
                  <button
                    type='button'
                    onClick={() => setSelectedJob(job)}
                    className='group grid w-full gap-2 py-6 text-left transition sm:grid-cols-12 sm:items-center sm:gap-6'
                  >
                    <div className='sm:col-span-6'>
                      <p className='text-base font-semibold text-[var(--foreground)] group-hover:text-brand sm:text-lg'>{job.title}</p>
                      {job.summary && (
                        <p className='mt-1 line-clamp-2 text-sm leading-relaxed text-[var(--muted-foreground)]'>{job.summary}</p>
                      )}
                    </div>
                    <p className='text-sm text-[var(--muted-foreground)] sm:col-span-2'>{job.team}</p>
                    <p className='text-sm text-[var(--muted-foreground)] sm:col-span-3'>
                      {EMPLOYMENT_LABELS[job.employmentType]}
                      {job.workMode ? ` · ${job.workMode}` : ''}
                    </p>
                    <span className='hidden justify-self-end text-[var(--muted-foreground)] transition group-hover:translate-x-0.5 group-hover:text-brand sm:col-span-1 sm:block' aria-hidden>
                      →
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className='mt-8 border-y border-[var(--border)] py-10 text-center text-sm text-[var(--muted-foreground)]'>
              There are no open positions right now. Please check back soon.
            </p>
          )}

          {/* How to apply */}
          <div id='apply' className='mt-14 scroll-mt-20 grid gap-6 lg:grid-cols-3 lg:gap-16' aria-labelledby='apply-heading'>
            <div>
              <h3 id='apply-heading' className='text-lg font-semibold text-[var(--foreground)]'>
                {page.applyTitle}
              </h3>
            </div>
            <div className='lg:col-span-2'>
              <p className='text-sm leading-relaxed text-[var(--muted-foreground)] sm:text-base'>
                <RichText value={page.applyBody} />
              </p>
              <dl className='mt-6 grid gap-4 rounded-xl border border-[var(--border)] p-5 sm:grid-cols-3 sm:gap-x-6'>
                <div className='min-w-0'>
                  <dt className='text-xs text-[var(--muted-foreground)]'>Email</dt>
                  <dd className='mt-1'>
                    <a
                      href={`mailto:${page.contactEmail}`}
                      className='break-all text-sm font-medium text-[var(--foreground)] underline decoration-[var(--border)] underline-offset-4 hover:text-brand'
                    >
                      {page.contactEmail}
                    </a>
                  </dd>
                </div>
                <div className='min-w-0'>
                  <dt className='text-xs text-[var(--muted-foreground)]'>Subject</dt>
                  <dd className='mt-1 text-sm font-medium text-[var(--foreground)]'>[Role] Your Name</dd>
                </div>
                <div className='min-w-0'>
                  <dt className='text-xs text-[var(--muted-foreground)]'>Example</dt>
                  <dd className='mt-1 break-words text-sm font-medium text-[var(--foreground)]'>[{exampleRole}] Jane Doe</dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </section>

      {selectedJob && <JobDetailModal job={selectedJob} onClose={() => setSelectedJob(null)} />}
    </div>
  )
}
