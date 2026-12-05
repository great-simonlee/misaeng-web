'use client'

import type { RefObject } from 'react'
import {
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from 'react'
import { TipTapEditor } from '@components'
import { cn } from '@lib'
import {
  JOB_REVIEW_FIELD_MAX,
  JOB_REVIEW_QUICK_STEPS,
  JOB_REVIEW_STAGE_REVIEW_MAX,
  JOB_REVIEW_TIMELINE_FIELDS,
  isJobReviewTimelineEntryComplete,
  isJobReviewTimelineEntryFilled,
  type JobReviewTimelineEntry,
  type JobReviewTimelineFieldKey,
  type JobReviewTypeId,
} from '@lib/community/jobReview'
import { useT } from '@lib/i18n/client'

export type DraftMode = 'add' | 'edit'

export const DEFAULT_TYPE: JobReviewTypeId = 'intern'

/**
 * 작성칸 안에 있던 포커스가 페이지의 다른 입력에 "도착"하면 onLeave.
 * blur 기준이면 리치 에디터 클릭·파일 선택창에서 목적지를 알 수 없어 focusin으로 판단한다.
 */
export function useFocusLeave(rootRef: RefObject<HTMLElement | null>, onLeave: () => void) {
  const insideRef = useRef(false)
  const handleLeave = useEffectEvent(onLeave)

  useEffect(() => {
    const onFocusIn = (e: FocusEvent) => {
      const root = rootRef.current
      if (!root) return
      if (e.target instanceof Node && root.contains(e.target)) {
        insideRef.current = true
        return
      }
      if (!insideRef.current) return
      insideRef.current = false
      handleLeave()
    }
    document.addEventListener('focusin', onFocusIn)
    return () => document.removeEventListener('focusin', onFocusIn)
  }, [rootRef])
}

export function SingleEntryForm({
  entry,
  jobReviewType,
  highlight = false,
  showQuickSteps = false,
  onChange,
}: {
  entry: JobReviewTimelineEntry
  jobReviewType: JobReviewTypeId | null
  highlight?: boolean
  showQuickSteps?: boolean
  onChange: (patch: Partial<JobReviewTimelineEntry>) => void
}) {
  const t = useT('reviews')
  const contentKeys = useMemo(
    () =>
      JOB_REVIEW_TIMELINE_FIELDS.filter((field) => entry[field.key].trim()).map(
        (field) => field.key,
      ),
    [entry],
  )
  const [entryId, setEntryId] = useState(entry.id)
  const [selectedKeys, setSelectedKeys] = useState<Set<JobReviewTimelineFieldKey>>(
    () => new Set(contentKeys),
  )

  if (entryId !== entry.id) {
    setEntryId(entry.id)
    setSelectedKeys(new Set(contentKeys))
  }

  const visibleKeySet = useMemo(() => {
    const next = new Set(selectedKeys)
    for (const key of contentKeys) next.add(key)
    return next
  }, [selectedKeys, contentKeys])

  function toggleField(key: JobReviewTimelineFieldKey) {
    const active = visibleKeySet.has(key)
    if (active) {
      const next = new Set(selectedKeys)
      next.delete(key)
      setSelectedKeys(next)
      onChange({ [key]: '' })
      return
    }
    setSelectedKeys(new Set(selectedKeys).add(key))
  }

  const visibleFields = JOB_REVIEW_TIMELINE_FIELDS.filter((field) =>
    visibleKeySet.has(field.key),
  )

  return (
    <div className='space-y-2.5'>
      {showQuickSteps ? (
        <QuickStepButtons
          jobReviewType={jobReviewType}
          onApply={(patch) => onChange(patch)}
        />
      ) : null}
    <div
      className={cn(
        'overflow-hidden rounded-2xl bg-white ring-1',
        highlight
          ? 'ring-[var(--brand)]/35 shadow-[0_0_0_1px_rgb(var(--brand-rgb)/0.06)]'
          : 'ring-black/[0.06]',
      )}
    >
      <div
        className={cn(
          'border-b border-black/[0.04] px-3.5 py-3 sm:px-4',
          highlight ? 'bg-brand-soft' : 'bg-[#fafafa]',
        )}
      >
        <label className='block'>
          <span className='text-[12px] font-semibold text-[var(--foreground)]'>
            {t('timeline.date')}
          </span>
          <input
            type='date'
            value={entry.date}
            onChange={(e) => onChange({ date: e.target.value })}
            className={cn(dateInputClass, 'mt-1.5')}
          />
        </label>

        <div className='mt-3'>
          <p className='text-[12px] font-semibold text-[var(--foreground)]'>
            {t('timeline.selectFields')}
          </p>
          <p className='mt-0.5 text-[11px] text-[var(--muted)]'>
            {t('timeline.selectFieldsHint')}
          </p>
          <div className='mt-2 flex flex-wrap gap-1.5'>
            {JOB_REVIEW_TIMELINE_FIELDS.map((field) => {
              const active = visibleKeySet.has(field.key)
              return (
                <button
                  key={field.key}
                  type='button'
                  onClick={() => toggleField(field.key)}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-semibold ring-1 touch-manipulation transition',
                    active
                      ? cn(field.labelClass, field.rowClass, 'ring-black/10')
                      : 'bg-white text-[var(--muted)] ring-black/[0.08] hover:bg-[#f8f8f9]',
                  )}
                >
                  <span aria-hidden>{active ? '✓' : '+'}</span>
                  {t(`jobReview.fields.${field.key}.shortLabel`)}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <div className='space-y-2 p-3 sm:p-3.5'>
        {visibleFields.map((field) => (
          <TimelineField
            key={field.key}
            field={field}
            value={entry[field.key]}
            placeholder={t(`jobReview.placeholders.${jobReviewType ?? DEFAULT_TYPE}.${field.key}`)}
            onChange={(next) => onChange({ [field.key]: next })}
            onRemove={() => toggleField(field.key)}
          />
        ))}

        <div className='rounded-xl border border-black/[0.06] bg-[#fafbfc] px-3 py-3 sm:px-3.5 sm:py-3.5'>
          <p className='text-[12px] font-semibold text-[var(--foreground)]'>
            {t('detail.stageReview')}
          </p>
          <p className='mt-0.5 text-[11px] leading-relaxed text-[var(--muted)]'>
            {t('jobReview.timeline.stageReviewHint')}
          </p>
          <div className='mt-2.5'>
            <TipTapEditor
              value={entry.stageReviewHtml}
              onChange={(html) => onChange({ stageReviewHtml: html })}
              placeholder={t('jobReview.timeline.stageReviewPlaceholder')}
              minHeightClassName='min-h-[160px]'
              contentClassName='!text-[13px] !leading-[1.65]'
              simpleToolbar
              maxLength={JOB_REVIEW_STAGE_REVIEW_MAX}
            />
          </div>
        </div>
      </div>

      {!isJobReviewTimelineEntryFilled(entry) ? (
        <p className='border-t border-black/[0.04] px-3.5 py-2 text-[11px] text-[var(--muted)] sm:px-4'>
          {t('timeline.incompleteEmpty')}
        </p>
      ) : !isJobReviewTimelineEntryComplete(entry) ? (
        <p className='border-t border-black/[0.04] px-3.5 py-2 text-[11px] text-amber-700 sm:px-4'>
          {t('timeline.incompleteDate')}
        </p>
      ) : null}
    </div>
    </div>
  )
}

export function QuickStepButtons({
  jobReviewType,
  onApply,
}: {
  jobReviewType: JobReviewTypeId | null
  onApply: (patch: Partial<JobReviewTimelineEntry>) => void
}) {
  const t = useT('reviews')
  const type = jobReviewType
  const quickSteps = type ? JOB_REVIEW_QUICK_STEPS[type] : []
  if (!type || quickSteps.length === 0) return null

  return (
    <div className='flex flex-wrap gap-1.5'>
      <span className='mr-0.5 self-center text-[11px] font-medium text-[var(--muted)]'>
        {t('timeline.quickInput')}
      </span>
      {quickSteps.map((step) => (
        <button
          key={step.id}
          type='button'
          onClick={() =>
            onApply(
              Object.fromEntries(
                step.fields.map((field) => [
                  field,
                  t(`jobReview.quickSteps.${type}.${step.id}.${field}`),
                ]),
              ),
            )
          }
          className='rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[var(--foreground)] ring-1 ring-black/[0.08] touch-manipulation transition hover:bg-brand-soft hover:ring-[var(--brand)]/25'
        >
          {t(`jobReview.quickSteps.${type}.${step.id}.label`)}
        </button>
      ))}
    </div>
  )
}

export function GuideBox({
  title,
  description,
  tone = 'create',
}: {
  title: string
  description: string
  tone?: 'create' | 'update'
}) {
  return (
    <div
      className={cn(
        'rounded-2xl px-3.5 py-3 ring-1',
        tone === 'update'
          ? 'bg-brand-soft ring-[var(--brand)]/15'
          : 'bg-[#f8f8f9] ring-black/[0.04]',
      )}
    >
      <p
        className={cn(
          'text-[12px] font-semibold',
          tone === 'update' ? 'text-[var(--brand)]' : 'text-[var(--foreground)]',
        )}
      >
        {title}
      </p>
      <p className='mt-1 text-[11px] leading-relaxed text-[var(--muted)]'>
        {description}
      </p>
    </div>
  )
}

export function SectionHeading({
  title,
  description,
}: {
  title: string
  description: string
}) {
  return (
    <div>
      <h3 className='text-[14px] font-semibold text-[var(--foreground)]'>
        {title}
      </h3>
      <p className='mt-0.5 text-[11px] leading-relaxed text-[var(--muted)]'>
        {description}
      </p>
    </div>
  )
}

export function TimelineField({
  field,
  value,
  placeholder,
  onChange,
  onRemove,
}: {
  field: (typeof JOB_REVIEW_TIMELINE_FIELDS)[number]
  value: string
  placeholder: string
  onChange: (value: string) => void
  onRemove?: () => void
}) {
  const t = useT('reviews')
  return (
    <div className={cn('rounded-xl px-3 py-2.5', field.rowClass)}>
      <div className='flex items-start justify-between gap-2'>
        <div className='min-w-0'>
          <p className={cn('text-[12px] font-semibold', field.labelClass)}>
            {t(`jobReview.fields.${field.key}.label`)}
          </p>
          <p className='mt-0.5 text-[10px] text-[var(--muted)]'>{t(`jobReview.fields.${field.key}.hint`)}</p>
          {field.hasGuide ? (
            <p className='mt-1 text-[11px] leading-relaxed text-[var(--muted-foreground)]'>
              {t(`jobReview.fields.${field.key}.guide`)}
            </p>
          ) : null}
        </div>
        {onRemove ? (
          <button
            type='button'
            onClick={onRemove}
            className='shrink-0 text-[11px] font-medium text-[var(--muted)] touch-manipulation hover:text-red-600'
          >
            {t('timeline.removeField')}
          </button>
        ) : null}
      </div>
      {field.key === 'interviewRound' ? <InterviewRoundChips value={value} onChange={onChange} /> : null}
      <textarea
        value={value}
        onChange={(e) =>
          onChange(e.target.value.slice(0, JOB_REVIEW_FIELD_MAX))
        }
        maxLength={JOB_REVIEW_FIELD_MAX}
        rows={field.key === 'interviewRound' ? 4 : value.trim() ? 2 : 2}
        placeholder={placeholder}
        className='mt-2 w-full resize-none rounded-lg bg-white/80 px-2.5 py-2 text-[13px] leading-relaxed outline-none ring-1 ring-black/[0.05] transition placeholder:text-[var(--muted)] focus:bg-white focus:ring-[var(--brand)]/30 sm:text-[14px]'
      />
    </div>
  )
}

export const dateInputClass =
  'h-10 w-full rounded-lg bg-white px-2.5 text-[13px] font-semibold outline-none ring-1 ring-black/[0.08] transition focus:ring-[var(--brand)]/35 sm:text-[14px]'

const INTERVIEW_ROUNDS = ['first', 'second', 'third', 'fourth', 'final', 'superday', 'onsite'] as const

/**
 * 몇 번째 인터뷰였나요? — the same choices as the app (1차 … 4차, 최종, Superday, Onsite). The pick leads the field
 * ("2차 · 화상으로 40분…"), so the review shows "2차 인터뷰"; picking again swaps it, tapping the picked one clears it.
 */
function InterviewRoundChips({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const t = useT('reviews')
  const labels = INTERVIEW_ROUNDS.map((id) => t(`jobReview.fields.interviewRound.rounds.${id}`))
  const trimmed = value.trim()
  const current = labels.find((label) => trimmed === label || trimmed.startsWith(`${label} · `)) ?? null
  const rest = current ? trimmed.slice(current.length).replace(/^ · /, '') : trimmed

  function pick(label: string) {
    const next = label === current ? rest : rest ? `${label} · ${rest}` : label
    onChange(next.slice(0, JOB_REVIEW_FIELD_MAX))
  }

  return (
    <div className='mt-2'>
      <p className='text-[11px] font-semibold text-[var(--foreground)]'>
        {t('jobReview.fields.interviewRound.roundQuestion')}
      </p>
      <div className='mt-1.5 flex flex-wrap gap-1.5'>
        {labels.map((label) => {
          const on = label === current
          return (
            <button
              key={label}
              type='button'
              onClick={() => pick(label)}
              className={cn(
                'h-8 rounded-full px-3 text-[12px] font-semibold ring-1 transition touch-manipulation',
                on
                  ? 'bg-[var(--brand)]/[0.08] text-[var(--brand)] ring-[var(--brand)]/60'
                  : 'bg-white text-[var(--muted-foreground)] ring-black/[0.08] hover:ring-black/20',
              )}
            >
              {label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
