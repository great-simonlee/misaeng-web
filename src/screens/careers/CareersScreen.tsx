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

function JobRow({ job, onClick }: { job: JobPosition; onClick: () => void }) {
  return (
    <li>
      <button
        type='button'
        onClick={onClick}
        className='group flex w-full cursor-pointer items-center gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-4 text-left shadow-sm transition-colors hover:bg-[var(--surface)] active:scale-[0.99] sm:gap-6 sm:rounded-none sm:border-0 sm:px-7 sm:py-6 sm:shadow-none'
      >
        <div className='min-w-0 flex-1'>
          <div className='flex flex-wrap items-center gap-2'>
            <span className='rounded-full bg-brand/10 px-2.5 py-0.5 text-[11px] font-semibold text-brand'>
              {EMPLOYMENT_LABELS[job.employmentType]}
            </span>
            <span className='rounded-full bg-[var(--surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--muted-foreground)] ring-1 ring-[var(--border)]'>
              {positionPill(job)}
            </span>
          </div>
          <h3 className='mt-2 text-[17px] font-bold leading-snug tracking-tight text-[var(--foreground)] transition-colors group-hover:text-brand sm:mt-2.5 sm:text-xl'>
            {job.title}
          </h3>
          <p className='mt-1 line-clamp-2 max-w-3xl text-[13px] leading-relaxed text-[var(--muted-foreground)] sm:mt-1.5 sm:text-sm'>
            {job.summary}
          </p>
        </div>
        <span
          className='hidden size-10 shrink-0 items-center justify-center rounded-full border border-[var(--border)] sm:flex text-[var(--muted-foreground)] transition-all group-hover:border-brand group-hover:bg-brand group-hover:text-white'
          aria-hidden
        >
          <svg viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2' className='size-4 transition-transform group-hover:translate-x-0.5'>
            <path strokeLinecap='round' strokeLinejoin='round' d='M5 12h14m-6-6 6 6-6 6' />
          </svg>
        </span>
      </button>
    </li>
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
            {/* No public apply button (owner 12-15): /applicants is reached only from a link Misaeng sends. */}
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
        <div className='mx-auto max-w-7xl px-6 py-8 sm:px-6 sm:py-8 lg:px-8 lg:py-10'>
          <div className='text-left'>
            <p className='text-[10px] font-semibold uppercase tracking-[0.28em] text-[var(--muted)]'>
              {page.heroEyebrow}
            </p>
            <h1 className='mt-3 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-4xl lg:text-[2.75rem] lg:leading-[1.15]'>
              {page.heroTitle}
            </h1>
            <p className='mt-3 max-w-xl text-[15px] leading-[1.6] text-[var(--muted-foreground)] sm:mt-4 sm:text-base sm:leading-[1.7]'>
              <RichText value={page.heroSubtitle} brClassName='hidden sm:block' />
            </p>
          </div>

        </div>
      </header>

      {/* Open positions */}
      <section className='mx-auto max-w-7xl px-6 pb-14 sm:px-6 sm:pb-20 lg:px-8' aria-labelledby='openings-heading'>
        <div className='flex items-end justify-between gap-4 border-b border-[var(--border)] pb-3 sm:pb-4'>
          <h2 id='openings-heading' className='flex items-center gap-2.5 text-lg font-bold tracking-tight text-[var(--foreground)] sm:text-2xl'>
            {page.openingsTitle}
            <span className='rounded-full bg-[var(--foreground)] px-2.5 py-0.5 text-xs font-semibold text-[var(--background)]'>
              {positions.length}
            </span>
          </h2>
          <a href='#apply' className='hidden items-center gap-1 text-sm font-semibold text-brand hover:underline sm:inline-flex'>
            How to apply
            <span aria-hidden>↓</span>
          </a>
        </div>

        {positions.length > 0 ? (
          <ul className='mt-4 space-y-3 sm:mt-6 sm:space-y-0 sm:divide-y sm:divide-[var(--border)] sm:overflow-hidden sm:rounded-2xl sm:border sm:border-[var(--border)] sm:bg-[var(--surface-elevated)] sm:shadow-[0_20px_50px_-30px_rgba(15,23,42,0.25)]'>
            {positions.map((job) => (
              <JobRow key={job.slug} job={job} onClick={() => setSelectedJob(job)} />
            ))}
          </ul>
        ) : (
          <p className='mt-6 rounded-2xl border border-dashed border-[var(--border)] px-4 py-10 text-center text-sm text-[var(--muted-foreground)]'>
            No open roles right now. Check back soon.
          </p>
        )}
      </section>

      {selectedJob && <JobDetailModal job={selectedJob} onClose={() => setSelectedJob(null)} />}

      {/* How to apply */}
      <section id='apply' className='scroll-mt-20 border-t border-[var(--border)] bg-[var(--surface)]' aria-labelledby='apply-heading'>
        <div className='mx-auto grid max-w-7xl gap-6 px-6 py-10 sm:gap-10 sm:px-6 sm:py-20 lg:grid-cols-[1fr_1.15fr] lg:items-center lg:gap-16 lg:px-8'>
          <div>
            <p className='text-[10px] font-semibold uppercase tracking-[0.28em] text-brand'>{page.applyTitle}</p>
            <h2 id='apply-heading' className='mt-2 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl'>
              Apply by email
            </h2>
            <p className='mt-3 hidden max-w-md text-sm leading-relaxed text-[var(--muted-foreground)] sm:block sm:text-base'>
              <RichText value={page.applyBody} />
            </p>
            <ol className='mt-4 space-y-2.5 text-sm text-[var(--foreground)] sm:mt-6 sm:space-y-3'>
              {[
                <>
                  Email your resume and cover letter to{' '}
                  <a href={`mailto:${page.contactEmail}`} className='font-semibold text-brand underline-offset-2 hover:underline'>
                    {page.contactEmail}
                  </a>
                </>,
                <>Use the subject line shown</>,
                <>We reply to qualified candidates</>,
              ].map((step, n) => (
                <li key={n} className='flex items-start gap-3 sm:items-center'>
                  <span className='flex size-6 shrink-0 items-center justify-center rounded-full bg-brand text-[11px] font-bold text-white'>{n + 1}</span>
                  <span className='pt-0.5 sm:pt-0'>{step}</span>
                </li>
              ))}
            </ol>
          </div>

          {/* Email preview */}
          <div className='overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] shadow-[0_30px_70px_-35px_rgba(15,23,42,0.35)]'>
            <div className='flex items-center gap-1.5 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3' aria-hidden>
              <span className='size-2.5 rounded-full bg-[#ff5f57]' />
              <span className='size-2.5 rounded-full bg-[#febc2e]' />
              <span className='size-2.5 rounded-full bg-[#28c840]' />
              <span className='ml-3 text-xs font-medium text-[var(--muted-foreground)]'>New message</span>
            </div>
            <dl className='divide-y divide-[var(--border)] text-sm'>
              <div className='flex items-center gap-3 px-5 py-4 sm:gap-4 sm:px-6'>
                <dt className='w-14 shrink-0 text-[var(--muted-foreground)] sm:w-16'>To</dt>
                <dd className='font-medium text-[var(--foreground)]'>{page.contactEmail}</dd>
              </div>
              <div className='flex items-center gap-3 px-5 py-4 sm:gap-4 sm:px-6'>
                <dt className='w-14 shrink-0 text-[var(--muted-foreground)] sm:w-16'>Subject</dt>
                <dd className='min-w-0 font-medium text-[var(--foreground)]'>
                  [Role] Your Name
                </dd>
              </div>
              <div className='flex items-center gap-3 px-5 py-4 sm:gap-4 sm:px-6'>
                <dt className='w-14 shrink-0 text-[var(--muted-foreground)] sm:w-16'>Attach</dt>
                <dd className='flex flex-wrap gap-2'>
                  {['resume.pdf', 'cover-letter.pdf'].map((f) => (
                    <span key={f} className='inline-flex items-center gap-1.5 rounded-lg bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--foreground)] ring-1 ring-[var(--border)]'>
                      <svg viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2' className='size-3.5 text-brand' aria-hidden>
                        <path strokeLinecap='round' strokeLinejoin='round' d='M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5' />
                      </svg>
                      {f}
                    </span>
                  ))}
                </dd>
              </div>
            </dl>
            {/* Sample message body */}
            <div className='border-t border-[var(--border)] px-5 py-5 text-sm leading-relaxed text-[var(--muted-foreground)] sm:px-6 sm:py-6'>
              <p className='text-[var(--foreground)]'>Hi Misaeng team,</p>
              <p className='mt-2'>
                I&apos;m applying for the <span className='font-medium text-[var(--foreground)]'>[Role]</span> position. My resume and
                cover letter are attached.
              </p>
              <p className='mt-2'>
                Thank you,
                <br />
                Your Name
              </p>
            </div>
            <div className='flex flex-col gap-3 border-t border-[var(--border)] px-5 py-4 sm:flex-row sm:px-6 sm:items-center sm:justify-between'>
              <p className='text-[11px] text-[var(--muted-foreground)] sm:text-xs'>Example: [{exampleRole}] Jane Doe</p>
              <a
                href={`mailto:${page.contactEmail}`}
                className='inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-semibold text-white shadow-lg shadow-brand/25 transition hover:bg-brand-hover active:scale-[0.98]'
              >
                Open email
                <span aria-hidden>→</span>
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
