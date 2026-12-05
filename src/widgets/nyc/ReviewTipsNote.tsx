'use client'

import { useT } from '@lib/i18n/client'
import { CommunityRichBody } from '@widgets/nyc/CommunityRichBody'

/**
 * Misaeng "다음 지원자에게" / "조심해야 할 점" (owner 12-04, same as the app): a warm note under the timeline —
 * light bulb, title and "먼저 겪어 본 선배가 남긴 조언", then the advice in smaller text. No author signature.
 */
export function ReviewTipsNote({ title, html }: { title: string; html: string }) {
  const t = useT('reviews')
  return (
    <section className='rounded-[22px] bg-[linear-gradient(180deg,#FFF6E0,#FFFFFF)] p-5 shadow-[0_4px_12px_rgba(217,140,5,0.08)] ring-1 ring-[#D98C05]/[0.22] sm:p-6'>
      <div className='flex items-center gap-2.5'>
        <span className='inline-flex size-[30px] shrink-0 items-center justify-center rounded-full bg-[#D98C05] text-white' aria-hidden>
          <svg viewBox='0 0 24 24' fill='currentColor' className='size-[15px]'>
            <path d='M12 2.5a6.5 6.5 0 0 0-3.9 11.7c.6.45.9 1.05.9 1.7V16.5h6v-.6c0-.65.3-1.25.9-1.7A6.5 6.5 0 0 0 12 2.5ZM9.5 18h5v1a1.5 1.5 0 0 1-1.5 1.5h-2A1.5 1.5 0 0 1 9.5 19v-1Z' />
          </svg>
        </span>
        <div className='min-w-0'>
          <h2 className='text-[15px] font-bold leading-snug text-[var(--foreground)]'>{title}</h2>
          <p className='text-[12px] leading-snug text-[#D98C05]/90'>{t('detail.tipsSubtitle')}</p>
        </div>
      </div>
      <CommunityRichBody html={html} className='mt-3.5 !text-[13px] !leading-[1.7] text-[var(--foreground)] sm:!text-[14px]' />
    </section>
  )
}
