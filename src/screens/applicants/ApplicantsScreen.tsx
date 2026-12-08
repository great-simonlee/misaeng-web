'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

import { formatSlotEt } from '@lib/applicants/slots'
import type { JobPosition } from '@lib/careers/careers'
import { useT } from '@lib/i18n/client'
import { TurnstileWidget, type TurnstileHandle } from '@widgets/TurnstileWidget'

import { ApplyingForChip, NoOpenRoles, RoleClosedNotice, RoleDetail, RoleList } from './ApplicantRoles'

import {
  Alert,
  ApplicantsShell,
  ghostButtonClass,
  inputClass,
  labelClass,
  postJson,
  primaryButtonClass,
  SlotPicker,
  Spinner,
  useErrorText,
  type Slot,
} from './applicantsUi'

/** Cloudflare Turnstile site key (same as /contact). Without it the form sends without the widget. */
const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ''
const PDF_MAX_BYTES = 5 * 1024 * 1024
/** How long the apply step waits for Cloudflare before letting the applicant continue without it */
const TURNSTILE_WAIT_MS = 10_000
const RESEND_SECONDS = 60

type Step = 'role' | 'apply' | 'verify' | 'book' | 'done'
const STEPS: Step[] = ['role', 'apply', 'verify', 'book', 'done']

function StepBar({ step }: { step: Step }) {
  const t = useT('applicants')
  const current = STEPS.indexOf(step)
  return (
    <ol className="mb-6 grid grid-cols-5 gap-1.5" aria-label="Progress">
      {STEPS.map((s, i) => (
        <li key={s} className="min-w-0" aria-current={i === current ? 'step' : undefined}>
          <span className={`block h-1 rounded-full ${i <= current ? 'bg-brand' : 'bg-white/15'}`} />
          <span className={`mt-1.5 block truncate text-[10px] font-semibold uppercase tracking-wider ${i <= current ? 'text-white/85' : 'text-white/35'}`}>
            {t(`steps.${s}`)}
          </span>
        </li>
      ))}
    </ol>
  )
}

/** "very-long-resume-name-final.pdf" → "very-long-re…final.pdf" (keeps the start and the extension) */
function middleTruncate(name: string, max = 28) {
  if (name.length <= max) return name
  const tail = Math.min(12, Math.floor(max / 2))
  return `${name.slice(0, max - tail - 1)}…${name.slice(-tail)}`
}

function PdfField({ id, label, file, onChange }: { id: string; label: string; file: File | null; onChange: (file: File | null) => void }) {
  const t = useT('applicants')
  return (
    <div className="min-w-0">
      <span className={labelClass}>{label}</span>
      <label
        htmlFor={id}
        title={file?.name}
        className="mt-1.5 flex min-h-[48px] cursor-pointer items-center justify-between gap-2 rounded-lg border border-dashed border-white/25 bg-white/5 px-3 py-2.5 text-sm text-white/80 transition hover:border-brand/60 hover:bg-white/10"
      >
        {file ? (
          <span className="min-w-0 break-all text-white">{middleTruncate(file.name)}</span>
        ) : (
          <span className="min-w-0 text-white/60">{t('form.pdfHint')}</span>
        )}
        <span className="shrink-0 whitespace-nowrap rounded-md bg-white/10 px-2.5 py-1 text-xs font-semibold text-white">
          {file ? t('form.change') : t('form.choose')}
        </span>
      </label>
      <input
        id={id}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        onChange={(e) => onChange(e.target.files?.[0] ?? null)}
      />
    </div>
  )
}

/** The role a link or the only open position points at (null = show the list) */
function initialRole(positions: JobPosition[], slug: string | undefined) {
  if (slug) return positions.find((position) => position.slug === slug) ?? null
  return positions.length === 1 ? positions[0] : null
}

/**
 * misaeng.com/applicants (and /applicants/<slug>): Role → Apply → Verify → Pick a time → Requested.
 * `positions` = open roles in sort order; `slug` = the deep-linked role; `closedRole` = that link's role is not open.
 */
