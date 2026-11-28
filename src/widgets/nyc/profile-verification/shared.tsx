'use client'

import type { HTMLInputTypeAttribute, InputHTMLAttributes, ReactNode } from 'react'
import { Fragment, useRef } from 'react'
import { BottomSheet } from '@components'
import { useT } from '@lib/i18n/client'

/** `{name}` 자리에 요소를 끼운다 (언어마다 어순이 달라서 문장을 쪼개지 않는다) */
export function renderWithSlots(template: string, slots: Record<string, ReactNode>) {
  return template.split(/(\{\w+\})/g).map((part, index) => {
    const name = part.match(/^\{(\w+)\}$/)?.[1]
    if (name && name in slots) return <Fragment key={index}>{slots[name]}</Fragment>
    return part
  })
}

export function VerificationItemIcon({
  kind,
  verified,
}: {
  kind: 'school' | 'workplace' | 'instagram'
  verified: boolean
}) {
  if (verified) {
    return (
      <span className='flex size-8 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600'>
        <svg
          viewBox='0 0 24 24'
          fill='none'
          stroke='currentColor'
          strokeWidth='2.5'
          className='size-4'
          aria-hidden
        >
          <path
            strokeLinecap='round'
            strokeLinejoin='round'
            d='m5 12.5 4.5 4.5L19 7.5'
          />
        </svg>
      </span>
    )
  }

  const styles = {
    school: 'bg-[#57068c]/10 text-[#57068c]',
    workplace: 'bg-[#0f766e]/10 text-[#0f766e]',
    instagram: 'bg-[#fdf2f8] text-[#db2777]',
  }[kind]

  return (
    <span
      className={`flex size-8 shrink-0 items-center justify-center rounded-full ${styles}`}
      aria-hidden
    >
      {kind === 'school' && <SchoolVerifyIcon />}
      {kind === 'workplace' && <WorkplaceRowIcon />}
      {kind === 'instagram' && <InstagramVerifyIcon />}
    </span>
  )
}

export function WorkplaceRowIcon() {
  return (
    <svg
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth='1.8'
      className='size-[18px]'
      aria-hidden
    >
      <path
        strokeLinecap='round'
        strokeLinejoin='round'
        d='M8 7V6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v1'
      />
      <path
        strokeLinecap='round'
        strokeLinejoin='round'
        d='M4.5 9.5h15v9a1.5 1.5 0 0 1-1.5 1.5h-12a1.5 1.5 0 0 1-1.5-1.5v-9Z'
      />
      <path strokeLinecap='round' strokeLinejoin='round' d='M4.5 13h15' />
    </svg>
  )
}

export function SchoolVerifyIcon() {
  return (
    <svg
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth='1.8'
      className='size-[18px]'
      aria-hidden
    >
      <path
        strokeLinecap='round'
        strokeLinejoin='round'
        d='M12 3 2 8.25 12 13.5l10-5.25L12 3Z'
      />
      <path
        strokeLinecap='round'
        strokeLinejoin='round'
        d='M6.5 10.8V16c0 .9 2.46 2.25 5.5 2.25s5.5-1.35 5.5-2.25v-5.2'
      />
      <path strokeLinecap='round' strokeLinejoin='round' d='M20 8.25V14' />
    </svg>
  )
}

export function InstagramVerifyIcon() {
  return (
    <svg
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth='1.8'
      className='size-[18px]'
      aria-hidden
    >
      <rect x='4.5' y='4.5' width='15' height='15' rx='4.5' />
      <circle cx='12' cy='12' r='3.6' />
      <circle cx='17.2' cy='6.8' r='1' fill='currentColor' stroke='none' />
    </svg>
  )
}

export function ChevronRight({ muted }: { muted?: boolean }) {
  return (
    <svg
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth='2'
      className={
        muted
          ? 'size-4 shrink-0 text-[#d4d7dd]'
          : 'size-4 shrink-0 text-[#c4c9d1]'
      }
      aria-hidden
    >
      <path strokeLinecap='round' strokeLinejoin='round' d='m9 6 6 6-6 6' />
    </svg>
  )
}

export const verifyDescriptionClass =
  'text-[13px] leading-relaxed text-[var(--muted-foreground)]'

export const verifyLabelClass = 'text-[12px] font-medium text-[var(--muted)]'

