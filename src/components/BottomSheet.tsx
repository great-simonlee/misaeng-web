'use client'

import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { useBodyScrollLock } from '@hooks/useBodyScrollLock'
import { cn } from '@lib'
import { useT } from '@lib/i18n/client'

type BottomSheetProps = {
  open: boolean
  onClose: () => void
  title: string
  /** 제목 바로 아래 작은 회색 한 줄 */
  subtitle?: ReactNode
  children: ReactNode
  /** 스크롤 영역 밖에 고정되는 하단 액션 영역 */
  footer?: ReactNode
  /** 'fade': 구분선 대신 본문이 부드러운 흰색 그라데이션 아래로 사라짐 (대기 중인 룸메이트) */
  footerEdge?: 'divider' | 'fade'
  /** 시트 본문 최대 높이 (기본: 70dvh) */
  maxHeightClassName?: string
  /** 중첩 시트 등 z-index 조정 (기본: 헤더·푸터보다 위) */
  overlayClassName?: string
  /** 본문 스크롤 비활성화 (컴팩트 시트용) */
  scrollable?: boolean
  className?: string
}

/** 하단에서 올라오는 공용 바텀시트 — body 포털로 헤더/푸터 위에 표시 */
export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  footerEdge = 'divider',
  maxHeightClassName = 'max-h-[min(70dvh,560px)]',
  overlayClassName = 'z-[10050]',
  scrollable = true,
  className,
}: BottomSheetProps) {
  const t = useT('common')
  useBodyScrollLock(open)

  useEffect(() => {
    if (!open) return

    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <div
      className={cn(
        'fixed inset-0 flex items-end justify-center overscroll-none sm:items-center',
        overlayClassName,
      )}
      role='dialog'
      aria-modal='true'
      aria-label={title}
    >
      <button
        type='button'
        aria-label={t('actions.close')}
        className='absolute inset-0 touch-none bg-black/40 backdrop-blur-[2px] nyc-sheet-backdrop'
        onClick={onClose}
        onWheel={(e) => e.preventDefault()}
      />
      <div
        className={cn(
          'relative z-10 flex w-full max-w-lg flex-col overflow-hidden rounded-t-[1.5rem] bg-white shadow-[0_-8px_40px_rgba(15,23,42,0.12)] sm:mx-4 sm:rounded-[1.5rem]',
          'nyc-sheet-panel',
          maxHeightClassName,
          className,
        )}
      >
        <div className='flex shrink-0 flex-col items-center pt-3'>
          <span
            className='h-1 w-10 rounded-full bg-[#e2e5ea]'
            aria-hidden
          />
          <div className='flex w-full items-center justify-between gap-3 px-5 pb-3 pt-3'>
            <div className='min-w-0 flex-1'>
              <h3 className='text-[15px] font-semibold leading-tight tracking-tight text-[var(--foreground)]'>{title}</h3>
              {subtitle ? <p className='mt-1 text-[12px] leading-snug text-[var(--muted)]'>{subtitle}</p> : null}
            </div>
            <button
              type='button'
              onClick={onClose}
              className='shrink-0 px-1 py-1 text-[13px] font-medium leading-none text-[var(--muted)] touch-manipulation transition hover:text-[var(--foreground)]'
            >
              {t('actions.close')}
            </button>
          </div>
        </div>
        <div
          className={cn(
            'min-h-0 flex-1 overflow-x-hidden overscroll-contain touch-pan-y px-2',
            scrollable ? 'overflow-y-auto' : 'overflow-y-hidden',
            footer
              ? 'pb-3'
              : 'pb-[max(1.25rem,env(safe-area-inset-bottom))]',
          )}
        >
          {children}
        </div>
        {footer ? (
          <div
            className={cn(
              'relative shrink-0 bg-white pb-[max(0.75rem,env(safe-area-inset-bottom))]',
              footerEdge === 'divider' && 'border-t border-[#ebebeb]',
            )}
          >
            {footerEdge === 'fade' ? (
              <span aria-hidden className='pointer-events-none absolute inset-x-0 -top-6 h-6 bg-gradient-to-b from-white/0 to-white' />
            ) : null}
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  )
}
