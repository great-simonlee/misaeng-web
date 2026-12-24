'use client'

import type { ReactNode } from 'react'
import { cn } from '@lib'

export function QuickChip({
  label,
  active,
  onClick,
  icon,
  count,
}: {
  label: string
  active: boolean
  onClick: () => void
  /** Leading icon (룸메이트 대기: people) */
  icon?: ReactNode
  /** Listings the chip leaves, after the label */
  count?: number
}) {
  return (
    <button
      type='button'
      role='option'
      aria-selected={active}
      onClick={onClick}
      className={cn(
        'inline-flex h-9 shrink-0 items-center gap-1 rounded-full border px-3 text-[12px] font-medium leading-none touch-manipulation transition sm:px-3.5 sm:text-[13px]',
        active
          ? 'border-[var(--foreground)] bg-white text-[var(--foreground)]'
          : 'border-[#dddddd] bg-white text-[var(--foreground)] hover:border-[#b0b0b0]',
      )}
    >
      {icon}
      {label}
      {count != null ? <span className='tabular-nums text-[var(--muted)]'>{count}</span> : null}
    </button>
  )
}

export function SheetChip({
  label,
  active,
  onClick,
}: {
  label: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type='button'
      onClick={onClick}
      className={cn(
        'inline-flex max-w-full items-center rounded-full border px-3 py-2 text-left text-[12px] font-medium leading-snug touch-manipulation transition',
        active
          ? 'border-[var(--foreground)] bg-white text-[var(--foreground)]'
          : 'border-black/[0.08] bg-white text-[var(--foreground)] hover:border-black/15',
      )}
    >
      {label}
    </button>
  )
}

export function FiltersIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth='1.8'
      className={className}
      aria-hidden
    >
      <path
        strokeLinecap='round'
        d='M4 7h10M18 7h2M4 12h2M10 12h10M4 17h8M16 17h4'
      />
      <circle cx='16' cy='7' r='2' />
      <circle cx='8' cy='12' r='2' />
      <circle cx='14' cy='17' r='2' />
    </svg>
  )
}

export function ChevronIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.2'
      className={className}
      aria-hidden
    >
      <path strokeLinecap='round' strokeLinejoin='round' d='M9 5l7 7-7 7' />
    </svg>
  )
}

export { PeopleIcon } from '@widgets/nyc/PeopleIcon'
