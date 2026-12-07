'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'

import { formatSlotEt, INTERVIEW_SLOT_MINUTES, INTERVIEW_TIME_ZONE } from '@lib/applicants/slots'
import { useT } from '@lib/i18n/client'

import { Alert, ApplicantsShell, ghostButtonClass, postJson, primaryButtonClass, SlotPicker, Spinner, useErrorText, type Slot } from './applicantsUi'

type Status = 'requested' | 'booked' | 'declined' | 'cancelled'
type Booking = { slotStart: string; status: Status; fullName: string; meetUrl: string | null; canChange: boolean; canRebook: boolean; past: boolean }
type Mode = 'view' | 'confirmCancel' | 'pick'

const PILL: Record<Status, { cls: string; dot: string }> = {
  requested: { cls: 'border-amber-400/40 bg-amber-400/15 text-amber-200', dot: 'bg-amber-300 animate-pulse' },
  booked: { cls: 'border-emerald-400/40 bg-emerald-400/15 text-emerald-200', dot: 'bg-emerald-300' },
  declined: { cls: 'border-red-400/40 bg-red-400/15 text-red-200', dot: 'bg-red-300' },
  cancelled: { cls: 'border-white/20 bg-white/10 text-white/70', dot: 'bg-white/50' },
}

function StatusPill({ status }: { status: Status }) {
  const t = useT('applicants')
  const { cls, dot } = PILL[status] ?? PILL.cancelled
  return (
    <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${cls}`}>
      <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden />
      {t(`manage.status.${status}`)}
    </span>
  )
}

const et = (iso: string, options: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleString('en-US', { timeZone: INTERVIEW_TIME_ZONE, ...options })

/** Big date, time + 1 hour, then what this status means (Meet link when confirmed). */
function BookingCard({ booking, past }: { booking: Booking; past: boolean }) {
  const t = useT('applicants')
  const end = new Date(Date.parse(booking.slotStart) + INTERVIEW_SLOT_MINUTES * 60_000).toISOString()
  const time = `${et(booking.slotStart, { hour: 'numeric', minute: '2-digit' })} – ${et(end, { hour: 'numeric', minute: '2-digit' })}`
  const inactive = booking.status === 'declined' || booking.status === 'cancelled'
  return (
    <div className="overflow-hidden rounded-2xl border border-white/15 bg-white/[0.06]">
      <div className="flex items-stretch">
        <div className={`w-1.5 shrink-0 ${booking.status === 'booked' ? 'bg-emerald-400' : booking.status === 'requested' ? 'bg-brand' : 'bg-white/20'}`} aria-hidden />
        <div className="min-w-0 flex-1 p-5 sm:p-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/50">{et(booking.slotStart, { weekday: 'long' })}</p>
          <p className={`mt-1 text-3xl font-bold leading-tight tracking-tight sm:text-4xl ${inactive ? 'text-white/45 line-through decoration-white/30' : 'text-white'}`}>
            {et(booking.slotStart, { month: 'long', day: 'numeric' })}
            <span className="ml-2 text-lg font-semibold text-white/40 sm:text-xl">{et(booking.slotStart, { year: 'numeric' })}</span>
          </p>
          <p className={`mt-2 text-base font-medium ${inactive ? 'text-white/45' : 'text-white/85'}`}>{t('manage.time', { time })}</p>

          {booking.status === 'booked' && !past && (
            <div className="mt-5 border-t border-white/10 pt-5">
              {booking.meetUrl ? (
                <>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-white/50">{t('manage.meetLabel')}</p>
                  <a href={booking.meetUrl} target="_blank" rel="noopener noreferrer" className="mt-1 block break-all text-sm text-brand underline-offset-2 hover:underline">
                    {booking.meetUrl.replace(/^https?:\/\//, '')}
                  </a>
                  <a
                    href={booking.meetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-emerald-500/25 transition hover:bg-emerald-400 sm:w-auto"
                  >
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
                      <path d="M4 7a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v2.5l3.6-2.7A.9.9 0 0 1 21 7.5v9a.9.9 0 0 1-1.4.7L16 14.5V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7Z" />
                    </svg>
                    {t('manage.joinMeet')}
                  </a>
                  <p className="mt-3 text-xs leading-relaxed text-white/55">{t('manage.confirmedNote')}</p>
                </>
              ) : (
                <p className="text-sm text-white/70">{t('manage.meetLater')}</p>
              )}
            </div>
          )}
          {booking.status === 'requested' && !past && (
            <p className="mt-5 border-t border-white/10 pt-5 text-sm leading-relaxed text-white/70">{t('manage.requestedNote')}</p>
          )}
          {booking.status === 'declined' && <p className="mt-5 border-t border-white/10 pt-5 text-sm leading-relaxed text-white/80">{t('manage.declinedState')}</p>}
          {booking.status === 'cancelled' && <p className="mt-5 border-t border-white/10 pt-5 text-sm text-white/70">{t('manage.cancelledState')}</p>}
          {past && (booking.status === 'booked' || booking.status === 'requested') && (
            <p className="mt-5 border-t border-white/10 pt-5 text-sm text-white/60">{t('manage.pastState')}</p>
          )}
        </div>
      </div>
    </div>
  )
}

/**
 * /applicants/manage?token=… — the link in every applicant email: see the status (requested / confirmed / declined /
 * cancelled), join Meet, change the time (a new request) or cancel; after a decline or cancel, pick a new time.
 */
export function ApplicantManageScreen({ token: initialToken }: { token: string }) {
  const t = useT('applicants')
  const router = useRouter()
  const errorText = useErrorText()
  // useErrorText returns a new function every render: callbacks read it through a ref so the load effect runs once
  const errorTextRef = useRef(errorText)
  useEffect(() => {
    errorTextRef.current = errorText
  })
  const [token, setToken] = useState(initialToken)
  const [booking, setBooking] = useState<Booking | null>(null)
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'invalid' | 'failed'>(initialToken ? 'loading' : 'invalid')
  const [mode, setMode] = useState<Mode>('view')
  const [slots, setSlots] = useState<Slot[] | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const fetchBooking = useCallback(async (value: string) => {
    const res = await fetch(`/api/applicants/manage?token=${encodeURIComponent(value)}`, { cache: 'no-store' })
    const data = (await res.json().catch(() => ({}))) as { booking?: Booking; code?: string }
    // Only a 404 means a bad link; rate limits / server errors are shown as such
    if (!res.ok && res.status !== 404) throw new Error(data.code || 'generic')
    return res.ok && data.booking ? data.booking : null
  }, [])

  const openPicker = useCallback(async () => {
    setMode('pick')
    setError(null)
    setSelected(null)
    setSlots(null)
    try {
      const res = await fetch('/api/applicants/slots', { cache: 'no-store' })
      const data = (await res.json().catch(() => ({}))) as { slots?: Slot[]; code?: string }
      if (!res.ok) setError(errorTextRef.current(data.code))
      setSlots(data.slots || [])
    } catch {
      setError(errorTextRef.current(undefined))
      setSlots([])
    }
  }, [])

  const reload = useCallback(
    async (value: string) => {
      try {
        const next = await fetchBooking(value)
        if (next) setBooking(next)
      } catch {
        // keep what is shown
      }
    },
    [fetchBooking],
  )

  useEffect(() => {
    let active = true
    if (!initialToken) return
    fetchBooking(initialToken)
      .then((next) => {
        if (!active) return
        if (!next) return setLoadState('invalid')
        setBooking(next)
        setLoadState('ready')
        // "Pick another time" from the decline email lands straight on the picker
        if (next.status === 'declined' && next.canRebook) void openPicker()
      })
      .catch((e: Error) => {
        if (!active) return
        setError(errorTextRef.current(e.message))
        setLoadState('failed')
      })
    return () => {
      active = false
    }
  }, [initialToken, fetchBooking, openPicker])

  const cancel = async () => {
    setBusy(true)
    setError(null)
    const res = await postJson('/api/applicants/manage', { token, action: 'cancel' })
    setBusy(false)
    if (!res.ok) return setError(errorText(res.data.code))
    // Show the cancelled state at once (a slow or rate-limited reload used to leave "Confirmed" + Change time on screen)
    setBooking((prev) => (prev ? { ...prev, status: 'cancelled', meetUrl: null, canChange: false, canRebook: false } : prev))
    setSuccess(t('manage.cancelled'))
    setMode('view')
  }

  const submitTime = async () => {
    if (!selected || !booking) return
    const rebook = !(booking.status === 'requested' || booking.status === 'booked')
    setBusy(true)
    setError(null)
    const res = await postJson<{ slotStart?: string; token?: string }>('/api/applicants/manage', {
      token,
      action: rebook ? 'rebook' : 'reschedule',
      slotStart: selected,
    })
    setBusy(false)
    if (!res.ok) {
      setError(errorText(res.data.code))
      if (res.data.code === 'SLOT_TAKEN' || res.data.code === 'SLOT_UNAVAILABLE') void openPicker()
      return
    }
    const time = formatSlotEt(res.data.slotStart || selected)
    setSuccess(rebook ? t('manage.rebooked', { time }) : t('manage.rescheduled', { time }))
    setMode('view')
    // A new request has its own link: switch to it (the URL too, so a refresh shows the new request)
    const nextToken = res.data.token || token
    if (nextToken !== token) {
      setToken(nextToken)
      router.replace(`/applicants/manage?token=${encodeURIComponent(nextToken)}`, { scroll: false })
    }
    void reload(nextToken)
  }

  const past = booking?.past ?? false
  const active = booking?.status === 'requested' || booking?.status === 'booked'

  return (
    <ApplicantsShell eyebrow={t('manage.eyebrow')} title={t('manage.title')}>
      {loadState === 'loading' && <Spinner label={t('manage.loading')} />}
      {loadState === 'invalid' && <Alert tone="error">{t('manage.invalid')}</Alert>}
      {loadState === 'failed' && <Alert tone="error">{error || t('errors.generic')}</Alert>}
      {loadState === 'ready' && booking && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <StatusPill status={booking.status} />
            {booking.fullName && <p className="truncate text-sm text-white/60">{booking.fullName}</p>}
          </div>

          {success && <Alert tone="success">{success}</Alert>}

          <BookingCard booking={booking} past={past} />

          {error && <Alert tone="error">{error}</Alert>}

          {mode === 'view' && active && booking.canChange && (
            <div className="space-y-3 pt-1">
              <button type="button" className={primaryButtonClass} onClick={openPicker}>
                {t('manage.changeTime')}
              </button>
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => setMode('confirmCancel')}
                  className="cursor-pointer rounded-md px-3 py-2 text-sm font-medium text-white/55 underline-offset-4 transition hover:text-red-300 hover:underline"
                >
                  {t('manage.cancel')}
                </button>
              </div>
            </div>
          )}

          {/* After a decline the applicant picks another time; a cancelled interview just says so */}
          {mode === 'view' && booking.status === 'declined' && booking.canRebook && (
            <button type="button" className={primaryButtonClass} onClick={openPicker}>
              {t('manage.pickNew')}
            </button>
          )}

          {mode === 'confirmCancel' && (
            <div className="space-y-3 rounded-xl border border-red-500/40 bg-red-500/10 p-4">
              <p className="text-sm text-white">{t('manage.cancelConfirm')}</p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  disabled={busy}
                  onClick={cancel}
                  className="min-h-[44px] flex-1 cursor-pointer rounded-lg bg-red-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-600 disabled:opacity-60"
                >
                  {busy ? t('manage.cancelling') : t('manage.cancelYes')}
                </button>
                <button type="button" disabled={busy} onClick={() => setMode('view')} className={`${ghostButtonClass} min-h-[44px] flex-1`}>
                  {t('manage.keep')}
                </button>
              </div>
            </div>
          )}

          {mode === 'pick' && (
            <div className="space-y-4 rounded-2xl border border-white/10 bg-black/10 p-4 sm:p-5">
              <div>
                <h2 className="text-base font-semibold text-white">{active ? t('manage.changeTime') : t('manage.pickNew')}</h2>
                <p className="mt-1 text-sm text-white/60">{active ? t('manage.changeHint') : t('manage.pickNewHint')}</p>
                <p className="mt-1 text-xs text-white/45">{t('book.subtitle')}</p>
              </div>
              {slots === null ? (
                <Spinner label={t('book.loading')} />
              ) : slots.length === 0 ? (
                <Alert tone="info">{t('book.noSlots')}</Alert>
              ) : (
                <SlotPicker slots={slots} selected={selected} onSelect={setSelected} disabled={busy} />
              )}
              <div className="flex flex-col gap-2 sm:flex-row">
                <button type="button" disabled={!selected || busy} onClick={submitTime} className={`${primaryButtonClass} sm:flex-1`}>
                  {busy ? t('manage.rescheduling') : t('manage.rescheduleConfirm')}
                </button>
                {active && (
                  <button type="button" disabled={busy} onClick={() => setMode('view')} className={`${ghostButtonClass} sm:flex-1`}>
                    {t('manage.keepCurrent')}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </ApplicantsShell>
  )
}
