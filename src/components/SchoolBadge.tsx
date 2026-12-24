'use client'

import { useVerifiedSchool } from '@hooks/useVerifiedSchools'
import { cn } from '@lib'
import { useT } from '@lib/i18n/client'

type SchoolBadgeProps = {
  schoolId?: string | null
  /** The stored school name, for posts without a known id (still shown as the short name: NYU) */
  schoolName?: string | null
  /** short | full — NYU vs New York University */
  variant?: 'short' | 'full'
  /** sm: 인라인 소형 / md: 메타 칩 / author: 작성자 옆 인증 배지 */
  size?: 'sm' | 'md' | 'author'
  className?: string
}

/** 학교 이메일 인증 배지 (예: NYU) */
export function SchoolBadge({
  schoolId,
  schoolName,
  variant = 'short',
  size = 'sm',
  className,
}: SchoolBadgeProps) {
  const t = useT('common')
  const school = useVerifiedSchool(schoolId, schoolName)
  if (!school) return null

  const label = variant === 'full' ? school.fullName : school.shortName
  // Owner 12-24: verified school = a filled seal (same style as 직장인 인증), clearly stronger than 학교 미인증
  const showVerified = true

  return (
    <span
      title={t('ui.schoolBadge.title', { school: school.fullName })}
      aria-label={t('ui.schoolBadge.aria', { school: school.fullName })}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-[#57068c] font-semibold text-white',
        size === 'author' && 'h-5 gap-0.5 pl-1 pr-1.5 text-[10px] font-bold leading-none tracking-wide',
        size === 'md' && 'gap-0.5 px-2.5 py-1 text-[11px] font-semibold',
        size === 'sm' && 'gap-0.5 px-1.5 py-0.5 text-[9px] font-bold tracking-wide',
        className,
      )}
    >
      {showVerified ? (
        <VerifiedMark
          className={cn(
            size === 'sm' ? 'size-2' : 'size-2.5',
          )}
        />
      ) : null}
      {label}
    </span>
  )
}

function VerifiedMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox='0 0 16 16'
      fill='currentColor'
      aria-hidden
      className={className}
    >
      <path d='M8 1.25a6.75 6.75 0 1 0 0 13.5A6.75 6.75 0 0 0 8 1.25Zm3.03 4.72a.75.75 0 0 1 0 1.06l-3.5 3.5a.75.75 0 0 1-1.06 0l-1.5-1.5a.75.75 0 1 1 1.06-1.06L7 8.94l2.97-2.97a.75.75 0 0 1 1.06 0Z' />
    </svg>
  )
}
