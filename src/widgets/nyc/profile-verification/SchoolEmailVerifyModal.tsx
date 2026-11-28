'use client'

import { useEffect, useState } from 'react'
import { useAuth } from '@hooks/useAuth'
import { getErrorMessage } from '@hooks/useToast'
import { SCHOOL_OTP_COOLDOWN_MS } from '@lib/constants/verificationSafety'
import { confirmSchoolEmailVerification, sendSchoolEmailVerification } from '@lib/api/schoolVerification'
import { sendSchoolRegistrationRequest } from '@lib/api/schoolRegistrationRequest'
import { resolveSchoolFromEmail } from '@lib/constants/schools'
import { useVerifiedSchools } from '@hooks/useVerifiedSchools'
import { isValidSchoolDomain, normalizeSchoolDomain } from '@lib/utils/schoolDomain'
import { isSchoolEmail, isValidEmailFormat } from '@lib/utils/verification'
import { BRAND_CONFIG } from '@lib/brand'
import { useT } from '@lib/i18n/client'
import {
  renderWithSlots,
  verifyDescriptionClass,
  verifyLabelClass,
  verifyInputClass,
  verifyHintClass,
  verifyPrimaryButtonClass,
  verifyLinkButtonClass,
  verifyGhostButtonClass,
  VerifyClearableInput,
  VerifySheet,
  OtpDigitInputs,
} from './shared'

