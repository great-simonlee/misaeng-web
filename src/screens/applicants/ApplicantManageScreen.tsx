'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'

import { formatSlotEt } from '@lib/applicants/slots'
import { useT } from '@lib/i18n/client'

import { Alert, ApplicantsShell, ghostButtonClass, postJson, primaryButtonClass, SlotPicker, Spinner, useErrorText, type Slot } from './applicantsUi'

type Booking = { slotStart: string; status: 'booked' | 'cancelled'; fullName: string; meetUrl: string | null; canChange: boolean }

/** /applicants/manage?token=… — the link in the confirmation email: cancel or move the interview. */
export function ApplicantManageScreen({ token }: { token: string }) {
  const t = useT('applicants')
  const errorText = useErrorText()
  const [booking, setBooking] = useState<Booking | null>(null)
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'invalid'>(token ? 'loading' : 'invalid')
  const [mode, setMode] = useState<'view' | 'confirmCancel' | 'reschedule'>('view')
  const [slots, setSlots] = useState<Slot[] | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!token) return
    try {
      const res = await fetch(`/api/applicants/manage?token=${encodeURIComponent(token)}`, { cache: 'no-store' })
      const data = (await res.json().catch(() => ({}))) as { booking?: Booking }
      if (!res.ok || !data.booking) return setLoadState('invalid')
      setBooking(data.booking)
      setLoadState('ready')
    } catch {
      setLoadState('invalid')
    }
  }, [token])

  useEffect(() => {
    let active = true
    if (token) {
      fetch(`/api/applicants/manage?token=${encodeURIComponent(token)}`, { cache: 'no-store' })
        .then(async (res) => {
          const data = (await res.json().catch(() => ({}))) as { booking?: Booking }
          if (!active) return
          if (!res.ok || !data.booking) return setLoadState('invalid')
          setBooking(data.booking)
          setLoadState('ready')
        })
        .catch(() => active && setLoadState('invalid'))
    }
    return () => {
      active = false
    }
  }, [token])

  const openReschedule = async () => {
    setMode('reschedule')
    setError(null)
    setSelected(null)
    setSlots(null)
    try {
      const res = await fetch('/api/applicants/slots', { cache: 'no-store' })
      const data = (await res.json().catch(() => ({}))) as { slots?: Slot[]; code?: string }
      if (!res.ok) setError(errorText(data.code))
      setSlots(data.slots || [])
    } catch {
      setError(errorText(undefined))
      setSlots([])
    }
  }

  const cancel = async () => {
    setBusy(true)
    setError(null)
    const res = await postJson('/api/applicants/manage', { token, action: 'cancel' })
    setBusy(false)
    if (!res.ok) return setError(errorText(res.data.code))
    setSuccess(t('manage.cancelled'))
    setMode('view')
    void load()
  }

  const reschedule = async () => {
    if (!selected) return
    setBusy(true)
    setError(null)
    const res = await postJson<{ slotStart?: string }>('/api/applicants/manage', { token, action: 'reschedule', slotStart: selected })
    setBusy(false)
    if (!res.ok) {
      setError(errorText(res.data.code))
      if (res.data.code === 'SLOT_TAKEN' || res.data.code === 'SLOT_UNAVAILABLE') void openReschedule()
      return
    }
    setSuccess(t('manage.rescheduled', { time: formatSlotEt(res.data.slotStart || selected) }))
    setMode('view')
    void load()
  }

  return (
    <ApplicantsShell eyebrow={t('manage.eyebrow')} title={t('manage.title')}>
      {loadState === 'loading' && <Spinner label={t('manage.loading')} />}
      {loadState === 'invalid' && <Alert tone="error">{t('manage.invalid')}</Alert>}
      {loadState === 'ready' && booking && (
        <div className="space-y-5">
          {success && <Alert tone="success">{success}</Alert>}
          {booking.status === 'booked' ? (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/50">{t('manage.current')}</p>
              <p className="mt-1 text-lg font-semibold text-white">{formatSlotEt(booking.slotStart)}</p>
              {booking.meetUrl && (
                <p className="mt-1 text-sm text-white/75">
                  {t('done.meet')}:{' '}
                  <a href={booking.meetUrl} target="_blank" rel="noopener noreferrer" className="break-all text-brand underline">
                    {booking.meetUrl}
                  </a>
                </p>
              )}
              {!booking.canChange && <p className="mt-2 text-sm text-white/60">{t('manage.pastState')}</p>}
            </div>
          ) : (
            <div className="space-y-4">
              <Alert tone="info">{t('manage.cancelledState')}</Alert>
              <Link href="/applicants" className={`${primaryButtonClass} inline-flex items-center justify-center`}>
                {t('manage.bookAgain')}
              </Link>
            </div>
          )}

          {error && <Alert tone="error">{error}</Alert>}

          {booking.status === 'booked' && booking.canChange && mode === 'view' && (
            <div className="flex flex-col gap-2 sm:flex-row">
              <button type="button" className={`${primaryButtonClass} sm:flex-1`} onClick={openReschedule}>
                {t('manage.reschedule')}
              </button>
              <button type="button" className={`${ghostButtonClass} sm:flex-1`} onClick={() => setMode('confirmCancel')}>
                {t('manage.cancel')}
              </button>
            </div>
          )}

          {mode === 'confirmCancel' && (
            <div className="space-y-3 rounded-xl border border-red-500/40 bg-red-500/10 p-4">
              <p className="text-sm text-white">{t('manage.cancelConfirm')}</p>
              <div className="flex gap-2">
                <button type="button" disabled={busy} onClick={cancel} className="flex-1 cursor-pointer rounded-lg bg-red-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-600 disabled:opacity-60">
                  {busy ? t('manage.cancelling') : t('manage.cancelYes')}
                </button>
                <button type="button" disabled={busy} onClick={() => setMode('view')} className={`${ghostButtonClass} flex-1`}>
                  {t('manage.keep')}
                </button>
              </div>
            </div>
          )}

          {mode === 'reschedule' && (
            <div className="space-y-4">
              <p className="text-sm text-white/70">{t('book.subtitle')}</p>
              {slots === null ? (
                <Spinner label={t('book.loading')} />
              ) : slots.length === 0 ? (
                <Alert tone="info">{t('book.noSlots')}</Alert>
              ) : (
                <SlotPicker slots={slots} selected={selected} onSelect={setSelected} disabled={busy} />
              )}
              <div className="flex flex-col gap-2 sm:flex-row">
                <button type="button" disabled={!selected || busy} onClick={reschedule} className={`${primaryButtonClass} sm:flex-1`}>
                  {busy ? t('manage.rescheduling') : t('manage.rescheduleConfirm')}
                </button>
                <button type="button" disabled={busy} onClick={() => setMode('view')} className={`${ghostButtonClass} sm:flex-1`}>
                  {t('manage.keep')}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </ApplicantsShell>
  )
}
