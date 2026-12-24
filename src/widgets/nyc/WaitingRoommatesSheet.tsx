'use client'

import Link from 'next/link'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import { BottomSheet, LoadingSpinner } from '@components'
import { useAuth } from '@hooks/useAuth'
import { useCity, useCityPath } from '@hooks/useCity'
import { cityLoginPath } from '@lib/constants/cities'
import { useT } from '@lib/i18n/client'
import type { Translate } from '@lib/i18n/translate'
import type { WaitingRoommate } from '@lib/housing/waitingRoommates'
import { cn } from '@lib'

/** 🇰🇷 from "KR" (regional indicator letters) */
export function countryFlag(code: string | null): string {
  if (!code || !/^[A-Z]{2}$/.test(code)) return ''
  return String.fromCodePoint(...[...code].map((letter) => 0x1f1e6 + letter.charCodeAt(0) - 65))
}

/** The country's name in the member's language (Intl, never a hardcoded list) */
export function countryName(code: string | null, locale: string): string {
  if (!code) return ''
  try {
    return new Intl.DisplayNames([locale], { type: 'region' }).of(code) ?? code
  } catch {
    return code
  }
}

const KNOWN_FIELDS = new Set(['tech', 'finance', 'consulting', 'healthcare', 'design', 'marketing', 'engineering', 'education', 'other'])
const KNOWN_ROOMS = new Set(['master-w-bath', 'master-wo-bath', 'regular-bedroom', 'flexroom', 'entire', 'studio', 'other'])

/** "학생 · NYU" / "직장인 · 테크" */
export function waitingRoommateAffiliation(roommate: WaitingRoommate, t: Translate): string {
  if (roommate.type === 'student') return [t('waitingRoommates.student'), roommate.school].filter(Boolean).join(' · ')
  if (roommate.type === 'professional') {
    const key = roommate.field?.trim().toLowerCase() ?? ''
    const field = KNOWN_FIELDS.has(key) ? t(`waitingRoommates.fields.${key}`) : roommate.field
    return [t('waitingRoommates.professional'), field].filter(Boolean).join(' · ')
  }
  return ''
}

/** "🇰🇷 한국 · 여성" (the 문의하기 message) */
export function waitingRoommateHeadline(roommate: WaitingRoommate, t: Translate, locale: string, withFlag = true): string {
  const name = roommate.country ? countryName(roommate.country, locale) : ''
  const country = name && withFlag ? `${countryFlag(roommate.country)} ${name}` : name
  const gender = roommate.gender ? t(`waitingRoommates.${roommate.gender}`) : ''
  return [country, gender].filter(Boolean).join(' · ')
}

function roomLabel(type: string | null, t: Translate): string {
  if (!type) return ''
  return KNOWN_ROOMS.has(type) ? t(`roomTypes.${type}`) : type
}

/**
 * 대기 중인 룸메이트 (owner 2026-12-23): one card per waiting roommate, intro in the member's language. Signed-in members
 * only — logged out, the sheet shows the count and a login button. Pick a card, then "이 룸메이트와 함께 살고 싶어요".
 */
