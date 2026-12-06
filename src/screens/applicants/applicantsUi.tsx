'use client'

import { useMemo, useState, type ReactNode } from 'react'

import { formatSlotEt, INTERVIEW_TIME_ZONE, slotDayKey } from '@lib/applicants/slots'
import { useT } from '@lib/i18n/client'

/** Shared look for /applicants and /applicants/manage (same dark hero + glass card as /contact). */

export type Slot = { start: string; available: boolean }

export const inputClass =
  'mt-1.5 w-full min-h-[48px] rounded-lg border border-white/15 bg-white/5 px-4 py-3 text-base text-white outline-none placeholder:text-white/35 transition focus:border-brand/60 focus:bg-white/10 focus:ring-2 focus:ring-brand/20'
export const labelClass = 'block text-[11px] font-semibold uppercase tracking-wider text-white/50'
export const primaryButtonClass =
  'animate-shimmer w-full min-h-[48px] cursor-pointer rounded-lg px-6 py-3.5 text-base font-semibold text-white shadow-lg shadow-brand/25 transition duration-300 hover:shadow-brand/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-[#1e293b] disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm'
export const ghostButtonClass =
  'cursor-pointer rounded-lg border border-white/20 bg-white/5 px-4 py-2.5 text-sm font-medium text-white/85 transition hover:border-white/35 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50'

export function ApplicantsShell({ eyebrow, title, intro, children }: { eyebrow: string; title: string; intro?: string; children: ReactNode }) {
  const t = useT('applicants')
  return (
    <div className="min-h-screen min-w-0 overflow-x-hidden bg-[var(--background)]">
      <section
        className="relative min-h-screen overflow-hidden py-6 sm:py-8 lg:py-10"
        style={{ background: 'linear-gradient(165deg, #0f172a 0%, #1e293b 50%, #0f172a 100%)' }}
      >
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_-20%,rgb(var(--brand-rgb)/0.15),transparent_50%)]" aria-hidden />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.02)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.02)_1px,transparent_1px)] bg-[size:4rem_4rem]" aria-hidden />
        <div className="relative mx-auto max-w-2xl min-w-0 px-4 sm:px-6 lg:px-8">
          <p className="text-center text-[10px] font-semibold uppercase tracking-[0.25em] text-brand sm:tracking-[0.3em]">{eyebrow}</p>
          <h1 className="mt-3 text-center text-2xl font-bold leading-tight tracking-tight text-white sm:mt-4 sm:text-3xl lg:text-[2.75rem]">{title}</h1>
          {intro && <p className="mx-auto mt-3 max-w-md text-center text-sm leading-relaxed text-white/70 sm:mt-4 sm:text-base">{intro}</p>}
          <div className="relative mt-8 overflow-hidden rounded-2xl border border-white/15 bg-white/[0.07] shadow-2xl shadow-black/30 backdrop-blur-xl sm:mt-10">
            <div className="p-5 sm:p-8">{children}</div>
          </div>
          <p className="mt-6 text-center text-xs text-white/40">
            {t('footer.help')}{' '}
            <a href="mailto:info@misaeng.com" className="text-white/70 underline hover:text-brand">
              info@misaeng.com
            </a>
          </p>
        </div>
      </section>
      <section className="border-t border-[var(--border)] bg-[var(--surface)] py-10 sm:py-12">
        <div className="mx-auto max-w-7xl px-4 text-center sm:px-6 lg:px-8">
          <p className="text-sm font-medium text-[var(--muted-foreground)] sm:text-base">{t('footer.tagline')}</p>
        </div>
      </section>
    </div>
  )
}