export function ApplicantsScreen({
  positions,
  slug,
  closedRole,
}: {
  positions: JobPosition[]
  slug?: string
  closedRole?: { title: string | null } | null
}) {
  const t = useT('applicants')
  const errorText = useErrorText()
  const [step, setStep] = useState<Step>('role')
  // The JD on screen in the Role step, and the role being applied for (set by "Apply for this role")
  const [viewing, setViewing] = useState<JobPosition | null>(() => initialRole(positions, slug))
  const [position, setPosition] = useState<JobPosition | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [resume, setResume] = useState<File | null>(null)
  const [coverLetter, setCoverLetter] = useState<File | null>(null)
  const [code, setCode] = useState('')
  const [resendIn, setResendIn] = useState(0)
  const [sessionToken, setSessionToken] = useState<string | null>(null)
  const [filesUploaded, setFilesUploaded] = useState(false)

  const [slots, setSlots] = useState<Slot[] | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [booked, setBooked] = useState<{ slotStart: string } | null>(null)

  const turnstileRef = useRef<TurnstileHandle>(null)
  const [turnstileToken, setTurnstileToken] = useState('')
  // The check failed in this browser or did not finish in time: the applicant may go on without it (owner 2026-12-08;
  // the emailed code is the real check, the server records the miss)
  const [turnstileUnavailable, setTurnstileUnavailable] = useState(false)
  const websiteRef = useRef<HTMLInputElement>(null)
  // When the form appeared: the server drops sends faster than a person can fill it in
  const shownAtRef = useRef<number>(0)
  useEffect(() => {
    shownAtRef.current = Date.now()
  }, [])

  useEffect(() => {
    if (resendIn <= 0) return
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000)
    return () => clearTimeout(timer)
  }, [resendIn])

  const resetTurnstile = () => turnstileRef.current?.reset()

  // Apply step: no answer from the check within 10 s → don't hold the applicant (counted from when the form shows)
  useEffect(() => {
    if (step !== 'apply' || !TURNSTILE_SITE_KEY) return
    const timer = setTimeout(() => setTurnstileUnavailable(true), TURNSTILE_WAIT_MS)
    return () => clearTimeout(timer)
  }, [step])

  const loadSlots = useCallback(async () => {
    setSlots(null)
    try {
      const res = await fetch('/api/applicants/slots', { cache: 'no-store' })
      const data = (await res.json().catch(() => ({}))) as { slots?: Slot[]; code?: string }
      if (!res.ok) {
        setError(errorText(data.code))
        setSlots([])
        return
      }
      setSlots(data.slots || [])
    } catch {
      setError(errorText(undefined))
      setSlots([])
    }
  }, [errorText])

  const checkPdf = (file: File | null) => {
    if (!file) return 'FILES_REQUIRED'
    if (file.size > PDF_MAX_BYTES) return 'FILE_TOO_LARGE'
    if (file.type && file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) return 'NOT_PDF'
    return null
  }

  /** Role step: show a role's JD (null = the list); the address follows so the link can be shared */
  const openRole = (next: JobPosition | null) => {
    setViewing(next)
    window.history.replaceState(null, '', next ? `/applicants/${next.slug}` : '/applicants')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  /** Back to the Role step (only before the email is verified: the role is saved at verification) */
  const changeRole = () => {
    setError(null)
    setInfo(null)
    setViewing(positions.length === 1 ? positions[0] : null)
    setStep('role')
  }

  const handleApply = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setError(null)
    setInfo(null)
    const name = fullName.replace(/\s+/g, ' ').trim()
    if (!name || !/\p{L}/u.test(name) || /\d/.test(name)) return setError(t('errors.NAME_INVALID'))
    const fileProblem = checkPdf(resume) || checkPdf(coverLetter)
    if (fileProblem) return setError(errorText(fileProblem))

    // The security check has not answered yet (or expired): say so instead of a refusal from the server
    const token = turnstileToken || ((new FormData(e.currentTarget).get('cf-turnstile-response') as string) || '')
    if (TURNSTILE_SITE_KEY && !token && !turnstileUnavailable) return setError(errorText('VERIFICATION_PENDING'))
    setBusy('code')
    const res = await postJson('/api/applicants/code', {
      fullName: name,
      email,
      website: websiteRef.current?.value || '',
      turnstileToken: token,
      elapsedMs: Date.now() - shownAtRef.current,
    })
    setBusy(null)
    resetTurnstile()
    if (!res.ok) return setError(errorText(res.data.code))
    setCode('')
    setResendIn(RESEND_SECONDS)
    setStep('verify')
  }

  const handleResend = async () => {
    setError(null)
    setInfo(null)
    setBusy('resend')
    const res = await postJson('/api/applicants/code', { fullName, email, resend: true, elapsedMs: Date.now() - shownAtRef.current })
    setBusy(null)
    if (!res.ok) return setError(errorText(res.data.code))
    setResendIn(RESEND_SECONDS)
    setInfo(t('verify.resent'))
  }

  const uploadFiles = async (token: string) => {
    const body = new FormData()
    body.set('sessionToken', token)
    body.set('resume', resume as File)
    body.set('coverLetter', coverLetter as File)
    try {
      const res = await fetch('/api/applicants/files', { method: 'POST', body })
      if (res.ok) return null
      const data = (await res.json().catch(() => ({}))) as { code?: string }
      return data.code || (res.status === 413 ? 'FILE_TOO_LARGE' : 'generic')
    } catch {
      return 'generic'
    }
  }

  const handleVerify = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setError(null)
    setInfo(null)
    setBusy('verify')
    const res = await postJson<{ sessionToken?: string; hasBooking?: boolean }>('/api/applicants/verify', {
      email,
      code,
      fullName,
      positionSlug: position?.slug || '',
    })
    if (!res.ok || !res.data.sessionToken) {
      setBusy(null)
      return setError(errorText(res.data.code))
    }
    const token = res.data.sessionToken
    setSessionToken(token)
    if (res.data.hasBooking) {
      setBusy(null)
      setStep('book')
      setSlots([])
      return setError(t('book.alreadyBooked'))
    }
    setBusy('upload')
    const uploadError = await uploadFiles(token)
    setBusy(null)
    if (uploadError) {
      setSessionToken(null)
      setStep('apply')
      return setError(errorText(uploadError))
    }
    setFilesUploaded(true)
    setStep('book')
    void loadSlots()
  }

  const handleBook = async () => {
    if (!selected || !sessionToken) return
    setError(null)
    setBusy('book')
    const res = await postJson<{ slotStart?: string }>('/api/applicants/book', { sessionToken, slotStart: selected })
    setBusy(null)
    if (!res.ok) {
      setError(errorText(res.data.code))
      // A session that expired mid-way (2 h) → back to the start, keeping what was typed
      if (res.data.code === 'SESSION_EXPIRED') {
        setStep('apply')
        setSessionToken(null)
        setFilesUploaded(false)
      }
      if (res.data.code === 'SLOT_TAKEN' || res.data.code === 'SLOT_UNAVAILABLE') {
        setSelected(null)
        void loadSlots()
      }
      return
    }
    setBooked({ slotStart: res.data.slotStart || selected })
    setStep('done')
  }

  return (
    <ApplicantsShell eyebrow={t('eyebrow')} title={t('title')} intro={step === 'role' && !viewing ? t('intro') : undefined}>
      <StepBar step={step} />

      {step === 'role' &&
        (positions.length === 0 ? (
          <NoOpenRoles />
        ) : viewing ? (
          <RoleDetail
            position={viewing}
            onBack={positions.length > 1 ? () => openRole(null) : null}
            onApply={() => {
              setPosition(viewing)
              setError(null)
              setStep('apply')
            }}
          />
        ) : (
          <div className="space-y-5">
            {closedRole && <RoleClosedNotice title={closedRole.title} />}
            <div>
              <h2 className="text-lg font-semibold text-white">{t('role.title')}</h2>
              <p className="mt-1 text-sm text-white/70">{t('role.subtitle')}</p>
            </div>
            <RoleList positions={positions} onOpen={openRole} />
          </div>
        ))}

      {position && (step === 'apply' || step === 'verify' || step === 'book') && (
        <ApplyingForChip title={position.title} onChange={step === 'book' ? undefined : changeRole} />
      )}

      {step === 'apply' && (
        <form className="space-y-5" onSubmit={handleApply} noValidate>
          <div>
            <label htmlFor="applicant-name" className={labelClass}>
              {t('form.name')}
            </label>
            <input
              id="applicant-name"
              name="fullName"
              type="text"
              autoComplete="name"
              maxLength={100}
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={t('form.namePlaceholder')}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="applicant-email" className={labelClass}>
              {t('form.email')}
            </label>
            <input
              id="applicant-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t('form.emailPlaceholder')}
              className={inputClass}
            />
            <p className="mt-1 text-xs text-white/45">{t('form.emailHint')}</p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <PdfField id="applicant-resume" label={t('form.resume')} file={resume} onChange={setResume} />
            <PdfField id="applicant-cover" label={t('form.coverLetter')} file={coverLetter} onChange={setCoverLetter} />
          </div>
          {/* Honeypot: hidden from people, bots fill it */}
          <div className="absolute -left-[9999px] h-px w-px overflow-hidden" aria-hidden>
            <label htmlFor="applicant-website">Website</label>
            <input ref={websiteRef} id="applicant-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
          </div>
          {TURNSTILE_SITE_KEY && (
            <TurnstileWidget
              ref={turnstileRef}
              siteKey={TURNSTILE_SITE_KEY}
              page="applicants"
              theme="dark"
              onToken={setTurnstileToken}
              onUnavailable={() => setTurnstileUnavailable(true)}
            />
          )}
          {error && <Alert tone="error">{error}</Alert>}
          <button type="submit" disabled={busy !== null || filesUploaded} className={primaryButtonClass}>
            {busy === 'code' ? t('form.sending') : t('form.submit')}
          </button>
        </form>
      )}

      {step === 'verify' && (
        <form className="space-y-5" onSubmit={handleVerify}>
          <div>
            <h2 className="text-lg font-semibold text-white">{t('verify.title')}</h2>
            <p className="mt-1 text-sm text-white/70">{t('verify.sentTo', { email })}</p>
          </div>
          <div>
            <label htmlFor="applicant-code" className={labelClass}>
              {t('verify.codeLabel')}
            </label>
            <input
              id="applicant-code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              className={`${inputClass} text-center text-2xl font-semibold tracking-[0.5em]`}
              autoFocus
            />
          </div>
          {error && <Alert tone="error">{error}</Alert>}
          {info && <Alert tone="success">{info}</Alert>}
          <button type="submit" disabled={busy !== null || code.length !== 6} className={primaryButtonClass}>
            {busy === 'upload' ? t('verify.uploading') : busy === 'verify' ? t('verify.verifying') : t('verify.submit')}
          </button>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button type="button" className={ghostButtonClass} disabled={busy !== null || resendIn > 0} onClick={handleResend}>
              {resendIn > 0 ? t('verify.resendIn', { seconds: resendIn }) : t('verify.resend')}
            </button>
            <button
              type="button"
              className="cursor-pointer text-sm text-white/60 underline hover:text-white"
              disabled={busy !== null}
              onClick={() => {
                setError(null)
                setInfo(null)
                setStep('apply')
              }}
            >
              {t('verify.changeEmail')}
            </button>
          </div>
        </form>
      )}

      {step === 'book' && (
        <div className="space-y-5">
          <div>
            <h2 className="text-lg font-semibold text-white">{t('book.title')}</h2>
            <p className="mt-1 text-sm text-white/70">{t('book.subtitle')}</p>
          </div>
          {error && <Alert tone="error">{error}</Alert>}
          {filesUploaded &&
            (slots === null ? (
              <Spinner label={t('book.loading')} />
            ) : slots.length === 0 ? (
              <Alert tone="info">{t('book.noSlots')}</Alert>
            ) : (
              <SlotPicker slots={slots} selected={selected} onSelect={setSelected} disabled={busy !== null} />
            ))}
          {filesUploaded && slots && slots.length > 0 && (
            <button type="button" disabled={!selected || busy !== null} onClick={handleBook} className={primaryButtonClass}>
              {busy === 'book' ? t('book.booking') : t('book.confirm')}
            </button>
          )}
        </div>
      )}

      {step === 'done' && booked && (
        <div className="space-y-4 text-center">
          <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/30 text-2xl text-emerald-400" aria-hidden>
            ✓
          </span>
          <h2 className="text-xl font-bold text-emerald-400">{t('done.title')}</h2>
          <p className="text-base font-medium text-white">{t('done.body')}</p>
          <div className="mx-auto max-w-sm rounded-xl border border-white/15 bg-white/5 px-4 py-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-300" aria-hidden />
              {t('manage.status.requested')}
            </span>
            <p className="mt-2 text-sm text-white/85">{t('done.requested', { time: formatSlotEt(booked.slotStart) })}</p>
          </div>
          <p className="text-xs text-white/55">{t('done.emailNote')}</p>
        </div>
      )}
    </ApplicantsShell>
  )
}