export function WaitingRoommatesSheet({
  open,
  onClose,
  listingId,
  count,
  onInquire,
}: {
  open: boolean
  onClose: () => void
  listingId: string
  count: number
  onInquire: (roommate: WaitingRoommate) => void
}) {
  const t = useT('housing')
  const { user } = useAuth()
  const city = useCity()
  const href = useCityPath()
  const [state, setState] = useState<{ key: string; roommates: WaitingRoommate[] | null; failed: boolean } | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const key = `${listingId}:${user?.uid ?? ''}:${attempt}`
  const loaded = state?.key === key ? state : null

  useEffect(() => {
    if (!open || !user) return
    let cancelled = false
    void (async () => {
      try {
        const res = await fetch(`/api/housing/${encodeURIComponent(listingId)}/waiting-roommates`, { cache: 'no-store' })
        if (!res.ok) throw new Error(String(res.status))
        const data = (await res.json()) as { roommates?: WaitingRoommate[] }
        if (!cancelled) setState({ key, roommates: data.roommates ?? [], failed: false })
      } catch {
        if (!cancelled) setState({ key, roommates: null, failed: true })
      }
    })()
    return () => {
      cancelled = true
    }
  }, [open, user, listingId, key])

  const roommates = loaded?.roommates ?? []
  const selected = roommates.find((item) => item.id === selectedId) ?? roommates[0] ?? null
  const loginHref = cityLoginPath(city, href(`/housing/${listingId}`))

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={t('waitingRoommates.title')}
      subtitle={user && roommates.length > 0 ? t('waitingRoommates.subtitle') : undefined}
      // Hugs its content up to ≈78% of the screen; longer lists scroll between the title and the CTA
      maxHeightClassName='max-h-[78dvh]'
      footerEdge='fade'
      footer={
        user && selected ? (
          <div className='px-5 pt-2.5'>
            <button
              type='button'
              onClick={() => onInquire(selected)}
              className='inline-flex min-h-[50px] w-full items-center justify-center rounded-full bg-[var(--brand)] px-5 text-[15px] font-semibold text-white shadow-[0_8px_20px_rgb(var(--brand-rgb)/0.22)] touch-manipulation transition hover:bg-[var(--brand-hover)]'
            >
              {t('waitingRoommates.cta')}
            </button>
          </div>
        ) : null
      }
    >
      {!user ? (
        <div className='flex flex-col items-center px-2 pb-2 pt-4 text-center'>
          <span className='inline-flex items-center rounded-full bg-[rgb(var(--brand-rgb)/0.08)] px-3 py-1 text-[13px] font-semibold text-[var(--brand)]'>
            {t('waitingRoommates.row', { count })}
          </span>
          <p className='mt-4 text-[16px] font-bold tracking-tight text-[var(--foreground)]'>{t('waitingRoommates.loginTitle')}</p>
          <p className='mt-1.5 text-[13px] leading-relaxed text-[var(--muted)]'>{t('waitingRoommates.loginBody')}</p>
          <Link
            href={loginHref}
            className='mt-5 inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-[var(--brand)] px-5 text-[15px] font-semibold text-white touch-manipulation transition hover:bg-[var(--brand-hover)]'
          >
            {t('waitingRoommates.login')}
          </Link>
        </div>
      ) : !loaded ? (
        <div className='flex justify-center py-12'>
          <LoadingSpinner size='md' />
        </div>
      ) : loaded.failed ? (
        <div className='flex flex-col items-center gap-3 py-10 text-center'>
          <p className='text-[14px] text-[var(--muted)]'>{t('waitingRoommates.loadFailed')}</p>
          <button
            type='button'
            onClick={() => setAttempt((n) => n + 1)}
            className='rounded-full border border-black/[0.08] px-4 py-2 text-[13px] font-semibold text-[var(--foreground)]'
          >
            {t('waitingRoommates.retry')}
          </button>
        </div>
      ) : roommates.length === 0 ? (
        <p className='py-10 text-center text-[14px] text-[var(--muted)]'>{t('waitingRoommates.empty')}</p>
      ) : (
        <div className='-mb-3 px-3'>
          <div className='divide-y divide-[#eceef1]'>
            {roommates.map((roommate) => (
              <WaitingRoommateCard
                key={roommate.id}
                roommate={roommate}
                selected={selected?.id === roommate.id}
                selectable={roommates.length > 1}
                onSelect={() => setSelectedId(roommate.id)}
                t={t}
              />
            ))}
          </div>
        </div>
      )}
    </BottomSheet>
  )
}

/** Students: the school; professionals: the field (localized when known) */
function roommateTitle(roommate: WaitingRoommate, t: Translate): string {
  if (roommate.type === 'student') return roommate.school ?? ''
  if (roommate.type === 'professional') {
    const key = roommate.field?.trim().toLowerCase() ?? ''
    return (KNOWN_FIELDS.has(key) ? t(`waitingRoommates.fields.${key}`) : roommate.field) ?? ''
  }
  return ''
}

/** Row lines (owner 2026-12-23): "🇰🇷 학생 · 여성 · INFP" / "New York University · 희망 룸 Master w/ Bath" */
function roommateLines(roommate: WaitingRoommate, t: Translate): { heading: string; details: string } {
  const title = roommateTitle(roommate, t)
  const facts = [
    roommate.type ? t(`waitingRoommates.${roommate.type}`) : '',
    roommate.gender ? t(`waitingRoommates.${roommate.gender}`) : '',
    roommate.mbti ?? '',
  ].filter(Boolean).join(' · ')
  const room = roomLabel(roommate.roomType, t)
  return {
    heading: [countryFlag(roommate.country), facts || title].filter(Boolean).join(' '),
    details: [facts ? title : '', room ? `${t('waitingRoommates.wantedRoom')} ${room}` : ''].filter(Boolean).join(' · '),
  }
}

const graphemes = (text: string): string[] =>
  typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter().segment(text)].map((part) => part.segment) : [...text]

/**
 * The longest start of `text` that, followed by "… 더보기", fits in 2 lines of `probe` (a hidden copy of the intro);
 * null when the whole text fits.
 */
