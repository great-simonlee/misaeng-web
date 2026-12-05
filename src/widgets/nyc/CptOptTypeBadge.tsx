'use client'

import { cn } from '@lib'
import {
  CPT_OPT_TYPES,
  getCptOptTypeStyle,
  type CptOptTypeId,
} from '@lib/community/cptOpt'
import { useT } from '@lib/i18n/client'

type CptOptTypeBadgeProps = {
  type: CptOptTypeId | null | undefined
  className?: string
}

export function CptOptTypeBadge({ type, className }: CptOptTypeBadgeProps) {
  const t = useT('reviews')
  if (!type || !CPT_OPT_TYPES.some((item) => item.id === type)) return null
  const label = t(`cptOpt.types.${type}.label`)
  const style = getCptOptTypeStyle(type)
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1',
        style.badge,
        className,
      )}
    >
      {label}
    </span>
  )
}

type CptOptTypePickerProps = {
  value: CptOptTypeId | null
  onChange: (value: CptOptTypeId) => void
}

export function CptOptTypePicker({ value, onChange }: CptOptTypePickerProps) {
  const t = useT('reviews')
  return (
    <div className='grid grid-cols-2 gap-2 sm:grid-cols-3'>
      {CPT_OPT_TYPES.map((item) => {
        const active = value === item.id
        const style = getCptOptTypeStyle(item.id)
        return (
          <button
            key={item.id}
            type='button'
            onClick={() => onChange(item.id)}
            className={cn(
              'relative rounded-2xl px-3.5 py-3.5 text-left ring-1 touch-manipulation transition',
              active ? style.pickerActive : style.picker,
            )}
          >
            {active ? (
              <span
                className='absolute right-3 top-3 inline-flex size-5 items-center justify-center rounded-full text-[11px] font-bold text-white'
                style={{ backgroundColor: style.accent }}
                aria-hidden
              >
                ✓
              </span>
            ) : null}
            <span className='block text-[15px] font-semibold text-[var(--foreground)]'>
              {t(`cptOpt.types.${item.id}.label`)}
            </span>
            <span className='mt-1 block text-[12px] font-light leading-snug text-[var(--muted-foreground)]'>
              {t(`cptOpt.types.${item.id}.description`)}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** Misaeng visa type colours (owner 12-04, same as the app): CPT green, OPT blue, STEM OPT violet, 비자 brand, 영주권 amber */
const CPT_OPT_CHIP: Record<CptOptTypeId, { color: string; soft: string }> = {
  cpt: { color: '#059669', soft: 'rgba(5,150,105,0.1)' },
  opt: { color: '#2563eb', soft: 'rgba(37,99,235,0.1)' },
  'stem-opt': { color: '#7c3aed', soft: 'rgba(124,58,237,0.1)' },
  visa: { color: 'var(--brand)', soft: 'rgb(var(--brand-rgb) / 0.1)' },
  'green-card': { color: '#d97706', soft: 'rgba(217,119,6,0.1)' },
}

/** Misaeng visa card / detail: tinted type chip with its icon (md on the detail header) */
export function CptOptTypeChip({
  type,
  size = 'sm',
  className,
}: {
  type: CptOptTypeId | null | undefined
  size?: 'sm' | 'md'
  className?: string
}) {
  const t = useT('reviews')
  if (!type || !CPT_OPT_TYPES.some((item) => item.id === type)) return null
  const style = CPT_OPT_CHIP[type]
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center whitespace-nowrap rounded-full font-bold',
        size === 'md' ? 'h-7 gap-[5px] px-2.5 text-[13px]' : 'h-6 gap-1 px-[9px] text-[12px]',
        className,
      )}
      style={{ color: style.color, backgroundColor: style.soft }}
    >
      <CptOptTypeIcon type={type} className={size === 'md' ? 'size-3.5' : 'size-3'} />
      {t(`cptOpt.types.${type}.label`)}
    </span>
  )
}

function CptOptTypeIcon({ type, className }: { type: CptOptTypeId; className?: string }) {
  const path =
    type === 'cpt'
      ? // graduation cap
        'M12 3 1.5 8.5 12 14l8.5-4.45V16H22V8.5L12 3Zm-6.5 9.3V16c0 1.9 2.9 3.5 6.5 3.5s6.5-1.6 6.5-3.5v-3.7L12 15.7l-6.5-3.4Z'
      : type === 'opt'
        ? // briefcase
          'M9 4h6a2 2 0 0 1 2 2v1h3a2 2 0 0 1 2 2v3.5H2V9a2 2 0 0 1 2-2h3V6a2 2 0 0 1 2-2Zm0 2v1h6V6H9ZM2 14h8v1.5h4V14h8v4a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-4Z'
        : type === 'stem-opt'
          ? // atom
            'M12 10.2a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6Zm0-8.2c1.6 0 2.9 2.2 3.5 5.4 3.1 1.1 5 2.8 4.2 4.2.8 1.4-1.1 3.1-4.2 4.2-.6 3.2-1.9 5.4-3.5 5.4s-2.9-2.2-3.5-5.4c-3.1-1.1-5-2.8-4.2-4.2-.8-1.4 1.1-3.1 4.2-4.2C9.1 4.2 10.4 2 12 2Zm0 1.8c-.6 0-1.4 1.3-1.9 3.6a22 22 0 0 1 3.8 0C13.4 5.1 12.6 3.8 12 3.8Zm-3.8 5.5c-2.1.8-3.1 1.8-2.8 2.4.2.4 1 .9 2.5 1.4a21 21 0 0 1 .3-3.8Zm7.6 0a21 21 0 0 1 .3 3.8c1.5-.5 2.3-1 2.5-1.4.3-.6-.7-1.6-2.8-2.4Zm-1.9 7.3a22 22 0 0 1-3.8 0c.5 2.3 1.3 3.6 1.9 3.6s1.4-1.3 1.9-3.6Z'
          : type === 'visa'
            ? // airplane
              'M21.5 15.5v-2L13.5 8.5V3.8a1.5 1.5 0 0 0-3 0v4.7l-8 5v2l8-2.5v5.5l-2 1.5V22l3.5-1 3.5 1v-1.5l-2-1.5V13l8 2.5Z'
            : // green card: id card
              'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm4.5 4a2.25 2.25 0 1 0 0 4.5 2.25 2.25 0 0 0 0-4.5ZM5 16.5h7c0-1.9-1.6-3-3.5-3S5 14.6 5 16.5ZM14 9v1.5h5V9h-5Zm0 3.5V14h5v-1.5h-5Z'
  return (
    <svg viewBox='0 0 24 24' fill='currentColor' className={cn('shrink-0', className)} aria-hidden>
      <path d={path} />
    </svg>
  )
}
