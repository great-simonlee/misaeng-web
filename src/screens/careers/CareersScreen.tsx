'use client'

import Link from 'next/link'
import { Fragment, useState, useEffect } from 'react'

import {
  EMPLOYMENT_LABELS,
  formatApplyBy,
  positionEyebrow,
  positionPill,
  richSegments,
  type CareersData,
  type JobPosition,
} from '@lib/careers/careers'

function RichText({ value, brClassName }: { value: string; brClassName?: string }) {
  return (
    <>
      {richSegments(value).map((segment, i) =>
        'br' in segment ? (
          // A line break in the edited text; the hero keeps its old "space + desktop-only break"
          <Fragment key={i}>
            {brClassName ? ' ' : null}
            <br className={brClassName} />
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

function JobCard({ job, onClick }: { job: JobPosition; onClick: () => void }) {
  return (
    <button
      type='button'
      onClick={onClick}
      className='group relative flex w-full cursor-pointer flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-4 text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-md hover:shadow-brand/[0.06] sm:p-5'
    >
      <div className='flex flex-wrap items-start justify-between gap-2'>
        <p className='text-[10px] font-semibold uppercase tracking-[0.2em] text-brand'>
          {EMPLOYMENT_LABELS[job.employmentType]}
        </p>
        <span className='rounded-full bg-brand/10 px-2.5 py-1 text-[10px] font-medium text-brand'>
          {positionPill(job)}
        </span>
      </div>
      <h3 className='mt-3 line-clamp-2 text-base font-bold tracking-tight text-[var(--foreground)] sm:text-lg'>
        {job.title}
      </h3>
      <p className='mt-2 line-clamp-3 text-xs leading-[1.5] text-[var(--muted-foreground)]'>
        {job.summary}
      </p>
      <span className='mt-3 inline-flex items-center gap-1 text-xs font-semibold text-brand'>
        View details
        <span className='transition group-hover:translate-x-0.5' aria-hidden>
          →
        </span>
      </span>
    </button>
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

  // Only what the role has set (the two current internships set none of these)
  const meta = [
    job.duration,
    job.compensation,
    job.applyBy ? `Apply by ${formatApplyBy(job.applyBy)}` : null,
  ].filter((part): part is string => Boolean(part))
  const sections = job.sections

  return (
    <div
      className='fixed inset-0 z-[10001] flex items-center justify-center p-4'
      role='dialog'
      aria-modal='true'
      aria-labelledby='job-modal-title'
    >
      <div
        className='absolute inset-0 bg-[var(--foreground)]/50 backdrop-blur-sm'
        onClick={onClose}
        aria-hidden
      />
      <div className='relative z-10 flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--background)] shadow-xl'>
        <div className='flex shrink-0 items-start justify-between gap-4 border-b border-[var(--border)] bg-[var(--background)] p-6 sm:p-8'>
          <div>
            <p className='text-[10px] font-semibold uppercase tracking-[0.22em] text-brand'>
              {positionEyebrow(job)}
            </p>
            <h2
              id='job-modal-title'
              className='mt-1 text-xl font-bold tracking-tight text-[var(--foreground)] sm:text-2xl'
            >
              {job.title}
            </h2>
            {meta.length > 0 && (
              <p className='mt-1.5 text-xs text-[var(--muted-foreground)]'>{meta.join(' · ')}</p>
            )}
          </div>
          <button
            type='button'
            onClick={onClose}
            className='shrink-0 cursor-pointer rounded-lg p-2 text-[var(--muted-foreground)] transition hover:bg-[var(--surface)] hover:text-[var(--foreground)]'
            aria-label='Close'
          >
            <svg
              className='h-5 w-5'
              fill='none'
              viewBox='0 0 24 24'
              stroke='currentColor'
              strokeWidth={2}
            >
              <path strokeLinecap='round' strokeLinejoin='round' d='M6 18L18 6M6 6l12 12' />
            </svg>
          </button>
        </div>
        <div className='min-h-0 flex-1 overflow-y-auto p-6 sm:p-8'>
          <div className='space-y-8'>
            <section>
              <h3 className='text-xs font-bold uppercase tracking-[0.18em] text-[var(--muted)]'>
                Job Description
              </h3>
              <p className='mt-3 text-sm leading-relaxed text-[var(--muted-foreground)]'>
                {sections.roleOverview}
              </p>
              <p className='mt-8 text-xs font-bold uppercase tracking-[0.18em] text-[var(--muted)]'>
                Key Responsibilities
              </p>
              <ul className='mt-1.5 list-inside list-disc space-y-1 text-sm leading-relaxed text-[var(--muted-foreground)]'>
                {sections.keyResponsibilities.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </section>

            <section>
              <h3 className='text-xs font-bold uppercase tracking-[0.18em] text-[var(--muted)]'>
                Requirements
              </h3>
              <ul className='mt-3 list-inside list-disc space-y-1 text-sm leading-relaxed text-[var(--muted-foreground)]'>
                {sections.requirements.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </section>

            {sections.preferred.length > 0 && (
              <section>
                <h3 className='text-xs font-bold uppercase tracking-[0.18em] text-[var(--muted)]'>
                  Preferred
                </h3>
                <ul className='mt-3 list-inside list-disc space-y-1 text-sm leading-relaxed text-[var(--muted-foreground)]'>
                  {sections.preferred.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </section>
            )}

            <section>
              <h3 className='text-xs font-bold uppercase tracking-[0.18em] text-[var(--muted)]'>
                Performance & Career Path
              </h3>
              <ul className='mt-3 list-inside list-disc space-y-1 text-sm leading-relaxed text-[var(--muted-foreground)]'>
                {sections.performanceCareerPath.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </section>
          </div>

          <div className='mt-8 flex flex-wrap gap-3'>
            <Link
              href={`/applicants/${job.slug}`}
              onClick={onClose}
              className='inline-flex min-h-[44px] items-center justify-center rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-hover'
            >
              Apply & book an interview
            </Link>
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

/** misaeng.com/careers: page text + open positions from the ERP (Admin → Hiring), or the built-in copy. */
export function CareersScreen({ data }: { data: CareersData }) {
  const [selectedJob, setSelectedJob] = useState<JobPosition | null>(null)
  const { page, positions } = data
  const exampleRole = positions[0]?.title || 'Partnership & Operations Intern'

  return (
    <div className='min-h-screen min-w-0 overflow-x-hidden bg-[var(--background)]'>
      {/* Hero */}
      <header className='bg-[var(--background)]'>
        <div className='mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-8 lg:px-8 lg:py-10'>
          <div className='text-center sm:text-left'>
            <p className='text-[10px] font-semibold uppercase tracking-[0.28em] text-[var(--muted)]'>
              {page.heroEyebrow}
            </p>
            <h1 className='mt-3 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-4xl lg:text-[2.75rem] lg:leading-[1.15]'>
              {page.heroTitle}
            </h1>
            <p className='mt-3 max-w-xl text-sm leading-[1.65] text-[var(--muted-foreground)] sm:mt-4 sm:text-base sm:leading-[1.7]'>
              <RichText value={page.heroSubtitle} brClassName='hidden sm:block' />
            </p>
          </div>

          {/* Open positions – glass card */}
          <div
            className='mt-6 rounded-2xl border border-[var(--border)]/80 bg-[var(--surface)]/80 p-5 shadow-lg shadow-[var(--foreground)]/[0.03] backdrop-blur-xl sm:mt-8 sm:p-8'
            style={{ backgroundColor: 'color-mix(in srgb, var(--surface) 92%, transparent)' }}
          >
            <p className='text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--muted)]'>
              {page.openingsTitle}
            </p>
            {/* Roles come only from the position cards below (edited in ERP → Admin → Hiring → Positions); the old
                openings blurb named roles by hand and went stale, so it is no longer shown. */}
            <p className='mt-3 text-sm leading-relaxed text-[var(--foreground)] sm:text-base'>
              {positions.length > 0
                ? `${positions.length} open ${positions.length === 1 ? 'role' : 'roles'} — tap a card below for the full job description.`
                : 'No open roles right now. Check back soon.'}
            </p>
            <div className='mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center'>
              <a
                href='#apply'
                className='animate-shimmer inline-flex min-h-[48px] w-full min-w-0 items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-brand/25 transition duration-300 hover:shadow-brand/35 active:scale-[0.98] sm:w-auto sm:min-w-[140px]'
              >
                How to apply
                <span className='text-white/90' aria-hidden>
                  ↓
                </span>
              </a>
              <Link
                href='/contact'
                className='inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] px-6 py-3 text-sm font-semibold text-[var(--foreground)] transition duration-200 hover:border-[var(--border-muted)] hover:bg-[var(--surface)] active:scale-[0.98] sm:w-auto'
              >
                Contact us
                <span aria-hidden>→</span>
              </Link>
            </div>
          </div>
        </div>
      </header>

      {/* Job cards – 4-column grid */}
      <section
        className='mx-auto max-w-7xl px-4 pt-6 pb-14 sm:px-6 sm:pt-8 sm:pb-20 lg:px-8'
        aria-labelledby='openings-heading'
      >
        <h2 id='openings-heading' className='sr-only'>
          {page.openingsTitle}
        </h2>
        {positions.length > 0 ? (
          <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3'>
            {positions.map((job) => (
              <JobCard key={job.slug} job={job} onClick={() => setSelectedJob(job)} />
            ))}
          </div>
        ) : (
          <p className='rounded-xl border border-dashed border-[var(--border)] px-4 py-6 text-center text-sm text-[var(--muted-foreground)]'>
            No open roles right now. Check back soon.
          </p>
        )}
      </section>

      {selectedJob && <JobDetailModal job={selectedJob} onClose={() => setSelectedJob(null)} />}

      <div className='h-4 sm:h-6' />

      {/* How to apply */}
      <section
        id='apply'
        className='z-20 rounded-t-3xl border-t border-[var(--border)] bg-[var(--surface)]/90 shadow-[0_-8px_32px_rgba(15,23,42,0.18)] backdrop-blur-xl'
        aria-labelledby='apply-heading'
        style={{ backgroundColor: 'color-mix(in srgb, var(--surface) 94%, transparent)' }}
      >
        <div className='mx-auto max-w-7xl px-5 py-5 sm:px-6 sm:py-6 lg:px-8'>
          <h2
            id='apply-heading'
            className='text-[10px] font-semibold uppercase tracking-[0.28em] text-[var(--muted)]'
          >
            {page.applyTitle}
          </h2>
          <p className='mt-2 text-sm leading-relaxed text-[var(--foreground)] sm:text-base'>
            <RichText value={page.applyBody} />
          </p>
          <div className='mt-4 grid gap-4 sm:grid-cols-3 sm:gap-x-6'>
            <div className='flex flex-col gap-0.5 sm:gap-1'>
              <span className='text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--muted)]'>
                Email
              </span>
              <a
                href={`mailto:${page.contactEmail}`}
                className='font-mono text-sm font-medium text-[var(--foreground)] underline decoration-[var(--border)] underline-offset-2 transition hover:decoration-brand/50 hover:text-brand'
              >
                {page.contactEmail}
              </a>
            </div>
            <div className='flex flex-col gap-0.5 sm:gap-1'>
              <span className='text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--muted)]'>
                Subject
              </span>
              <span className='font-mono text-sm text-[var(--foreground)]'>
                [Intern – Role] Your Name
              </span>
            </div>
            <div className='flex flex-col gap-0.5 sm:gap-1'>
              <span className='text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--muted)]'>
                Example
              </span>
              <span className='font-mono text-sm text-[var(--foreground)]'>
                [{exampleRole}] Jane Doe
              </span>
            </div>
          </div>
          {positions.length > 0 && (
            <Link
              href='/applicants'
              className='mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-hover sm:w-auto'
            >
              Apply & book an interview
              <span aria-hidden>→</span>
            </Link>
          )}
        </div>
      </section>
    </div>
  )
}