function foldIntro(probe: HTMLElement, text: string, more: string): string | null {
  const lineHeight = parseFloat(getComputedStyle(probe).lineHeight) || 22.5
  const max = lineHeight * 2 + 1
  const fits = (body: string, suffix: boolean) => {
    probe.textContent = body
    if (suffix) {
      // Same shape as what is drawn: "…" + no-break space + the "더보기" button (an inline-block, which can wrap on its
      // own), so the measured cut is never one that pushes "더보기" onto a 3rd line
      probe.append('…\u00A0')
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'font-semibold'
      button.textContent = more
      probe.append(button)
    }
    return probe.getBoundingClientRect().height <= max
  }
  if (fits(text, false)) return null
  const parts = graphemes(text)
  let low = 0
  let high = parts.length
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    if (fits(parts.slice(0, mid).join(''), true)) low = mid
    else high = mid - 1
  }
  return parts.slice(0, low).join('').trimEnd()
}

/** One roommate in the sheet's list (owner 2026-12-23: no avatar, no card box — rows split by hairlines). */
function WaitingRoommateCard({
  roommate,
  selected,
  selectable,
  onSelect,
  t,
}: {
  roommate: WaitingRoommate
  selected: boolean
  selectable: boolean
  onSelect: () => void
  t: Translate
}) {
  const { heading, details } = roommateLines(roommate, t)
  const probeRef = useRef<HTMLParagraphElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [cut, setCut] = useState<string | null>(null)
  const more = t('waitingRoommates.more')
  // Folded: line breaks become spaces so the 2 lines end mid-sentence with one "…" (not "해요.…")
  const flat = roommate.intro.replace(/\s*\n+\s*/g, ' ')

  // 2줄이 넘으면 글자 단위로 잘라 둘째 줄 끝에 "… 더보기" (owner 2026-12-23)
  useLayoutEffect(() => {
    const probe = probeRef.current
    if (!probe || !flat) return
    const measure = () => setCut(foldIntro(probe, flat, more))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(probe.parentElement ?? probe)
    return () => observer.disconnect()
  }, [flat, more])

  const toggle = (open: boolean) => (event: React.MouseEvent) => {
    event.stopPropagation()
    setExpanded(open)
  }
  const introClass = 'text-[15px] leading-[1.5] text-[rgb(15_23_42/0.85)]'

  return (
    <div
      role={selectable ? 'radio' : undefined}
      aria-checked={selectable ? selected : undefined}
      tabIndex={selectable ? 0 : undefined}
      onClick={selectable ? onSelect : undefined}
      onKeyDown={selectable ? (event) => (event.key === 'Enter' || event.key === ' ') && onSelect() : undefined}
      className={cn('py-4 outline-none', selectable && 'cursor-pointer')}
    >
      <div className='flex items-center gap-2'>
        <p className='min-w-0 flex-1 truncate text-[17px] font-semibold tracking-tight text-[var(--foreground)]'>{heading}</p>
        {selectable ? (
          <span
            aria-hidden
            className={cn(
              'flex size-5 shrink-0 items-center justify-center rounded-full transition',
              selected ? 'bg-[var(--brand)]' : 'ring-[1.5px] ring-inset ring-[#e2e8f0]',
            )}
          >
            {selected ? (
              <svg viewBox='0 0 12 12' className='size-3 text-white' fill='none' stroke='currentColor' strokeWidth={2} strokeLinecap='round' strokeLinejoin='round'>
                <path d='M2.5 6.2 5 8.5l4.5-5' />
              </svg>
            ) : null}
          </span>
        ) : null}
      </div>
      {details ? <p className='mt-1 text-[13px] text-[var(--muted)]'>{details}</p> : null}
      {roommate.intro ? (
        <div className='relative mt-2.5'>
          {/* hidden copy at the same width, for measuring the 2-line cut */}
          <p ref={probeRef} aria-hidden className={cn(introClass, 'pointer-events-none invisible absolute inset-x-0 top-0')} />
          {expanded ? (
            <p className={cn('whitespace-pre-line', introClass)}>
              {roommate.intro}{' '}
              <button type='button' onClick={toggle(false)} className='ml-1 font-semibold text-[var(--brand)]'>
                {t('waitingRoommates.less')}
              </button>
            </p>
          ) : cut !== null ? (
            <p className={introClass}>
              {cut}…{'\u00A0'}
              <button type='button' onClick={toggle(true)} className='font-semibold text-[var(--brand)]'>
                {more}
              </button>
            </p>
          ) : (
            <p className={introClass}>{flat}</p>
          )}
          {roommate.translated ? <p className='mt-1.5 text-[11px] text-[var(--muted)]'>{t('waitingRoommates.translated')}</p> : null}
        </div>
      ) : (
        <p className='mt-2.5 text-[14px] text-[var(--muted)]'>{t('waitingRoommates.noIntro')}</p>
      )}
    </div>
  )
}
