'use client'

import type { ReactNode } from 'react'
import { getRoommateLookingForLabel, getRoommateLookingForStyle, type RoommateLookingFor } from '@lib/community/roommate'
import { useT } from '@lib/i18n/client'
import { cn } from '@lib'
import { MISAENG_DESIGN } from '@lib/brand/design'
import { WriteStepCard } from '@widgets/nyc/WriteFormLayout'

export function CreateHero() {
  const t = useT('housing')
  return (
    <div>
      <h1 className='text-[1.35rem] font-semibold tracking-[-0.03em] text-[var(--foreground)] sm:text-[1.55rem]'>
        {t('roommate.write.createHero.title')}
      </h1>
      <p className='mt-2 text-[13px] leading-relaxed text-[var(--muted)]'>
        {t('roommate.write.createHero.description')}
      </p>
      <p className='mt-1 text-[13px] leading-relaxed text-[var(--muted)]'>
        {t('roommate.write.createHero.photoTip')}
      </p>
    </div>
  )
}

export function UpdateHero({
  title,
  lookingFor,
}: {
  title: string
  lookingFor: RoommateLookingFor | null
}) {
  const t = useT('housing')
  const style = getRoommateLookingForStyle(lookingFor)
  const typeLabel = getRoommateLookingForLabel(lookingFor, t)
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
          {t('roommate.write.updateHero.eyebrow')}
        </p>
        <h1 className='mt-1.5 text-[1.25rem] font-semibold tracking-[-0.03em] text-[var(--foreground)] sm:text-[1.4rem]'>
          {t('roommate.write.updateHero.title')}
        </h1>
        <p className='mt-1.5 text-[13px] leading-relaxed text-[var(--muted-foreground)]'>
          {t('roommate.write.updateHero.description')}
        </p>
      </div>
      <div className='flex flex-wrap items-center gap-2 bg-white/75 px-4 py-3 sm:px-5'>
        {typeLabel ? (
          <span
            className='inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1'
            style={{ color: style.accent, backgroundColor: style.soft }}
          >
            {typeLabel}
          </span>
        ) : null}
        <span className='min-w-0 truncate text-[13px] font-medium text-[var(--foreground)]'>
          {title || t('roommate.write.untitled')}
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
      <WriteStepCard step={step} title={title} description={description}>
        {children}
      </WriteStepCard>
    )
  }
  return (
    <section>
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
  'mt-1.5 h-11 w-full scroll-mt-24 rounded-xl bg-white px-3.5 text-[15px] outline-none ring-1 ring-black/[0.08] transition placeholder:text-[var(--muted)] focus:ring-black/20'

export const inputErrorClass = '!ring-red-400 focus:!ring-red-500'

/** "예: 1400" → "1,400" ($ 기호와 /월은 칸 양옆에 따로 보인다) */
export function budgetPlaceholder(text: string) {
  const digits = text.match(/\d[\d,]*/)?.[0]?.replace(/,/g, '')
  return digits ? Number(digits).toLocaleString('en-US') : text
}

export function Field({
  label,
  required,
  hint,
  error,
  className,
  children,
}: {
  label: string
  required?: boolean
  hint?: string
  error?: string
  className?: string
  children: ReactNode
}) {
  return (
    <label className={cn('block text-[13px] font-medium text-[var(--foreground)]', className)}>
      <span className='flex items-baseline justify-between gap-2'>
        <span>
          {label}
          {required ? <span className='text-[var(--brand)]'> *</span> : null}
        </span>
        {hint ? (
          <span className='text-[11px] font-medium tabular-nums text-[var(--muted)]'>
            {hint}
          </span>
        ) : null}
      </span>
      {children}
      <FieldError message={error} />
    </label>
  )
}

export function FieldError({ message }: { message?: string }) {
  if (!message) return null
  return (
    <span role='alert' className='mt-1.5 block text-[12px] font-medium text-red-600'>
      {message}
    </span>
  )
}
