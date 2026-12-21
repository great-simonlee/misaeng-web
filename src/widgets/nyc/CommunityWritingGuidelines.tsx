'use client'

import {
  ANONYMOUS_WRITING_GUIDELINE_KEYS,
  COMMUNITY_WRITING_GUIDELINE_KEYS,
} from '@lib/constants/communityGuidelines'
import { useT } from '@lib/i18n/client'
import { cn } from '@lib'

type CommunityWritingGuidelinesProps = {
  /** 익명게시판: 공통 + 익명 전용 안내를 강조 표시 */
  anonymous?: boolean
  className?: string
}

/** 글쓰기 화면용 커뮤니티 이용 안내 */
export function CommunityWritingGuidelines({
  anonymous = false,
  className,
}: CommunityWritingGuidelinesProps) {
  const t = useT('community')
  // Misaeng (owner 11-23): a clear white card with a shield badge, dark text and brand bullets — the gray box was too faint
  const items = [
    ...COMMUNITY_WRITING_GUIDELINE_KEYS.map((item) => t(`guidelines.common.${item}`)),
    ...(anonymous ? ANONYMOUS_WRITING_GUIDELINE_KEYS.map((item) => t(`guidelines.anonymous.${item}`)) : []),
  ]
  return (
    <section className={cn('rounded-[1.375rem] border-2 border-[var(--brand)]/25 bg-[linear-gradient(160deg,#FFF4EE_0%,#FFFFFF_60%)] p-5 sm:p-6', className)}>
      <h2 className='flex items-center gap-2.5 text-[16px] font-bold tracking-[-0.02em] text-[var(--foreground)]'>
        <span className='flex size-8 items-center justify-center rounded-xl bg-[var(--brand)] text-white' aria-hidden>
          <svg viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2.2' strokeLinecap='round' strokeLinejoin='round' className='size-4'>
            <path d='M12 3l7 3v5.5c0 4.3-3 7.7-7 9.5-4-1.8-7-5.2-7-9.5V6z' />
            <path d='M9 12l2 2 4-4' />
          </svg>
        </span>
        {anonymous ? t('guidelines.anonymousTitle') : t('guidelines.commonTitle')}
      </h2>
      <ul className='mt-3.5 space-y-2.5'>
        {items.map((text, index) => (
          <li key={index} className='flex gap-2.5 text-[14px] font-medium leading-relaxed text-[var(--foreground)]'>
            <span className='mt-[0.55em] size-1.5 shrink-0 rounded-full bg-[var(--brand)]' aria-hidden />
            <span>{text}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
