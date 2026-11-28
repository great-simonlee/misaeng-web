'use client'

import { parseFoodInt, sanitizeFoodIntInput } from '@lib/community/food'

export const inputClass =
  'mt-1.5 h-11 w-full rounded-xl bg-white px-3.5 text-[15px] outline-none ring-1 ring-black/[0.08] transition placeholder:text-[var(--muted)] focus:ring-black/20'

export function Field({
  label,
  required,
  hint,
  children,
}: {
  label: string
  required?: boolean
  hint?: string
  children: React.ReactNode
}) {
  return (
    <label className='block text-[13px] font-medium text-[var(--foreground)]'>
      <span className='flex items-baseline justify-between gap-2'>
        <span>
          {label}
          {required ? (
            <span className='text-[var(--brand)]'> *</span>
          ) : null}
        </span>
        {hint ? (
          <span className='text-[11px] font-medium tabular-nums text-[var(--muted)]'>
            {hint}
          </span>
        ) : null}
      </span>
      {children}
    </label>
  )
}

export function VisitIntField({
  label,
  hint,
  unit,
  unitPrefix,
  value,
  min,
  max,
  onChange,
  placeholder = '0',
}: {
  label: string
  hint: string
  unit: string
  unitPrefix?: boolean
  value: string
  min: number
  max: number
  onChange: (value: string) => void
  placeholder?: string
}) {
  return (
    <label className='flex cursor-text items-center justify-between gap-3 px-4 py-3.5'>
      <span className='min-w-0'>
        <span className='block text-[14px] font-semibold tracking-tight text-[var(--foreground)]'>
          {label}
        </span>
        <span className='mt-0.5 block text-[11px] text-[var(--muted)]'>
          {hint}
        </span>
      </span>

      <span className='flex h-11 min-w-[5.5rem] shrink-0 items-center justify-center rounded-xl bg-[#f8f8f9] px-3 ring-1 ring-black/[0.05] transition focus-within:ring-[var(--brand)]/40'>
        {unitPrefix ? (
          <span className='mr-1 text-[14px] font-semibold text-[var(--muted)]'>
            {unit}
          </span>
        ) : null}
        <input
          required
          type='text'
          inputMode='numeric'
          pattern='[0-9]*'
          autoComplete='off'
          enterKeyHint='done'
          placeholder={placeholder}
          value={value}
          onChange={(e) =>
            onChange(sanitizeFoodIntInput(e.target.value, min, max))
          }
          onBlur={() => {
            if (value === '') return
            const parsed = parseFoodInt(value, min, max)
            if (parsed != null) onChange(String(parsed))
            else onChange(String(min))
          }}
          className='w-14 bg-transparent text-center text-[18px] font-semibold tabular-nums tracking-tight text-[var(--foreground)] outline-none'
          aria-label={label}
        />
        {!unitPrefix ? (
          <span className='ml-1 text-[12px] font-medium text-[var(--muted)]'>
            {unit}
          </span>
        ) : null}
      </span>
    </label>
  )
}

export function PlusIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.4'
      className={className}
      aria-hidden
    >
      <path strokeLinecap='round' d='M12 6v12M6 12h12' />
    </svg>
  )
}

/** 드래그 손잡이 (점 6개) */
export function GripIcon({ className }: { className?: string }) {
  return (
    <svg viewBox='0 0 24 24' fill='currentColor' className={className} aria-hidden>
      <circle cx='9' cy='6' r='1.6' />
      <circle cx='15' cy='6' r='1.6' />
      <circle cx='9' cy='12' r='1.6' />
      <circle cx='15' cy='12' r='1.6' />
      <circle cx='9' cy='18' r='1.6' />
      <circle cx='15' cy='18' r='1.6' />
    </svg>
  )
}

export function ChevronIcon({
  direction,
  className,
}: {
  direction: 'up' | 'down'
  className?: string
}) {
  return (
    <svg
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.4'
      strokeLinecap='round'
      strokeLinejoin='round'
      className={className}
      aria-hidden
    >
      <path d={direction === 'up' ? 'm6 15 6-6 6 6' : 'm6 9 6 6 6-6'} />
    </svg>
  )
}