export function SchoolEmailVerifyModal({
  onClose,
  onVerified,
  onRegistered,
  onError,
}: {
  onClose: () => void
  onVerified: (
    schoolName: string | null,
    profile: Record<string, unknown> | null,
    isPrimary: boolean,
  ) => void
  onRegistered: () => void
  onError: (msg: string) => void
}) {
  const t = useT('me')
  const tRoot = useT()
  const { user } = useAuth()
  const [step, setStep] = useState<'email' | 'code' | 'register'>('email')
  // ERP에서 더한 학교 도메인도 '학교 이메일'로 알아보도록 목록을 불러 둔다
  useVerifiedSchools()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [schoolNameDraft, setSchoolNameDraft] = useState('')
  const [emailDomainDraft, setEmailDomainDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => {
    const accountEmail = user?.email?.trim().toLowerCase()
    if (accountEmail && isSchoolEmail(accountEmail)) {
      setEmail(accountEmail)
    }
  }, [user?.email])

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setInterval(() => {
      setCooldown((c) => (c <= 1 ? 0 : c - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldown])

  function openRegisterStep(sourceEmail?: string) {
    const fromEmail = (sourceEmail ?? email).trim().toLowerCase()
    const domain = fromEmail.includes('@')
      ? normalizeSchoolDomain(fromEmail.split('@')[1] ?? '')
      : normalizeSchoolDomain(fromEmail)

    if (domain) {
      setEmailDomainDraft(domain)
    }

    const matched = fromEmail.includes('@')
      ? resolveSchoolFromEmail(fromEmail)
      : null
    if (matched && !schoolNameDraft.trim()) {
      setSchoolNameDraft(matched.fullName)
    }

    setStep('register')
  }

  async function handleSend() {
    if (!user) return
    const trimmed = email.trim().toLowerCase()
    if (!isSchoolEmail(trimmed)) {
      if (isValidEmailFormat(trimmed)) {
        openRegisterStep(trimmed)
        return
      }
      onError(t('verification.school.errors.eduRequired'))
      return
    }
    setBusy(true)
    try {
      await sendSchoolEmailVerification(trimmed, tRoot)
      setCode('')
      setStep('code')
      setCooldown(Math.ceil(SCHOOL_OTP_COOLDOWN_MS / 1000))
    } catch (err) {
      const code =
        err &&
        typeof err === 'object' &&
        'code' in err &&
        typeof (err as { code?: string }).code === 'string'
          ? (err as { code: string }).code
          : null

      if (code === 'SCHOOL_DOMAIN_UNSUPPORTED') {
        openRegisterStep(trimmed)
        onError(
          getErrorMessage(
            err,
            t('verification.school.errors.unsupported'),
          ),
        )
        return
      }

      onError(getErrorMessage(err, t('verification.errors.sendFailed')))
    } finally {
      setBusy(false)
    }
  }

  async function handleConfirm() {
    if (!user) return
    setBusy(true)
    try {
      const result = await confirmSchoolEmailVerification(
        email.trim().toLowerCase(),
        code,
        tRoot,
      )
      onVerified(result.schoolName, result.profile, result.isPrimary)
    } catch (err) {
      onError(getErrorMessage(err, t('verification.errors.confirmFailed')))
    } finally {
      setBusy(false)
    }
  }

  async function handleRegisterSubmit() {
    if (!user?.email) {
      onError(tRoot('auth.errors.loginRequired'))
      return
    }

    const schoolName = schoolNameDraft.trim()
    const emailDomain = normalizeSchoolDomain(emailDomainDraft)

    if (schoolName.length < 2) {
      onError(t('verification.school.errors.nameRequired'))
      return
    }
    if (!isValidSchoolDomain(emailDomain)) {
      onError(t('verification.school.errors.invalidDomain'))
      return
    }

    setBusy(true)
    try {
      await sendSchoolRegistrationRequest(
        {
          schoolName,
          emailDomain,
          requesterEmail: user.email,
          requesterName: user.displayName,
        },
        tRoot,
      )
      onRegistered()
    } catch (err) {
      onError(getErrorMessage(err, t('verification.school.errors.registrationFailed')))
    } finally {
      setBusy(false)
    }
  }

  if (step === 'register') {
    return (
      <VerifySheet title={t('verification.school.registerTitle')} onClose={onClose}>
        <p className={verifyDescriptionClass}>
          {t('verification.school.registerDescription', { brand: BRAND_CONFIG.name })}
        </p>

        <label className='block space-y-2'>
          <span className={verifyLabelClass}>
            {t('verification.school.nameLabel')}
          </span>
          <input
            type='text'
            value={schoolNameDraft}
            onChange={(e) => setSchoolNameDraft(e.target.value)}
            placeholder='Monroe University'
            className={verifyInputClass}
          />
        </label>

        <label className='block space-y-2'>
          <span className={verifyLabelClass}>
            {t('verification.school.domainLabel')}
          </span>
          <input
            type='text'
            value={emailDomainDraft}
            onChange={(e) =>
              setEmailDomainDraft(normalizeSchoolDomain(e.target.value))
            }
            placeholder='monroeu.com'
            className={verifyInputClass}
            autoCapitalize='none'
            autoCorrect='off'
          />
          <span className={verifyHintClass}>
            {t('verification.school.domainHint')}
          </span>
        </label>

        <div className='space-y-2 pt-1'>
          <button
            type='button'
            disabled={
              busy ||
              schoolNameDraft.trim().length < 2 ||
              !isValidSchoolDomain(emailDomainDraft)
            }
            onClick={() => void handleRegisterSubmit()}
            className={verifyPrimaryButtonClass}
          >
            {busy ? t('verification.sending') : t('verification.school.registerSubmit')}
          </button>

          <button
            type='button'
            disabled={busy}
            onClick={() => setStep('email')}
            className={verifyGhostButtonClass}
          >
            {t('verification.school.backToVerify')}
          </button>
        </div>
      </VerifySheet>
    )
  }

  return (
    <VerifySheet title={t('verification.school.verifyTitle')} onClose={onClose}>
      {step === 'email' ? (
        <>
          <p className={verifyDescriptionClass}>
            {t('verification.school.formDescription')}
          </p>
          <VerifyClearableInput
            type='email'
            value={email}
            onChange={setEmail}
            placeholder='name@school.edu'
            autoComplete='email'
            disabled={busy}
          />
          <div className='space-y-2'>
            <button
              type='button'
              disabled={busy || !email.trim()}
              onClick={() => void handleSend()}
              className={verifyPrimaryButtonClass}
            >
              {busy ? t('verification.sending') : t('verification.getCode')}
            </button>
            <button
              type='button'
              disabled={busy}
              onClick={() => openRegisterStep()}
              className={verifyLinkButtonClass}
            >
              {t('verification.school.notFoundRequest')}
            </button>
          </div>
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
              {busy ? t('verification.checking') : t('verification.confirmButton')}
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
          </div>
        </>
      )}
    </VerifySheet>
  )
}
