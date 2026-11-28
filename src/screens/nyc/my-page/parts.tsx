'use client'

import { UserAvatar } from '@components'
import { useT } from '@lib/i18n/client'
import { cn } from '@lib'

export function ProfileOptionChips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { value: T; label: string }[]
  value: T | ''
  onChange: (value: T) => void
}) {
  return (
    <div className='flex flex-wrap gap-2'>
      {options.map((option) => {
        const selected = value === option.value
        return (
          <button
            key={option.value}
            type='button'
            onClick={() => onChange(option.value)}
            className={cn(
              'h-9 rounded-full px-3.5 text-[13px] font-medium transition touch-manipulation',
              selected
                ? 'bg-[var(--foreground)] text-white'
                : 'bg-[#f4f5f7] text-[var(--muted-foreground)] hover:bg-[#eef0f3]',
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

export function ProfileImage({
  photoURL,
  displayName,
  avatarName,
}: {
  photoURL: string | null
  displayName: string
  avatarName: string | null
}) {
  const t = useT('me')
  return (
    <UserAvatar
      photoURL={photoURL}
      name={avatarName}
      size='xl'
      alt={photoURL ? t('profile.photoAlt', { name: displayName }) : undefined}
      className='ring-4 ring-white shadow-[0_8px_24px_rgba(15,23,42,0.08)]'
    />
  )
}

export function CameraIcon() {
  return (
    <svg
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth='2'
      className='size-3.5'
      aria-hidden
    >
      <path
        strokeLinecap='round'
        strokeLinejoin='round'
        d='M4 8.5A1.5 1.5 0 0 1 5.5 7h2.1l1.2-1.6A1.5 1.5 0 0 1 10 4.5h4a1.5 1.5 0 0 1 1.2.9L16.4 7h2.1A1.5 1.5 0 0 1 20 8.5v8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5v-8Z'
      />
      <circle cx='12' cy='12.5' r='3' />
    </svg>
  )
}

export function LogoutSection({
  onLogout,
  onDeleteAccount,
  className,
}: {
  onLogout: () => void
  onDeleteAccount: () => void
  className?: string
}) {
  const t = useT('me')
  return (
    <section className={cn(className)}>
      <button
        type='button'
        onClick={onLogout}
        className='group flex w-full items-center justify-between gap-3 rounded-[1.25rem] bg-white px-4 py-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)] ring-1 ring-black/[0.04] transition hover:bg-[#fafafa] active:scale-[0.995] sm:px-5 sm:py-3.5'
      >
        <span className='flex min-w-0 items-center gap-3'>
          <span className='flex size-10 shrink-0 items-center justify-center rounded-full bg-[#f4f5f7] text-[#64748b] transition group-hover:bg-[#eef0f3] group-hover:text-[#334155] sm:size-9'>
            <LogoutIcon />
          </span>
          <span className='min-w-0'>
            <span className='block text-[15px] font-semibold tracking-tight text-[var(--foreground)]'>
              {t('logout.title')}
            </span>
            <span className='mt-0.5 block text-[13px] leading-snug text-[var(--muted-foreground)] lg:text-[12px]'>
              <span className='lg:hidden'>{t('logout.descriptionMobile')}</span>
              <span className='hidden lg:inline'>{t('logout.descriptionDesktop')}</span>
            </span>
          </span>
        </span>
        <ChevronIcon />
      </button>
      <div className='mt-3 flex justify-end px-1'>
        <button
          type='button'
          onClick={onDeleteAccount}
          className='text-[12px] text-[var(--muted-foreground)] underline-offset-2 hover:text-[#b91c1c] hover:underline'
        >
          {t('deleteAccount.title')}
        </button>
      </div>
    </section>
  )
}

export function LogoutIcon() {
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
        d='M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15'
      />
      <path
        strokeLinecap='round'
        strokeLinejoin='round'
        d='M10.5 12h10.25M18 9.75 21.25 12 18 14.25'
      />
    </svg>
  )
}

export function ChevronIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth='2'
      className={cn('size-4 shrink-0 text-[#c4c9d1]', className)}
      aria-hidden
    >
      <path strokeLinecap='round' strokeLinejoin='round' d='m9 6 6 6-6 6' />
    </svg>
  )
}

export function CheckIcon() {
  return (
    <svg
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.6'
      className='size-3'
      aria-hidden
    >
      <path strokeLinecap='round' strokeLinejoin='round' d='m5 12.5 4.5 4.5L19 7.5' />
    </svg>
  )
}
