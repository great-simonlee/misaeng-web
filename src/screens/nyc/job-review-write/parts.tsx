'use client'

import type { ReactNode } from 'react'
import { getJobReviewTypeStyle } from '@lib/community/jobReview'
import { useT } from '@lib/i18n/client'
import { cn } from '@lib'
import type { JobReviewTypeId } from '@/types/nyc'
import { JobReviewTypeBadge } from '@widgets/nyc/JobReviewTypeBadge'
import { WriteStepCard } from '@widgets/nyc/WriteFormLayout'
import { MISAENG_DESIGN } from '@lib/brand/design'

export function CreateHero({ writeLabel }: { writeLabel: string }) {
  const t = useT('reviews')
  return (
    <div>
      <p className='text-[11px] font-semibold tracking-[0.08em] text-[var(--muted)]'>
        {t('write.createEyebrow')}
      </p>
      <h1 className='mt-1.5 text-[1.35rem] font-semibold tracking-[-0.03em] text-[var(--foreground)] sm:text-[1.55rem]'>
        {writeLabel}
      </h1>
      <p className='mt-2 text-[13px] leading-relaxed text-[var(--muted)]'>
        {t('jobReview.write.createIntro')}
      </p>
    </div>
  )
}

export function UpdateHero({
  title,
  location,
  jobReviewType,
  recordCount,
}: {
  title: string
  location: string
  jobReviewType: JobReviewTypeId | null
  recordCount: number
}) {
  const t = useT('reviews')
  const style = getJobReviewTypeStyle(jobReviewType)
  return (
    <div
      className='overflow-hidden rounded-2xl ring-1 ring-black/[0.06]'
      style={{ backgroundColor: style.soft }}
    >
      <div className='border-b border-black/[0.06] px-4 py-4 sm:px-5'>
        <p
          className='text-[11px] font-semibold tracking-[0.08em]'
          style={{ color: style.accent }}
        >
          {t('jobReview.write.updateEyebrow')}
        </p>
        <h1 className='mt-1.5 text-[1.25rem] font-semibold tracking-[-0.03em] text-[var(--foreground)] sm:text-[1.4rem]'>
          {t('jobReview.write.updateTitle')}
        </h1>
        <p className='mt-1.5 text-[13px] leading-relaxed text-[var(--muted-foreground)]'>
          {t('write.updateIntro')}
        </p>
      </div>
      <div className='flex flex-wrap items-center gap-2 bg-white/75 px-4 py-3 sm:px-5'>
        <JobReviewTypeBadge type={jobReviewType} />
        <span className='min-w-0 truncate text-[13px] font-medium text-[var(--foreground)]'>
          {title || t('write.untitled')}
        </span>
        {location.trim() ? (
          <span className='text-[12px] text-[var(--muted)]'>
            · {location.trim()}
          </span>
        ) : null}
        <span className='ml-auto text-[11px] font-medium text-[var(--muted)]'>
          {t('write.existingCount', { count: recordCount })}
        </span>
      </div>
    </div>
  )
}

export function CreateSection({
  step,
  title,
  description,
  children,
}: {
  step: number
  title: string
  description?: string
  children: ReactNode
}) {
  if (MISAENG_DESIGN) {
    return (
      <div data-autosave-section={`step-${step}`}>
        <WriteStepCard step={step} title={title} description={description}>
          {children}
        </WriteStepCard>
      </div>
    )
  }
  return (
    <section data-autosave-section={`step-${step}`}>
      <div className='mb-3 flex items-start gap-3'>
        <span className='inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-[var(--foreground)] text-[12px] font-bold text-white'>
          {step}
        </span>
        <div className='min-w-0'>
          <h2 className='text-[15px] font-semibold text-[var(--foreground)]'>
            {title}
          </h2>
          {description ? (
            <p className='mt-0.5 text-[12px] leading-relaxed text-[var(--muted)]'>
              {description}
            </p>
          ) : null}
        </div>
      </div>
      <div className='pl-10'>{children}</div>
    </section>
  )
}

export const inputClass =
  'mt-1.5 h-11 w-full rounded-xl bg-white px-3.5 text-[15px] outline-none ring-1 ring-black/[0.08] transition placeholder:text-[var(--muted)] focus:ring-black/20'

export function Field({
  label,
  required,
  className,
  children,
}: {
  label: string
  required?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <label className={cn(className)}>
      <span className='block text-[13px] font-medium text-[var(--foreground)]'>
        {label}
        {required ? <span className='text-[var(--brand)]'> *</span> : null}
      </span>
      {children}
    </label>
  )
}
