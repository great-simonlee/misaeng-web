'use client'

import { useEffect, useState } from 'react'

import { AppHandoffButton } from '@components/AppHandoff'
import { BRAND_CONFIG } from '@lib/brand'
import { useT } from '@lib/i18n/client'

/**
 * 면접·취업 후기 상세: "커피챗 신청"(글쓴이가 멘토일 때만, 앱과 같은 확인) · "선배에게 질문하기".
 * 둘 다 앱에서만 하는 일이라 누르면 앱 연결 시트(같은 후기 화면으로) — 웹에서는 댓글만 바로 쓴다.
 * 포인트 설정에서 꺼져 있으면 버튼도 없다.
 */
export function ReviewAppActions({ postId, company }: { postId: string; company?: string | null }) {
  const tReviews = useT('reviews')
  const [askEnabled, setAskEnabled] = useState(false)
  const [mentor, setMentor] = useState(false)

  useEffect(() => {
    if (BRAND_CONFIG.id !== 'misaeng') return
    let alive = true
    void (async () => {
      const config = await fetch('/api/points/config', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null)
      if (!alive || !config) return
      setAskEnabled(config.reviewQna?.enabled === true)
      if (config.coffeeChat?.enabled !== true) return
      const found = await fetch(`/api/app/coffee-chat/mentors/by-post?postId=${encodeURIComponent(postId)}`, {
        credentials: 'include',
        cache: 'no-store',
      })
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null)
      if (alive) setMentor(Boolean(found?.coffeeChat))
    })()
    return () => {
      alive = false
    }
  }, [postId])

  if (!askEnabled && !mentor) return null
  const appPath = `review/${postId}`
  const target = company?.trim() || ''
  /*
   * Misaeng (owner 12-04, same as the app): one dark card — who you'd be asking, the ways to ask, and 물어보기 —
   * with a soft brand glow in the corner. Both ways happen in the app, so 물어보기 opens the app handoff sheet.
   */
  return (
    <section className='relative mt-8 overflow-hidden rounded-[22px] bg-[linear-gradient(135deg,#1C2130,#302629)] p-5 text-white shadow-[0_6px_14px_rgba(0,0,0,0.12)] sm:p-6'>
      <span
        className='pointer-events-none absolute -right-24 -top-24 size-[380px] rounded-full bg-[radial-gradient(closest-side,rgb(var(--brand-rgb)/0.45),transparent)]'
        aria-hidden
      />
      <div className='relative'>
        <p className='text-[12px] font-semibold text-white/65'>{tReviews('jobReview.detail.askEyebrow')}</p>
        <p className='mt-1 text-[18px] font-bold leading-snug tracking-[-0.02em] sm:text-[19px]'>
          {target
            ? tReviews('jobReview.detail.askHeadline', { company: target })
            : tReviews('jobReview.detail.askHeadlineNoCompany')}
        </p>
        <div className='mt-4 flex flex-wrap items-center gap-1.5'>
          {mentor ? (
            <span className={TAG}>
              <CupIcon />
              {tReviews('jobReview.detail.askCoffee')}
            </span>
          ) : null}
          {askEnabled ? (
            <span className={TAG}>
              <BubbleIcon />
              {tReviews('jobReview.detail.askQuestion')}
            </span>
          ) : null}
          <span className='flex-1' />
          <AppHandoffButton
            appPath={appPath}
            action={askEnabled ? 'ask' : 'coffeeChat'}
            variant='plain'
            label={`${tReviews('jobReview.detail.askCta')} →`}
            className='inline-flex h-8 shrink-0 items-center rounded-full bg-white px-[13px] text-[13px] font-bold text-[var(--foreground)] touch-manipulation transition hover:bg-white/90 active:scale-[0.97]'
          />
        </div>
      </div>
    </section>
  )
}

const TAG =
  'inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-white/[0.12] px-[11px] text-[13px] font-semibold text-white/90'

function CupIcon() {
  return (
    <svg viewBox='0 0 24 24' fill='currentColor' className='size-3' aria-hidden>
      <path d='M4 8h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8Zm12 1h1.5a2.5 2.5 0 0 1 0 5H16v-1.6h1.5a.9.9 0 0 0 0-1.8H16V9ZM3 20h14v1.5H3V20Z' />
    </svg>
  )
}

function BubbleIcon() {
  return (
    <svg viewBox='0 0 24 24' fill='currentColor' className='size-3' aria-hidden>
      <path d='M4 4h11a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H9l-4 3.5V14H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm15 4h1a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-1v2.5L16 18h-4a2 2 0 0 1-1.7-1H15a4 4 0 0 0 4-4V8Z' />
    </svg>
  )
}
