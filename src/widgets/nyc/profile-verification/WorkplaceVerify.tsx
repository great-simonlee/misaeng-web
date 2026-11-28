'use client'

import { useEffect, useState } from 'react'
import { getErrorMessage } from '@hooks/useToast'
import { SCHOOL_OTP_COOLDOWN_MS } from '@lib/constants/verificationSafety'
import { confirmWorkplaceEmailVerification, sendWorkplaceEmailVerification } from '@lib/api/workplaceVerification'
import { WORKPLACE_COMPANY_MAX } from '@lib/constants/workplace'
import { getWorkplaceEmailErrorCode } from '@lib/utils/workplaceEmail'
import { useT } from '@lib/i18n/client'
import {
  renderWithSlots,
  verifyDescriptionClass,
  verifyLabelClass,
  verifyHintClass,
  verifyPrimaryButtonClass,
  verifyLinkButtonClass,
  verifyGhostButtonClass,
  VerifyClearableInput,
  VerifySheet,
  OtpDigitInputs,
} from './shared'

export function WorkplaceStatusSheet({
  approved,
  companyName,
  workEmail,
  rejectReason,
  onClose,
}: {
  approved: boolean
  companyName?: string | null
  workEmail?: string | null
  rejectReason?: string | null
  onClose: () => void
}) {
  const t = useT('me')
  return (
    <VerifySheet
      title={
        approved
          ? t('verification.workplace.approvedTitle')
          : t('verification.workplace.pendingTitle')
      }
      onClose={onClose}
    >
      <p className={verifyDescriptionClass}>
        {approved
          ? t('verification.workplace.approvedDescription')
          : t('verification.workplace.pendingDescription')}
      </p>
      {companyName ? (
        <p className='text-[14px] font-medium text-[var(--foreground)]'>
          {companyName}
        </p>
      ) : null}
      {workEmail ? (
        <p className='text-[13px] text-[var(--muted)]'>{workEmail}</p>
      ) : null}
      {rejectReason ? (
        <p className='text-[13px] text-red-600'>{rejectReason}</p>
      ) : null}
    </VerifySheet>
  )
}

export function WorkplaceEmailVerifyModal({
  initialEmail,
  initialCompanyName,
  onClose,
  onSubmitted,
  onError,
}: {
  initialEmail?: string
  initialCompanyName?: string
  onClose: () => void
  onSubmitted: (profile: Record<string, unknown> | null) => void
  onError: (msg: string) => void
}) {
  const t = useT('me')
  const tRoot = useT()
  const [step, setStep] = useState<'form' | 'code'>('form')
  const [email, setEmail] = useState(initialEmail ?? '')
  const [companyName, setCompanyName] = useState(initialCompanyName ?? '')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setInterval(() => {
      setCooldown((c) => (c <= 1 ? 0 : c - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldown])

  async function handleSend() {
    const trimmedEmail = email.trim().toLowerCase()
    const trimmedCompany = companyName.trim()
    const emailErrorCode = getWorkplaceEmailErrorCode(trimmedEmail)
    if (emailErrorCode) {
      onError(t(`verification.workplace.errors.${emailErrorCode}`))
      return
    }
    if (trimmedCompany.length < 2) {
      onError(t('verification.workplace.errors.companyRequired'))
      return
    }
    setBusy(true)
    try {
      await sendWorkplaceEmailVerification(
        {
          email: trimmedEmail,
          companyName: trimmedCompany,
        },
        tRoot,
      )
      setCode('')
      setStep('code')
      setCooldown(Math.ceil(SCHOOL_OTP_COOLDOWN_MS / 1000))
    } catch (err) {
      onError(getErrorMessage(err, t('verification.errors.sendFailed')))
    } finally {
      setBusy(false)
    }
  }

  async function handleConfirm() {
    setBusy(true)
    try {
      const result = await confirmWorkplaceEmailVerification(
        {
          email: email.trim().toLowerCase(),
          companyName: companyName.trim(),
          code,
        },
        tRoot,
      )
      onSubmitted(result.profile)
    } catch (err) {
      onError(getErrorMessage(err, t('verification.errors.confirmFailed')))
    } finally {
      setBusy(false)
    }
  }

  return (
    <VerifySheet title={t('verification.workplace.rowLabel')} onClose={onClose}>
      {step === 'form' ? (
        <>
          <p className={verifyDescriptionClass}>
            {t('verification.workplace.formDescription')}
          </p>
          <label className='block space-y-2'>
            <span className={verifyLabelClass}>
              {t('verification.workplace.companyLabel')}
            </span>
            <VerifyClearableInput
              value={companyName}
              onChange={(value) =>
                setCompanyName(value.slice(0, WORKPLACE_COMPANY_MAX))
              }
              placeholder={t('verification.workplace.companyPlaceholder')}
              disabled={busy}
            />
            <span className={verifyHintClass}>
              {companyName.length}/{WORKPLACE_COMPANY_MAX}
            </span>
          </label>
          <label className='block space-y-2'>
            <span className={verifyLabelClass}>
              {t('verification.workplace.emailLabel')}
            </span>
            <VerifyClearableInput
              type='email'
              value={email}
              onChange={setEmail}
              placeholder='name@company.com'
              autoComplete='email'
              disabled={busy}
            />
          </label>
          <button
            type='button'
            disabled={busy || !email.trim() || companyName.trim().length < 2}
            onClick={() => void handleSend()}
            className={verifyPrimaryButtonClass}
          >
            {busy ? t('verification.sending') : t('verification.getCode')}
          </button>
        </>
      ) : (
        <>
          <p className={`${verifyDescriptionClass} text-center`}>
            {renderWithSlots(t('verification.codeSentTo'), {
              email: (
                <span className='font-medium text-[var(--foreground)]'>{email}</span>
              ),
              br: <br />,
            })}
          </p>
          <OtpDigitInputs value={code} onChange={setCode} disabled={busy} />
          <div className='space-y-2'>
            <button
              type='button'
              disabled={busy || code.length !== 6}
              onClick={() => void handleConfirm()}
              className={verifyPrimaryButtonClass}
            >
              {busy ? t('verification.checking') : t('verification.workplace.confirmButton')}
            </button>
            <button
              type='button'
              disabled={busy || cooldown > 0}
              onClick={() => void handleSend()}
              className={verifyLinkButtonClass}
            >
              {cooldown > 0
                ? t('verification.resendIn', { seconds: cooldown })
                : t('verification.resendCode')}
            </button>
            <button
              type='button'
              disabled={busy}
              onClick={() => setStep('form')}
              className={verifyGhostButtonClass}
            >
              {t('verification.workplace.editForm')}
            </button>
          </div>
        </>
      )}
    </VerifySheet>
  )
}
