'use client'

import { useState, type ReactNode } from 'react'

import { cn } from '@lib'
import { MISAENG_DESIGN } from '@lib/brand/design'
import { htmlToPlainText } from '@lib/community/html'
import { formatReviewShortDate } from '@lib/community/reviewPeriod'
import { useT } from '@lib/i18n/client'
import { CommunityRichBody } from '@widgets/nyc/CommunityRichBody'

/** One fact of a step, for Misaeng's rail (owner 12-04, same as the app) */
export type TimelineStepField = {
  key: string
  label: string
  value: string
  /** label colour (TIMELINE_FIELD_COLORS) */
  color: string
  /**
   * round: a short value goes in front of the step's name ("1차" + "인터뷰" → "1차 인터뷰")
   * result: a short value becomes the pill beside the name (합격 green, 불합격 red)
   */
  role?: 'round' | 'result'
}

export const TIMELINE_FIELD_COLORS = {
  blue: '#2563eb',
  purple: '#7c3aed',
  green: '#059669',
  red: '#dc2626',
  amber: '#d97706',
} as const

export type TimelineAccordionItem = {
  id: string
  stepNumber: number
  title: string
  isLatest?: boolean
  /** 접힌 상태 한 줄 미리보기 */
  preview?: string | null
  hasReview?: boolean
  body: ReactNode
  /** Misaeng rail: the step's date (YYYY-MM-DD), its facts (the first short one is the step's name) and review */
  date?: string
  fields?: TimelineStepField[]
  reviewHtml?: string
}

type TimelineAccordionProps = {
  items: TimelineAccordionItem[]
  /** 처음 열린 스텝 (보통 최신). null이면 모두 접힘 */
  defaultOpenId?: string | null
  accentColor: string
  softColor: string
  className?: string
  /** Misaeng rail: the section title ("채용 단계 4건"), with the date range beside it */
  title?: ReactNode
}

/** 타임라인 스텝 아코디언 — 한 번에 하나만 열림. Misaeng: a vertical rail (TimelineRail) */
export function TimelineAccordion(props: TimelineAccordionProps) {
  if (MISAENG_DESIGN) return <TimelineRail {...props} />
  return <TimelineAccordionClassic {...props} />
}

