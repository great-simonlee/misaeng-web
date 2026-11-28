'use client'

import { useState } from 'react'
import { TipTapEditor } from '@components'
import { cn } from '@lib'
import {
  CPT_OPT_FIELD_MAX,
  CPT_OPT_QUICK_STEPS,
  CPT_OPT_STAGE_REVIEW_MAX,
  CPT_OPT_TIMELINE_FIELDS,
  isTimelineEntryComplete,
  isTimelineEntryFilled,
  type CptOptTimelineEntry,
  type CptOptTimelineFieldKey,
  type CptOptTypeId,
} from '@lib/community/cptOpt'
import { useT } from '@lib/i18n/client'

export type DraftMode = 'add' | 'edit'

export const DEFAULT_TYPE: CptOptTypeId = 'cpt'

export function SingleEntryForm({
  entry,
  cptOptType,
  highlight = false,
  showQuickSteps = false,
  onChange,
}: {
  entry: CptOptTimelineEntry
  cptOptType: CptOptTypeId | null
  highlight?: boolean
  showQuickSteps?: boolean
  onChange: (patch: Partial<CptOptTimelineEntry>) => void
}) {
  const t = useT('reviews')
  const [selectedKeys, setSelectedKeys] = useState<Set<CptOptTimelineFieldKey>>(
    () =>
      new Set(
        CPT_OPT_TIMELINE_FIELDS.filter((field) => entry[field.key].trim()).map(
          (field) => field.key,
        ),
      ),
  )

  function selectField(key: CptOptTimelineFieldKey) {
    setSelectedKeys((prev) => {
      if (prev.has(key)) return prev
      return new Set(prev).add(key)
    })
  }

  function deselectField(key: CptOptTimelineFieldKey) {
    setSelectedKeys((prev) => {
      const next = new Set(prev)
      next.delete(key)
      return next
    })
    onChange({ [key]: '' })
  }

  function toggleField(key: CptOptTimelineFieldKey) {
    if (selectedKeys.has(key)) deselectField(key)
    else selectField(key)
  }

  function handleFieldChange(key: CptOptTimelineFieldKey, next: string) {
    // 내용을 백스페이스로 비워도 선택한 카테고리는 유지
    selectField(key)
    onChange({ [key]: next })
  }

  function applyQuickStep(patch: Partial<CptOptTimelineEntry>) {
    setSelectedKeys((prev) => {
      const next = new Set(prev)
      for (const field of CPT_OPT_TIMELINE_FIELDS) {
        const value = patch[field.key]
        if (typeof value === 'string' && value.trim()) next.add(field.key)
      }
      return next
    })
    onChange(patch)
  }

  const visibleFields = CPT_OPT_TIMELINE_FIELDS.filter((field) =>
    selectedKeys.has(field.key),
  )

  return (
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

        {showQuickSteps ? (
          <div className='mt-3'>
            <QuickStepButtons cptOptType={cptOptType} onApply={applyQuickStep} />
          </div>
        ) : null}

        <div className='mt-3'>
          <p className='text-[12px] font-semibold text-[var(--foreground)]'>
            {t('timeline.selectFields')}
          </p>
          <p className='mt-0.5 text-[11px] text-[var(--muted)]'>
            {t('timeline.selectFieldsHint')}
          </p>
          <div className='mt-2 flex flex-wrap gap-1.5'>
            {CPT_OPT_TIMELINE_FIELDS.map((field) => {
              const active = selectedKeys.has(field.key)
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
                  {t(`cptOpt.fields.${field.key}.shortLabel`)}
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
            placeholder={t(`cptOpt.placeholders.${cptOptType ?? DEFAULT_TYPE}.${field.key}`)}
            onChange={(next) => handleFieldChange(field.key, next)}
            onRemove={() => deselectField(field.key)}
          />
        ))}

        <div className='rounded-xl border border-black/[0.06] bg-[#fafbfc] px-3 py-3 sm:px-3.5 sm:py-3.5'>
          <p className='text-[12px] font-semibold text-[var(--foreground)]'>
            {t('detail.stageReview')}
          </p>
          <p className='mt-0.5 text-[11px] leading-relaxed text-[var(--muted)]'>
            {t('cptOpt.timeline.stageReviewHint')}
          </p>
          <div className='mt-2.5'>
            <TipTapEditor
              value={entry.stageReviewHtml}
              onChange={(html) => onChange({ stageReviewHtml: html })}
              placeholder={t('cptOpt.timeline.stageReviewPlaceholder')}
              minHeightClassName='min-h-[160px]'
              contentClassName='!text-[13px] !leading-[1.65]'
              simpleToolbar
              maxLength={CPT_OPT_STAGE_REVIEW_MAX}
            />
          </div>
        </div>
      </div>

      {!isTimelineEntryFilled(entry) ? (
        <p className='border-t border-black/[0.04] px-3.5 py-2 text-[11px] text-[var(--muted)] sm:px-4'>
          {t('timeline.incompleteEmpty')}
        </p>
      ) : !isTimelineEntryComplete(entry) ? (
        <p className='border-t border-black/[0.04] px-3.5 py-2 text-[11px] text-amber-700 sm:px-4'>
          {t('timeline.incompleteDate')}
        </p>
      ) : null}
    </div>
  )
}

export function QuickStepButtons({
  cptOptType,
  onApply,
}: {
  cptOptType: CptOptTypeId | null
  onApply: (patch: Partial<CptOptTimelineEntry>) => void
}) {
  const t = useT('reviews')
  const type = cptOptType
  const quickSteps = type ? CPT_OPT_QUICK_STEPS[type] : []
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
                  t(`cptOpt.quickSteps.${type}.${step.id}.${field}`),
                ]),
              ),
            )
          }
          className='rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[var(--foreground)] ring-1 ring-black/[0.08] touch-manipulation transition hover:bg-brand-soft hover:ring-[var(--brand)]/25'
        >
          {t(`cptOpt.quickSteps.${type}.${step.id}.label`)}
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
  field: (typeof CPT_OPT_TIMELINE_FIELDS)[number]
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
            {t(`cptOpt.fields.${field.key}.label`)}
          </p>
          <p className='mt-0.5 text-[10px] text-[var(--muted)]'>{t(`cptOpt.fields.${field.key}.hint`)}</p>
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
      <textarea
        value={value}
        onChange={(e) =>
          onChange(e.target.value.slice(0, CPT_OPT_FIELD_MAX))
        }
        maxLength={CPT_OPT_FIELD_MAX}
        rows={value.trim() ? 2 : 2}
        placeholder={placeholder}
        className='mt-2 w-full resize-none rounded-lg bg-white/80 px-2.5 py-2 text-[13px] leading-relaxed outline-none ring-1 ring-black/[0.05] transition placeholder:text-[var(--muted)] focus:bg-white focus:ring-[var(--brand)]/30 sm:text-[14px]'
      />
    </div>
  )
}

export const dateInputClass =
  'h-10 w-full rounded-lg bg-white px-2.5 text-[13px] font-semibold outline-none ring-1 ring-black/[0.08] transition focus:ring-[var(--brand)]/35 sm:text-[14px]'