export const verifyInputClass =
  'h-11 w-full rounded-xl bg-[#f4f5f7] px-3.5 text-sm text-[var(--foreground)] outline-none ring-1 ring-transparent transition placeholder:text-[var(--muted)] focus:bg-white focus:ring-[var(--brand)]/30'

export const verifyHintClass = 'block text-[11px] leading-snug text-[var(--muted)]'

export const verifyPrimaryButtonClass =
  'flex h-11 w-full items-center justify-center rounded-full bg-[var(--foreground)] text-[13px] font-semibold leading-none text-white touch-manipulation disabled:opacity-50'

export const verifyLinkButtonClass =
  'flex h-9 w-full items-center justify-center text-[13px] font-medium leading-none text-brand touch-manipulation disabled:text-[var(--muted)]'

export const verifyGhostButtonClass =
  'flex h-9 w-full items-center justify-center text-[13px] font-medium leading-none text-[var(--muted-foreground)] touch-manipulation'

export function VerifyClearableInput({
  value,
  onChange,
  type = 'text',
  placeholder,
  autoComplete,
  disabled,
  inputMode,
  autoCapitalize,
  autoCorrect,
}: {
  value: string
  onChange: (value: string) => void
  type?: HTMLInputTypeAttribute
  placeholder?: string
  autoComplete?: string
  disabled?: boolean
  inputMode?: InputHTMLAttributes<HTMLInputElement>['inputMode']
  autoCapitalize?: string
  autoCorrect?: string
}) {
  const t = useT('me')
  const showClear = Boolean(value.trim()) && !disabled

  return (
    <div className='relative'>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        autoComplete={autoComplete}
        inputMode={inputMode}
        autoCapitalize={autoCapitalize}
        autoCorrect={autoCorrect}
        className={`${verifyInputClass}${showClear ? ' pr-14' : ''}`}
      />
      {showClear ? (
        <button
          type='button'
          onClick={() => onChange('')}
          className='absolute inset-y-0 right-0 flex items-center px-3.5 text-[12px] font-medium text-[var(--muted)]/60 touch-manipulation transition hover:text-[var(--muted-foreground)]'
          aria-label={t('verification.clearInputAria')}
        >
          Clear
        </button>
      ) : null}
    </div>
  )
}

export function VerifySheet({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  return (
    <BottomSheet open onClose={onClose} title={title} scrollable={false}>
      <div className='space-y-4 px-3 pb-2 pt-1'>{children}</div>
    </BottomSheet>
  )
}

export function OtpDigitInputs({
  value,
  onChange,
  disabled,
}: {
  value: string
  onChange: (next: string) => void
  disabled?: boolean
}) {
  const t = useT('me')
  const refs = useRef<(HTMLInputElement | null)[]>([])
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? '')

  function setAt(index: number, char: string) {
    const next = digits.map((d, i) => (i === index ? char : d))
    onChange(next.join('').replace(/\D/g, '').slice(0, 6))
  }

  function handlePaste(raw: string) {
    const pasted = raw.replace(/\D/g, '').slice(0, 6)
    if (!pasted) return
    onChange(pasted)
    const focusIdx = Math.min(pasted.length, 5)
    refs.current[focusIdx]?.focus()
  }

  return (
    <div className='flex justify-center gap-2'>
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(el) => {
            refs.current[index] = el
          }}
          type='text'
          inputMode='numeric'
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          maxLength={1}
          value={digit}
          disabled={disabled}
          aria-label={t('verification.digitAria', { position: index + 1 })}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, '')
            if (!v) {
              setAt(index, '')
              return
            }
            if (v.length > 1) {
              handlePaste(v)
              return
            }
            setAt(index, v)
            if (index < 5) refs.current[index + 1]?.focus()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && !digits[index] && index > 0) {
              refs.current[index - 1]?.focus()
            }
            if (e.key === 'ArrowLeft' && index > 0) {
              e.preventDefault()
              refs.current[index - 1]?.focus()
            }
            if (e.key === 'ArrowRight' && index < 5) {
              e.preventDefault()
              refs.current[index + 1]?.focus()
            }
          }}
          onPaste={(e) => {
            e.preventDefault()
            handlePaste(e.clipboardData.getData('text'))
          }}
          className='h-12 w-10 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-center text-lg font-bold text-[var(--foreground)] shadow-sm outline-none transition focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/20 disabled:opacity-50 sm:h-13 sm:w-11'
        />
      ))}
    </div>
  )
}
