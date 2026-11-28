'use client'

import { useState } from 'react'
import { getErrorMessage, useToast } from '@hooks/useToast'
import { postInstagramVerification } from '@lib/api/instagramVerification'
import { MISAENG_INSTAGRAM_DM_URL, MISAENG_INSTAGRAM_HANDLE, type InstagramVerificationState } from '@lib/verification/instagram'
import { useFormat, useT } from '@lib/i18n/client'
import {
  InstagramVerifyIcon,
  verifyDescriptionClass,
  verifyLabelClass,
  verifyPrimaryButtonClass,
  verifyLinkButtonClass,
  verifyGhostButtonClass,
  VerifyClearableInput,
  VerifySheet,
} from './shared'

/**
 * 인스타그램 DM 인증: 아이디 입력 → 코드 발급 → 미리 쓴 메시지를 복사해 @misaeng.ny에 DM → "보냈어요" → ERP에서 승인.
 * 인스타그램은 DM 입력칸을 채워 주는 링크가 없어서, 복사와 대화창 열기를 버튼 하나로 묶어 붙여넣기만 남긴다.
 */
export function InstagramVerifySheet({
  state,
  verifiedHandle,
  onClose,
  onChanged,
  onError,
}: {
  state: InstagramVerificationState | null
  verifiedHandle: string | null
  onClose: () => void
  onChanged: (next: InstagramVerificationState) => void
  onError: (msg: string) => void
}) {
  const t = useT('me')
  const tRoot = useT()
  const format = useFormat()
  const { success } = useToast()
  const [handle, setHandle] = useState('')
  const [busy, setBusy] = useState(false)
  const [changing, setChanging] = useState(false)
  const account = MISAENG_INSTAGRAM_HANDLE

  const pending = state?.status === 'pending' && !state.expired && state.code
  const showForm = changing || (!pending && !verifiedHandle)
  const message = pending ? t('verification.instagram.dmMessage', { code: state.code ?? '' }) : ''

  async function run(body: Parameters<typeof postInstagramVerification>[0], toast?: string) {
    setBusy(true)
    try {
      const next = await postInstagramVerification(body, tRoot)
      onChanged(next)
      setChanging(false)
      if (toast) success(toast)
    } catch (err) {
      onError(getErrorMessage(err, t('verification.errors.sendFailed')))
    } finally {
      setBusy(false)
    }
  }

  async function copyMessage(openDm: boolean) {
    // 창은 클릭 즉시 열어야 팝업 차단을 피한다
    if (openDm) window.open(MISAENG_INSTAGRAM_DM_URL, '_blank', 'noopener,noreferrer')
    try {
      await navigator.clipboard.writeText(message)
      success(t('verification.instagram.copiedToast'))
    } catch {
      onError(message)
    }
  }

  return (
    <VerifySheet title={t('verification.instagram.title')} onClose={onClose}>
      {showForm ? (
        <>
          <p className={verifyDescriptionClass}>
            {t('verification.instagram.intro', { account })}{' '}
            {t('verification.instagram.privacy')}
          </p>
          {state?.status === 'rejected' && !changing && (
            <div className='rounded-xl bg-red-50 px-3.5 py-3 text-[13px] text-red-700'>
              <p className='font-semibold'>{t('verification.instagram.rejectedTitle')}</p>
              <p className='mt-0.5'>
                {state.rejectReasonCode && state.rejectReasonCode !== 'other'
                  ? t(`verification.instagram.rejectReasons.${state.rejectReasonCode}`)
                  : state.rejectReason || t('verification.instagram.rejectReasons.other')}
              </p>
            </div>
          )}
          {state?.status === 'pending' && state.expired && (
            <p className='text-[13px] text-amber-700'>{t('verification.instagram.expired')}</p>
          )}
          <label className='block space-y-1.5'>
            <span className={verifyLabelClass}>{t('verification.instagram.handleLabel')}</span>
            <VerifyClearableInput
              value={handle}
              onChange={setHandle}
              placeholder={t('verification.instagram.handlePlaceholder')}
              autoCapitalize='none'
              autoCorrect='off'
              autoComplete='off'
              disabled={busy}
            />
          </label>
          <button
            type='button'
            disabled={busy || !handle.trim()}
            onClick={() => void run({ action: 'request', handle })}
            className={verifyPrimaryButtonClass}
          >
            {busy ? t('verification.sending') : t('verification.instagram.getCode')}
          </button>
        </>
      ) : pending ? (
        <>
          <p className='text-[13px] leading-relaxed text-[var(--foreground)]'>
            <span className='mr-1 font-semibold text-[var(--brand)]'>1</span>
            {t('verification.instagram.step1', { handle: state.handle ?? '', account })}
          </p>

          <div>
            <p className={verifyLabelClass}>{t('verification.instagram.previewLabel')}</p>
            {/* 인스타그램 DM 화면처럼: 위에 상대 계정, 오른쪽에 내가 보낼 말풍선 */}
            <div className='mt-1.5 rounded-2xl bg-[#f4f5f7] p-3.5'>
              <div className='flex items-center gap-2'>
                <span className='flex size-7 items-center justify-center rounded-full bg-gradient-to-tr from-[#f9ce34] via-[#ee2a7b] to-[#6228d7] text-white'>
                  <span className='scale-75'>
                    <InstagramVerifyIcon />
                  </span>
                </span>
                <span className='text-[13px] font-semibold text-[var(--foreground)]'>{account}</span>
              </div>
              <div className='mt-3 flex justify-end'>
                <p className='max-w-[85%] whitespace-pre-line rounded-[1.1rem] rounded-br-md bg-[#3797f0] px-3.5 py-2.5 text-[13px] leading-snug text-white'>
                  {message}
                </p>
              </div>
              <p className='mt-1 text-right text-[11px] text-[var(--muted)]'>
                {t('verification.instagram.previewHint')}
              </p>
            </div>
          </div>

          <button
            type='button'
            onClick={() => void copyMessage(true)}
            className={verifyPrimaryButtonClass}
          >
            {t('verification.instagram.copyAndOpen')}
          </button>
          <button type='button' onClick={() => void copyMessage(false)} className={verifyLinkButtonClass}>
            {t('verification.instagram.copyOnly')}
          </button>

          <p className='text-[13px] leading-relaxed text-[var(--foreground)]'>
            <span className='mr-1 font-semibold text-[var(--brand)]'>2</span>
            {t('verification.instagram.step2')}
          </p>

          {state.sentAt ? (
            <div className='rounded-xl bg-amber-50 px-3.5 py-3'>
              <p className='text-[13px] font-semibold text-amber-800'>{t('verification.instagram.inReview')}</p>
              <p className='mt-0.5 text-[12px] text-amber-800/80'>
                {t('verification.instagram.inReviewDescription', { account })}
              </p>
            </div>
          ) : (
            <>
              <p className='text-[13px] leading-relaxed text-[var(--foreground)]'>
                <span className='mr-1 font-semibold text-[var(--brand)]'>3</span>
                {t('verification.instagram.step3')}
              </p>
              <button
                type='button'
                disabled={busy}
                onClick={() => void run({ action: 'sent' }, t('verification.instagram.sentToast'))}
                className={verifyPrimaryButtonClass}
              >
                {t('verification.instagram.sent')}
              </button>
            </>
          )}

          <ul className='space-y-1 text-[12px] text-[var(--muted)]'>
            <li>· {t('verification.instagram.noteOtherAccount')}</li>
            <li>· {t('verification.instagram.notePrivate')}</li>
            {state.expiresAt ? (
              <li>
                · {t('verification.instagram.noteExpiry', { date: format.date(state.expiresAt) })}
              </li>
            ) : null}
          </ul>
          <button
            type='button'
            disabled={busy}
            onClick={() => void run({ action: 'cancel' }, t('verification.instagram.cancelledToast'))}
            className={verifyGhostButtonClass}
          >
            {t('verification.instagram.cancel')}
          </button>
        </>
      ) : (
        <>
          <p className={verifyDescriptionClass}>
            {t('verification.instagram.verifiedDescription', { handle: verifiedHandle ?? '' })}
          </p>
          <button type='button' onClick={() => setChanging(true)} className={verifyGhostButtonClass}>
            {t('verification.instagram.changeAccount')}
          </button>
        </>
      )}
    </VerifySheet>
  )
}