export function Alert({ tone, children }: { tone: 'error' | 'success' | 'info'; children: ReactNode }) {
  const styles =
    tone === 'error'
      ? 'border-red-500/60 bg-red-500/15 text-red-300'
      : tone === 'success'
        ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
        : 'border-white/20 bg-white/5 text-white/80'
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-sm font-medium ${styles}`}>
      {children}
    </div>
  )
}

export function Spinner({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-10 text-sm text-white/60" role="status">
      <span className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-brand" aria-hidden />
      {label}
    </div>
  )
}

/** Error code from an API response → translated text */
export function useErrorText() {
  const t = useT('applicants')
  return (code: string | undefined) => {
    const key = `errors.${code || 'generic'}`
    const text = t(key)
    return text === `applicants.${key}` || text === key ? t('errors.generic') : text
  }
}

export async function postJson<T>(url: string, body: unknown): Promise<{ ok: boolean; status: number; data: T & { code?: string; error?: string } }> {
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const data = (await res.json().catch(() => ({}))) as T & { code?: string; error?: string }
    return { ok: res.ok, status: res.status, data }
  } catch {
    return { ok: false, status: 0, data: { code: 'generic' } as T & { code?: string } }
  }
}

const dayLabel = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { timeZone: INTERVIEW_TIME_ZONE, weekday: 'short', month: 'short', day: 'numeric' })
const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { timeZone: INTERVIEW_TIME_ZONE, hour: 'numeric', minute: '2-digit' })

/** Monday (ET date key) of the week a slot is in */
function weekKey(iso: string) {
  const [y, m, d] = slotDayKey(iso).split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d, 12))
  const back = (date.getUTCDay() + 6) % 7
  date.setUTCDate(date.getUTCDate() - back)
  return date.toISOString().slice(0, 10)
}

/** Day first, then time: a week of day cards (Mon–Fri, with how many times are open), then that day's times. */
export function SlotPicker({ slots, selected, onSelect, disabled }: { slots: Slot[]; selected: string | null; onSelect: (start: string) => void; disabled?: boolean }) {
  const t = useT('applicants')
  const weeks = useMemo(() => {
    const map = new Map<string, Map<string, Slot[]>>()
    for (const slot of slots) {
      const wk = weekKey(slot.start)
      const day = slotDayKey(slot.start)
      if (!map.has(wk)) map.set(wk, new Map())
      const days = map.get(wk)!
      if (!days.has(day)) days.set(day, [])
      days.get(day)!.push(slot)
    }
    return [...map.entries()].map(([key, days]) => ({ key, days: [...days.entries()].map(([day, list]) => ({ day, list })) }))
  }, [slots])
  const [index, setIndex] = useState(() => {
    const first = weeks.findIndex((w) => w.days.some((d) => d.list.some((s) => s.available)))
    return first < 0 ? 0 : first
  })
  const week = weeks[Math.min(index, weeks.length - 1)]
  const [day, setDay] = useState<string | null>(() => {
    const open = week?.days.find((d) => d.list.some((s) => s.available))
    return open?.day ?? null
  })
  if (!week) return <Alert tone="info">{t('book.noSlots')}</Alert>
  const weekDate = new Date(`${week.key}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' })
  const anyOpen = week.days.some((d) => d.list.some((s) => s.available))
  const dayList = week.days.find((d) => d.day === day)?.list ?? null

  function goWeek(next: number) {
    setIndex(next)
    const open = weeks[next]?.days.find((d) => d.list.some((s) => s.available))
    setDay(open?.day ?? null)
  }

  return (
    <div>
      <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-white/60">{t('book.pickDate')}</p>
      <div className="flex items-center justify-between gap-2">
        <button type="button" className={ghostButtonClass} onClick={() => goWeek(Math.max(0, index - 1))} disabled={index === 0} aria-label={t('book.prevWeek')}>
          ←
        </button>
        <p className="text-sm font-semibold text-white">{t('book.weekOf', { date: weekDate })}</p>
        <button
          type="button"
          className={ghostButtonClass}
          onClick={() => goWeek(Math.min(weeks.length - 1, index + 1))}
          disabled={index >= weeks.length - 1}
          aria-label={t('book.nextWeek')}
        >
          →
        </button>
      </div>
      {!anyOpen && <p className="mt-3 text-center text-xs text-white/50">{t('book.noSlotsThisWeek')}</p>}
      <div className="mt-4 grid grid-cols-5 gap-2">
        {week.days.map(({ day: key, list }) => {
          const open = list.filter((s) => s.available).length
          const isDay = key === day
          const date = new Date(list[0].start)
          return (
            <button
              key={key}
              type="button"
              disabled={open === 0 || disabled}
              onClick={() => setDay(key)}
              aria-pressed={isDay}
              className={`flex min-w-0 flex-col items-center rounded-xl border px-1 py-3 transition ${
                isDay
                  ? 'border-brand bg-brand/15 text-white shadow-lg shadow-brand/20'
                  : open > 0
                    ? 'cursor-pointer border-white/15 bg-white/5 text-white hover:border-brand/60 hover:bg-white/10'
                    : 'cursor-not-allowed border-white/5 bg-transparent text-white/25'
              }`}
            >
              <span className="text-[11px] font-semibold uppercase tracking-wider text-white/60">
                {date.toLocaleDateString('en-US', { timeZone: INTERVIEW_TIME_ZONE, weekday: 'short' })}
              </span>
              <span className="mt-0.5 text-2xl font-bold leading-none">
                {date.toLocaleDateString('en-US', { timeZone: INTERVIEW_TIME_ZONE, day: 'numeric' })}
              </span>
              <span className="mt-0.5 text-[11px] text-white/50">
                {date.toLocaleDateString('en-US', { timeZone: INTERVIEW_TIME_ZONE, month: 'short' })}
              </span>
              <span className={`mt-2 truncate text-[10px] font-semibold ${open > 0 ? (isDay ? 'text-brand' : 'text-emerald-300/80') : 'text-white/30'}`}>
                {open > 0 ? t('book.openCount', { count: open }) : t('book.full')}
              </span>
            </button>
          )
        })}
      </div>

      <p className="mb-3 mt-6 text-xs font-semibold uppercase tracking-wider text-white/60">
        {t('book.pickTime')}
        {dayList && <span className="ml-2 normal-case tracking-normal text-white/50">· {dayLabel(dayList[0].start)}</span>}
      </p>
      {dayList ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {dayList.map((slot) => {
            const isSelected = selected === slot.start
            return (
              <button
                key={slot.start}
                type="button"
                disabled={!slot.available || disabled}
                onClick={() => onSelect(slot.start)}
                aria-pressed={isSelected}
                className={`min-h-[44px] rounded-lg border px-2 py-2.5 text-sm font-medium transition ${
                  isSelected
                    ? 'border-brand bg-brand text-white shadow-lg shadow-brand/30'
                    : slot.available
                      ? 'cursor-pointer border-white/20 bg-white/5 text-white hover:border-brand/60 hover:bg-white/10'
                      : 'cursor-not-allowed border-white/5 bg-transparent text-white/25 line-through'
                }`}
              >
                {timeLabel(slot.start)}
              </button>
            )
          })}
        </div>
      ) : (
        <p className="rounded-lg border border-dashed border-white/10 px-3 py-4 text-center text-sm text-white/50">{t('book.pickDateFirst')}</p>
      )}
      {selected && <p className="mt-4 text-center text-sm text-white/80">{t('book.selected', { time: formatSlotEt(selected) })}</p>}
    </div>
  )
}
