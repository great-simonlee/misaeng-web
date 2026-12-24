'use client'

import Link from 'next/link'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import { BottomSheet, LoadingSpinner } from '@components'
import { useAuth } from '@hooks/useAuth'
import { useCity, useCityPath } from '@hooks/useCity'
import { cityLoginPath } from '@lib/constants/cities'
import { useLocale, useT } from '@lib/i18n/client'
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

/** "🇰🇷 한국 · 여성" (the card leaves the flag out: it is already in the avatar circle) */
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
  const locale = useLocale()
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
      maxHeightClassName='max-h-[min(86dvh,720px)]'
      footer={
        user && selected ? (
          <button
            type='button'
            onClick={() => onInquire(selected)}
            className='inline-flex min-h-[50px] w-full items-center justify-center rounded-full bg-[var(--brand)] px-5 text-[15px] font-semibold text-white shadow-[0_8px_20px_rgb(var(--brand-rgb)/0.22)] touch-manipulation transition hover:bg-[var(--brand-hover)]'
          >
            {t('waitingRoommates.cta')}
          </button>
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
        <div className='pb-1'>
          <p className='mb-3 text-[13px] text-[var(--muted)]'>{t('waitingRoommates.subtitle')}</p>
          <div className='space-y-2.5'>
            {roommates.map((roommate) => (
              <WaitingRoommateCard
                key={roommate.id}
                roommate={roommate}
                selected={selected?.id === roommate.id}
                selectable={roommates.length > 1}
                onSelect={() => setSelectedId(roommate.id)}
                t={t}
                locale={locale}
              />
            ))}
          </div>
        </div>
      )}
    </BottomSheet>
  )
}

function WaitingRoommateCard({
  roommate,
  selected,
  selectable,
  onSelect,
  t,
  locale,
}: {
  roommate: WaitingRoommate
  selected: boolean
  selectable: boolean
  onSelect: () => void
  t: Translate
  locale: string
}) {
  const headline = waitingRoommateHeadline(roommate, t, locale, false)
  const affiliation = waitingRoommateAffiliation(roommate, t)
  const room = roomLabel(roommate.roomType, t)
  const introRef = useRef<HTMLParagraphElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [clamped, setClamped] = useState(false)

  // 긴 소개는 5줄에서 접고 "더보기" (owner 2026-12-23)
  useLayoutEffect(() => {
    const el = introRef.current
    if (!el || expanded) return
    setClamped(el.scrollHeight > el.clientHeight + 1)
  }, [roommate.intro, expanded])

  return (
    <div
      role={selectable ? 'radio' : undefined}
      aria-checked={selectable ? selected : undefined}
      tabIndex={selectable ? 0 : undefined}
      onClick={selectable ? onSelect : undefined}
      onKeyDown={selectable ? (event) => (event.key === 'Enter' || event.key === ' ') && onSelect() : undefined}
      className={cn(
        'rounded-2xl bg-[#fafbfc] px-4 py-3.5 ring-1 transition',
        selectable && 'cursor-pointer',
        selectable && selected ? 'ring-[1.5px] ring-[var(--brand)]' : 'ring-black/[0.05]',
      )}
    >
      <div className='flex items-start gap-3'>
        <span className='mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full bg-[rgb(var(--brand-rgb)/0.1)] text-[20px]' aria-hidden>
          {countryFlag(roommate.country) || '🙂'}
        </span>
        <div className='min-w-0 flex-1'>
          {headline ? <p className='text-[15px] font-semibold tracking-tight text-[var(--foreground)]'>{headline}</p> : null}
          {affiliation ? <p className='mt-0.5 text-[13px] font-medium text-[var(--muted-foreground)]'>{affiliation}</p> : null}
          {room ? (
            <span className='mt-2 inline-flex items-center rounded-full bg-white px-2.5 py-1 text-[12px] font-semibold text-[var(--foreground)] ring-1 ring-black/[0.06]'>
              {t('waitingRoommates.wantsRoom', { room })}
            </span>
          ) : null}
        </div>
      </div>
      {roommate.intro ? (
        <div className='mt-3'>
          <p
            ref={introRef}
            className={cn('whitespace-pre-line text-[14px] leading-relaxed text-[var(--foreground)]', !expanded && 'line-clamp-5')}
          >
            {roommate.intro}
          </p>
          <div className='mt-1 flex items-center gap-2'>
            {clamped || expanded ? (
              <button
                type='button'
                onClick={(event) => {
                  event.stopPropagation()
                  setExpanded((value) => !value)
                }}
                className='text-[13px] font-semibold text-[var(--muted-foreground)] underline-offset-2 hover:underline'
              >
                {expanded ? t('waitingRoommates.less') : t('waitingRoommates.more')}
              </button>
            ) : null}
            {roommate.translated ? <span className='text-[11px] text-[var(--muted)]'>{t('waitingRoommates.translated')}</span> : null}
          </div>
        </div>
      ) : (
        <p className='mt-3 text-[13px] text-[var(--muted)]'>{t('waitingRoommates.noIntro')}</p>
      )}
    </div>
  )
}
