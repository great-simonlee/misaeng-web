'use client'

import { usePathname, useRouter } from 'next/navigation'
import { useState } from 'react'

import { BottomSheet } from '@components'
import { useAuth } from '@hooks/useAuth'
import { useCity } from '@hooks/useCity'
import { useToast } from '@hooks/useToast'
import { cityLoginPath } from '@lib/constants/cities'
import { useT } from '@lib/i18n/client'
import { cn } from '@lib'

/** Same reasons, order and wording as the app's report sheet (app.agent.report.*). */
const REASONS = ['scam', 'wrong_info', 'unavailable', 'discrimination', 'fee', 'other'] as const
type Reason = (typeof REASONS)[number]
const NOTE_MAX = 500

/**
 * "매물 신고" on an agent listing (Misaeng, owner 11-28): signed out → the login page (back here after), signed in →
 * a sheet with the reasons + an optional note → POST /api/agents/listings/{id}/report. Staff review it in the ERP.
 */
export function HousingReportListing({ agentListingId }: { agentListingId: string }) {
  const t = useT('housing')
  const toast = useToast()
  const router = useRouter()
  const pathname = usePathname()
  const city = useCity()
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState<Reason | null>(null)
  const [note, setNote] = useState('')
  const [sending, setSending] = useState(false)

  function start() {
    if (!user) {
      router.push(cityLoginPath(city, pathname || undefined))
      return
    }
    setOpen(true)
  }

  function reset() {
    setOpen(false)
    setReason(null)
    setNote('')
  }

  function close() {
    if (!sending) reset()
  }

  async function submit() {
    if (!reason || sending) return
    setSending(true)
    try {
      const res = await fetch(`/api/agents/listings/${encodeURIComponent(agentListingId)}/report`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason, note: note.trim() || null }),
      })
      const data = (await res.json().catch(() => null)) as { already?: boolean; error?: string; code?: string } | null
      if (res.status === 401) {
        router.push(cityLoginPath(city, pathname || undefined))
        return
      }
      if (!res.ok) {
        toast.error(data?.error || t('report.failed'))
        return
      }
      toast.success(data?.already ? t('report.already') : t('report.sent'))
      reset()
    } catch {
      toast.error(t('report.failed'))
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      <button
        type='button'
        onClick={start}
        className='inline-flex items-center gap-1 text-[11px] font-medium text-[var(--muted-foreground)] underline-offset-2 hover:text-[var(--foreground)] hover:underline'
      >
        <svg viewBox='0 0 24 24' aria-hidden className='size-3.5' fill='none' stroke='currentColor' strokeWidth={2} strokeLinecap='round' strokeLinejoin='round'>
          <path d='M4 22V4' />
          <path d='M4 4h12l-2 4 2 4H4' />
        </svg>
        {t('report.button')}
      </button>

      <BottomSheet
        open={open}
        onClose={close}
        title={t('report.title')}
        footer={
          <div className='px-5 pt-3'>
            <button
              type='button'
              onClick={submit}
              disabled={!reason || sending}
              className='inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[var(--brand)] px-5 text-sm font-semibold text-white transition hover:bg-[var(--brand-hover)] disabled:opacity-50'
            >
              {sending ? (
                <span aria-hidden className='size-4 animate-spin rounded-full border-2 border-white border-t-transparent' />
              ) : null}
              {t('report.submit')}
            </button>
          </div>
        }
      >
        <div className='px-3 pb-2'>
          <ul className='space-y-1.5' role='radiogroup' aria-label={t('report.title')}>
            {REASONS.map((id) => (
              <li key={id}>
                <button
                  type='button'
                  role='radio'
                  aria-checked={reason === id}
                  onClick={() => setReason(id)}
                  className={cn(
                    'flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition',
                    reason === id
                      ? 'border-[var(--brand)] bg-[var(--brand-soft)] font-semibold text-[var(--foreground)]'
                      : 'border-black/[0.08] text-[var(--foreground)] hover:bg-black/[0.02]',
                  )}
                >
                  {t(`report.reasons.${id}`)}
                  {reason === id ? (
                    <span aria-hidden className='size-2 rounded-full bg-[var(--brand)]' />
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
          <label className='mt-4 block text-xs font-medium text-[var(--muted-foreground)]' htmlFor='housing-report-note'>
            {t('report.noteLabel')}
          </label>
          <textarea
            id='housing-report-note'
            value={note}
            maxLength={NOTE_MAX}
            onChange={(event) => setNote(event.target.value.slice(0, NOTE_MAX))}
            rows={3}
            placeholder={t('report.notePlaceholder')}
            className='mt-1.5 w-full resize-none rounded-xl border border-black/[0.1] px-3 py-2 text-sm outline-none focus:border-[var(--brand)]'
          />
          <p className='mt-1 text-right text-[11px] text-[var(--muted)]'>
            {note.length}/{NOTE_MAX}
          </p>
        </div>
      </BottomSheet>
    </>
  )
}