function TimelineAccordionClassic({
  items,
  defaultOpenId = null,
  accentColor,
  softColor,
  className,
}: TimelineAccordionProps) {
  const t = useT('common')
  const [openId, setOpenId] = useState<string | null>(defaultOpenId)

  function toggle(id: string) {
    setOpenId((prev) => (prev === id ? null : id))
  }

  return (
    <ol className={cn('space-y-2', className)}>
      {items.map((item) => {
        const open = openId === item.id
        return (
          <li key={item.id}>
            <div
              className={cn(
                'overflow-hidden rounded-2xl bg-white ring-1 transition-[box-shadow,ring-color] duration-200',
                open || item.isLatest
                  ? 'ring-[var(--brand)]/25'
                  : 'ring-black/[0.06]',
              )}
            >
              <button
                type='button'
                aria-expanded={open}
                onClick={() => toggle(item.id)}
                className='flex w-full items-start gap-3 px-4 py-3.5 text-left touch-manipulation transition-colors hover:bg-[#fafbfc] sm:px-5 sm:py-4'
              >
                <span
                  className='inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums'
                  style={{
                    backgroundColor: softColor,
                    color: accentColor,
                  }}
                >
                  {t('ui.timeline.step', { step: item.stepNumber })}
                </span>
                <div className='min-w-0 flex-1'>
                  <div className='flex flex-wrap items-center gap-2'>
                    <p className='text-[14px] font-semibold text-[var(--foreground)]'>
                      {item.title}
                    </p>
                    {item.isLatest ? (
                      <span className='inline-flex rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-semibold text-[var(--brand)] ring-1 ring-[var(--brand)]/15'>
                        {t('ui.timeline.latest')}
                      </span>
                    ) : null}
                    {item.hasReview ? (
                      <span className='inline-flex rounded-full bg-[#f4f5f7] px-2 py-0.5 text-[10px] font-semibold text-[var(--muted-foreground)] ring-1 ring-black/8'>
                        {t('ui.timeline.review')}
                      </span>
                    ) : null}
                  </div>
                  {!open && item.preview ? (
                    <p className='mt-1 line-clamp-1 text-[13px] leading-snug text-[var(--muted)]'>
                      {item.preview}
                    </p>
                  ) : null}
                </div>
                <ChevronIcon
                  className={cn(
                    'mt-1 size-4 shrink-0 text-[var(--muted)] transition-transform duration-200 ease-out',
                    open && 'rotate-180',
                  )}
                />
              </button>

              <div
                className={cn(
                  'grid transition-[grid-template-rows] duration-200 ease-out',
                  open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
                )}
              >
                <div className='min-h-0 overflow-hidden'>
                  <div
                    className={cn(
                      'border-t border-black/[0.04] px-4 pb-4 pt-1 sm:px-5 sm:pb-5',
                      'transition-opacity duration-200 ease-out',
                      open ? 'opacity-100' : 'opacity-0',
                    )}
                  >
                    <div className='pl-10'>{item.body}</div>
                  </div>
                </div>
              </div>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

function ChevronIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth='2'
      className={className}
      aria-hidden
    >
      <path strokeLinecap='round' strokeLinejoin='round' d='M6 9l6 6 6-6' />
    </svg>
  )
}

/*
 * Misaeng (owner 12-04, same as the app): a vertical rail of steps — date and name on each line — where only one step
 * is open at a time, right in place, with its facts and the step review using the card's full width. The latest step
 * starts open; the details only fade (no sliding).
 */
function TimelineRail({ items, defaultOpenId, className, title }: TimelineAccordionProps) {
  const t = useT('community')
  const [openId, setOpenId] = useState<string | null>(defaultOpenId ?? items[items.length - 1]?.id ?? null)

  const dated = items.map((item) => item.date?.trim() || '').filter(Boolean)
  const first = dated[0] ? formatReviewShortDate(dated[0]) : null
  const last = dated.length ? formatReviewShortDate(dated[dated.length - 1]) : null
  const range = first && last ? (first === last ? first : `${first} → ${last}`) : null

  return (
    <div className={className}>
      {title || range ? (
        <div className='flex items-baseline justify-between gap-3 px-1'>
          {title ? (
            <h2 className='text-[17px] font-bold tracking-[-0.02em] text-[var(--foreground)]'>{title}</h2>
          ) : (
            <span />
          )}
          {range ? (
            <span className='shrink-0 text-[12px] font-semibold tabular-nums text-[var(--muted)]'>{range}</span>
          ) : null}
        </div>
      ) : null}
      <ol className='mt-3 rounded-[22px] bg-white px-4 py-2.5 shadow-[0_4px_10px_rgba(15,23,42,0.03)] ring-1 ring-black/[0.06] sm:px-5'>
        {items.map((item, index) => (
          <TimelineRailRow
            key={item.id}
            item={item}
            index={index}
            first={index === 0}
            last={index === items.length - 1}
            open={openId === item.id}
            fallbackName={t('card.stepNumber', { n: index + 1 })}
            onToggle={() => setOpenId((prev) => (prev === item.id ? null : item.id))}
          />
        ))}
      </ol>
    </div>
  )
}

function TimelineRailRow({
  item,
  first,
  last,
  open,
  fallbackName,
  onToggle,
}: {
  item: TimelineAccordionItem
  index: number
  first: boolean
  last: boolean
  open: boolean
  fallbackName: string
  onToggle: () => void
}) {
  const fields = (item.fields ?? []).map((field) => ({ ...field, value: field.value.trim() }))
  // A short first fact reads as the step's name ("서류 지원"); a sentence stays a fact
  const head = fields[0] && fields[0].value && fields[0].value.length <= 30 && fields[0].role !== 'result' ? fields[0] : null
  // A short result ("합격", "불합격") is the pill beside the name
  const pill = fields.find((field) => field.role === 'result' && field.value && field.value.length <= 12) ?? null
  // The round in front of the name: a short value ("1차", "최종") or the pick before " · " ("2차 · 화상으로…": the rest stays a fact)
  const lead = (() => {
    if (!head) return null
    const field = fields.find((f) => f.role === 'round' && f.value)
    if (!field) return null
    const [round, ...rest] = field.value.split(' · ')
    const short = round.trim()
    if (!short || Array.from(short).length > 6) return null
    return { field, round: short, rest: rest.join(' · ').trim() }
  })()
  const name = head
    ? lead
      ? lead.round.toLowerCase().includes(head.value.toLowerCase())
        ? lead.round
        : `${lead.round} ${head.value}`
      : head.value
    : fallbackName
  const facts = fields.flatMap((field) => {
    if (!field.value || field === head || field === pill) return []
    if (lead && field === lead.field) return lead.rest ? [{ ...field, value: lead.rest }] : []
    return [field]
  })
  const reviewHtml = item.reviewHtml?.trim() || ''
  const hasReview = Boolean(reviewHtml && htmlToPlainText(reviewHtml))
  const hasDetail = facts.length > 0 || hasReview
  const date = item.date?.trim() ? formatReviewShortDate(item.date) : '–'

  return (
    <li>
      <div className='flex items-stretch gap-3'>
        {/* Rail: line in, the dot, line out (the open step's line picks up again under its details) */}
        <div className='flex w-[18px] shrink-0 flex-col items-center' aria-hidden>
          <span className={cn('h-[17px] w-0.5 shrink-0', first ? 'bg-transparent' : 'bg-black/[0.08]')} />
          <span
            className={cn(
              'shrink-0 rounded-full transition-all duration-200',
              open
                ? 'size-3.5 bg-[var(--brand)] ring-4 ring-[rgb(var(--brand-rgb)/0.25)]'
                : 'size-2.5 bg-white ring-2 ring-black/[0.18]',
            )}
          />
          <span className={cn('w-0.5 flex-1', last || open ? 'bg-transparent' : 'bg-black/[0.08]')} />
        </div>
        <button
          type='button'
          aria-expanded={open}
          onClick={onToggle}
          className='flex min-w-0 flex-1 items-center gap-2.5 py-3 text-left touch-manipulation'
        >
          <span
            className={cn(
              'w-10 shrink-0 text-[12px] font-semibold tabular-nums',
              open ? 'text-[var(--brand)]' : 'text-[var(--muted)]',
            )}
          >
            {date}
          </span>
          <span
            className={cn(
              'min-w-0 text-[15px] leading-snug',
              open
                ? 'line-clamp-2 font-bold text-[var(--foreground)]'
                : 'truncate font-semibold text-[var(--muted-foreground)]',
            )}
          >
            {name}
          </span>
          {pill ? <ResultPill value={pill.value} /> : null}
          <span className='flex-1' />
          <ChevronIcon
            className={cn(
              'size-3.5 shrink-0 text-black/25 transition-transform duration-200',
              open && 'rotate-180',
            )}
          />
        </button>
      </div>

      {/* Nothing to show (a step with only a date) → no empty box */}
      {open && hasDetail ? (
        <>
          <div className='mb-1 rounded-[14px] bg-[#f6f7f9] px-3.5 py-3 motion-safe:animate-[fadeIn_180ms_ease-in_80ms_both] sm:px-4'>
            {facts.length > 0 ? (
              <dl className='space-y-1.5'>
                {facts.map((field) => (
                  <div key={field.key} className='flex items-baseline gap-2.5'>
                    <dt className='min-w-[34px] shrink-0 text-[11.5px] font-semibold' style={{ color: field.color }}>
                      {field.label}
                    </dt>
                    <dd className='min-w-0 flex-1 whitespace-pre-line break-words text-[13px] font-medium leading-snug text-[var(--foreground)]'>
                      {field.value}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}
            {facts.length > 0 && hasReview ? <div className='my-2.5 h-px bg-black/[0.07]' /> : null}
            {hasReview ? (
              <CommunityRichBody html={reviewHtml} className='!text-[13px] !leading-[1.7] text-[var(--foreground)]' />
            ) : null}
          </div>
          {!last ? <span className='ml-2 block h-2.5 w-0.5 bg-black/[0.08]' aria-hidden /> : <span className='block h-1.5' />}
        </>
      ) : null}
    </li>
  )
}

/** 합격 green, 불합격 / 탈락 red, anything else neutral */
function ResultPill({ value }: { value: string }) {
  const lower = value.toLowerCase()
  const failed = ['불합격', '탈락', 'reject', 'fail', 'trượt', 'denied', '거절'].some((word) => lower.includes(word))
  const passed = !failed && ['합격', 'pass', 'offer', '통과', 'approved', '승인', 'đậu'].some((word) => lower.includes(word))
  return (
    <span
      className={cn(
        'inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-full px-2.5 text-[12px] font-bold',
        failed
          ? 'bg-[#dc2626]/10 text-[#dc2626]'
          : passed
            ? 'bg-[#059669]/10 text-[#059669]'
            : 'bg-black/[0.05] text-[var(--muted-foreground)]',
      )}
    >
      {value}
    </span>
  )
}
