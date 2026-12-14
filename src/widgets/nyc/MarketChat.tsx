'use client'

import Link from 'next/link'
import { useState } from 'react'

import { AppHandoffSheet } from '@components/AppHandoff'
import { cn } from '@lib'
import { useT } from '@lib/i18n/client'
import type { CommunityPost } from '@/types/nyc'

/**
 * 중고거래 대화는 미생 앱에서만 (owner 12-14: misaeng.com 에서는 회원끼리 채팅 불가). 웹에는 버튼만 그대로 두고,
 * 누르면 앱 연결 시트(앱에서 열기 · 스토어 · 데스크톱 QR)가 열린다. 보내기 API도 웹 쿠키 세션은 403 APP_ONLY.
 * (11-23 ~ 12-13 웹 대화창 MarketChat 은 지웠다.)
 */

/**
 * 상세 화면의 "판매자에게 문의하기": the app hand-off sheet for this listing (misaeng://market/{id}); sign-in and
 * 학생·직장 인증 happen in the app. The seller still gets a link to the web inbox for this listing (list only).
 */
export function MarketInquiryLauncher({
  post,
  isAuthor,
  inboxHref,
}: {
  post: Pick<CommunityPost, 'id' | 'marketStatus'>
  isAuthor: boolean
  inboxHref: string
}) {
  const t = useT('community')
  const [open, setOpen] = useState(false)

  const button = 'mt-5 flex h-12 w-full items-center justify-center rounded-full text-[15px] font-bold transition'
  if (isAuthor) {
    return (
      <Link href={inboxHref} className={cn(button, 'bg-[var(--foreground)] text-white hover:bg-black')}>
        {t('market.sellerInbox')}
      </Link>
    )
  }
  if (post.marketStatus === 'sold') return null

  return (
    <>
      <button type='button' onClick={() => setOpen(true)} className={cn(button, 'bg-[var(--brand)] text-white shadow-[0_10px_24px_-12px_rgba(246,67,16,0.7)] hover:bg-[var(--brand-hover)]')}>
        {t('market.inquire')}
      </button>
      <AppHandoffSheet open={open} onClose={() => setOpen(false)} appPath={`market/${post.id}`} action='message' />
    </>
  )
}
