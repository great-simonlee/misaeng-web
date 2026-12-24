'use client'

import { cn } from '@lib'
import { useT } from '@lib/i18n/client'
import type { AnonBadgeKind } from '@/types/nyc'

import { SchoolBadge } from './SchoolBadge'

/** 직장 미인증: 조용한 회색 테두리 (빨강·경고색 없이) */
const UNVERIFIED_CHIP = 'bg-transparent text-[#6b7280] ring-1 ring-[#d1d5db] dark:text-[#9ca3af] dark:ring-[#4b5563]'

type AuthorBadgesProps = {
  schoolId?: string | null
  /** The stored school name when the post has no school id (shown short, e.g. NYU) */
  schoolName?: string | null
  workplaceVerified?: boolean
  /** 직장인 계정, 직장 인증 전 (owner 12-24): 회색 테두리 "직장 미인증" — 직장 인증이 승인되면 사라진다 */
  workplaceUnverified?: boolean
  /** 학생 계정, 학교 인증 전 (owner 12-24): 회색 테두리 "학교 미인증" (학교 배지가 있으면 안 보인다) */
  schoolUnverified?: boolean
  instagramVerified?: boolean
  /** 학부모 계정 (1.0.7) */
  parent?: boolean
  /**
   * 질문·자유 익명 글·댓글: 배지 종류만 (학생 / 직장인 인증 / 학부모). 있으면 학교 이름·다른 배지 대신 이것 하나만 보인다.
   * 1.0.7 이전 익명 글은 값이 없어 아무것도 안 보인다.
   */
  anonKind?: AnonBadgeKind | null
  /** SchoolBadge와 같은 크기 */
  size?: 'sm' | 'md' | 'author'
  className?: string
}

/**
 * 글·댓글 작성자의 인증 배지 묶음: 학교(대표 학교) · 직장인(인증 = 진한 체크 배지, 미인증 = 회색 테두리) · 인스타그램.
 * 인스타그램은 아이디 없이 "인증" 표시만 한다. 값은 서버가 작성자 프로필에서 바로 읽어 붙인다(인증 즉시 반영).
 */
export function AuthorBadges({
  schoolId,
  schoolName,
  workplaceVerified,
  workplaceUnverified,
  schoolUnverified,
  instagramVerified,
  parent,
  anonKind,
  size = 'sm',
  className,
}: AuthorBadgesProps) {
  const t = useT('community')
  const showUnverified = Boolean(workplaceUnverified && !workplaceVerified)
  const hasSchool = Boolean(schoolId || schoolName?.trim())
  const showSchoolUnverified = Boolean(schoolUnverified && !hasSchool)
  if (!anonKind && !hasSchool && !showSchoolUnverified && !workplaceVerified && !showUnverified && !instagramVerified && !parent) return null

  const chip = cn(
    'inline-flex shrink-0 items-center rounded-full font-semibold',
    size === 'author' && 'h-5 gap-0.5 pl-1 pr-1.5 text-[10px] font-bold leading-none ring-1',
    size === 'md' && 'gap-0.5 px-2.5 py-1 text-[11px] ring-1',
    size === 'sm' && 'gap-0.5 px-1.5 py-0.5 text-[9px] font-bold',
  )
  const icon = size === 'sm' ? 'size-2.5' : 'size-3'

  if (anonKind) {
    return (
      <span className={cn('inline-flex flex-wrap items-center gap-1', className)}>
        <span
          className={cn(
            chip,
            anonKind === 'parent'
              ? 'bg-[#7c3aed]/[0.08] text-[#6d28d9] ring-[#7c3aed]/15'
              : anonKind === 'workplace'
                ? 'bg-[#0f766e] text-white ring-[#0f766e]'
                : anonKind === 'professional'
                  ? UNVERIFIED_CHIP
                  : 'bg-[#2563eb]/[0.08] text-[#1d4ed8] ring-[#2563eb]/15',
            anonKind === 'professional' && 'font-semibold',
          )}
        >
          {t(`badges.anon.${anonKind}`)}
        </span>
      </span>
    )
  }

  return (
    <span className={cn('inline-flex flex-wrap items-center gap-1', className)}>
      <SchoolBadge schoolId={schoolId} schoolName={schoolName} size={size} />
      {showSchoolUnverified ? (
        <span className={cn(chip, UNVERIFIED_CHIP, 'font-semibold')} title={t('badges.schoolUnverified')}>
          {t('badges.schoolUnverified')}
        </span>
      ) : null}
      {workplaceVerified ? (
        // 직장 인증 완료: 진한 청록 바탕 + 체크 실 (미인증 회색 테두리보다 확실히 눈에 띄게, owner 12-24)
        <span className={cn(chip, 'bg-[#0f766e] text-white ring-[#0f766e]')}>
          <svg viewBox='0 0 24 24' fill='currentColor' className={icon} aria-hidden>
            <path d='M12 1.75l2.35 1.7 2.9-.1.9 2.76 2.4 1.64-.9 2.75.9 2.75-2.4 1.64-.9 2.76-2.9-.1L12 22.25l-2.35-1.7-2.9.1-.9-2.76-2.4-1.64.9-2.75-.9-2.75 2.4-1.64.9-2.76 2.9.1L12 1.75Z' />
            <path d='M8.2 12.3l2.5 2.5 5.1-5.3' fill='none' stroke='#0f766e' strokeWidth='2.4' strokeLinecap='round' strokeLinejoin='round' />
          </svg>
          {t('badges.workplace')}
        </span>
      ) : showUnverified ? (
        <span className={cn(chip, UNVERIFIED_CHIP, 'font-semibold')} title={t('badges.workplaceUnverified')}>
          {t('badges.workplaceUnverified')}
        </span>
      ) : null}
      {parent ? (
        <span className={cn(chip, 'bg-[#7c3aed]/[0.08] text-[#6d28d9] ring-[#7c3aed]/15')}>
          <svg viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2.2' className={icon} aria-hidden>
            <path strokeLinecap='round' strokeLinejoin='round' d='M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z' />
          </svg>
          {t('badges.parent')}
        </span>
      ) : null}
      {instagramVerified ? (
        <span className={cn(chip, 'bg-[#db2777]/[0.08] text-[#be185d] ring-[#db2777]/15')}>
          <svg viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2.2' className={icon} aria-hidden>
            <rect x='4.5' y='4.5' width='15' height='15' rx='4.5' />
            <circle cx='12' cy='12' r='3.6' />
          </svg>
          {t('badges.instagram')}
        </span>
      ) : null}
    </span>
  )
}
