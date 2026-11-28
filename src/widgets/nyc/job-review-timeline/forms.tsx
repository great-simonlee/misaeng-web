'use client'

import { useMemo, useRef, useState } from 'react'
import { cn } from '@lib'
import {
  JOB_REVIEW_TIMELINE_MAX,
  createEmptyJobReviewTimelineEntry,
  formatJobReviewDate,
  isJobReviewTimelineEntryComplete,
  isJobReviewTimelineEntryFilled,
  sortJobReviewTimelineByDate,
  summarizeJobReviewTimelineEntry,
  type JobReviewTimelineEntry,
  type JobReviewTypeId,
} from '@lib/community/jobReview'
import { useLocale, useT } from '@lib/i18n/client'
import {
  type DraftMode,
  useFocusLeave,
  SingleEntryForm,
  GuideBox,
  SectionHeading,
} from './fields'

export function CreateTimelineForm({
  value,
  onChange,
  jobReviewType,
  onEntryCommit,
  className,
}: {
  value: JobReviewTimelineEntry[]
  onChange: (next: JobReviewTimelineEntry[]) => void
  jobReviewType: JobReviewTypeId | null
  onEntryCommit?: () => void
  className?: string
}) {
  const t = useT('reviews')
  const [draftMode, setDraftMode] = useState<DraftMode>('add')
  const [draft, setDraft] = useState(() => createEmptyJobReviewTimelineEntry())
  const [editSnapshot, setEditSnapshot] = useState<JobReviewTimelineEntry | null>(
    null,
  )
  const [committedIds, setCommittedIds] = useState<string[]>(() =>
    value.filter(isJobReviewTimelineEntryFilled).map((entry) => entry.id),
  )

  const committedIdSet = useMemo(() => new Set(committedIds), [committedIds])

  const savedEntries = useMemo(
    () =>
      sortJobReviewTimelineByDate(
        value.filter((entry) => committedIdSet.has(entry.id)),
      ),
    [value, committedIdSet],
  )

  const canAddMore = savedEntries.length < JOB_REVIEW_TIMELINE_MAX
  const isEditing = draftMode === 'edit'
  const draftComplete = isJobReviewTimelineEntryComplete(draft)

  function syncAddDraft(nextDraft: JobReviewTimelineEntry) {
    setDraft(nextDraft)
    onChange(
      isJobReviewTimelineEntryFilled(nextDraft)
        ? [...savedEntries, nextDraft]
        : savedEntries,
    )
  }

  function syncEditDraft(nextDraft: JobReviewTimelineEntry) {
    setDraft(nextDraft)
    onChange(
      value.map((entry) => (entry.id === nextDraft.id ? nextDraft : entry)),
    )
  }

  function startAdd() {
    setDraftMode('add')
    setEditSnapshot(null)
    setDraft(createEmptyJobReviewTimelineEntry())
    onChange(savedEntries)
  }

  function commitCurrentDraft() {
    if (!draftComplete) return
    if (!canAddMore && !isEditing) return

    const nextSaved = sortJobReviewTimelineByDate(
      savedEntries.some((entry) => entry.id === draft.id)
        ? savedEntries.map((entry) =>
            entry.id === draft.id ? draft : entry,
          )
        : [...savedEntries, draft],
    )
    setCommittedIds(nextSaved.map((entry) => entry.id))
    setDraftMode('add')
    setEditSnapshot(null)
    setDraft(createEmptyJobReviewTimelineEntry())
    onChange(nextSaved)
    onEntryCommit?.()
  }

  function startEdit(entry: JobReviewTimelineEntry) {
    // 작성 중이던 새 기록은 버리지 않고 목록에 먼저 올린다.
    const keepDraft =
      draftMode === 'add' && canAddMore && isJobReviewTimelineEntryFilled(draft)
    const nextSaved = keepDraft
      ? sortJobReviewTimelineByDate([...savedEntries, draft])
      : savedEntries
    if (keepDraft) setCommittedIds(nextSaved.map((item) => item.id))
    setDraftMode('edit')
    setEditSnapshot(entry)
    setDraft({ ...entry })
    onChange(nextSaved)
    if (keepDraft) onEntryCommit?.()
  }

  const rootRef = useRef<HTMLDivElement>(null)
  useFocusLeave(rootRef, () => {
    if (draftComplete && (isEditing || canAddMore)) commitCurrentDraft()
  })

  function cancelDraft() {
    if (draftMode === 'edit' && editSnapshot) {
      onChange(
        value.map((entry) =>
          entry.id === editSnapshot.id ? editSnapshot : entry,
        ),
      )
    } else {
      onChange(savedEntries)
    }
    startAdd()
  }

  function removeSaved(id: string) {
    const nextSaved = savedEntries.filter((entry) => entry.id !== id)
    setCommittedIds(nextSaved.map((entry) => entry.id))

    if (draftMode === 'edit' && draft.id === id) {
      setDraftMode('add')
      setEditSnapshot(null)
      setDraft(createEmptyJobReviewTimelineEntry())
      onChange(nextSaved)
      onEntryCommit?.()
      return
    }

    onChange(
      draftMode === 'add' && isJobReviewTimelineEntryFilled(draft)
        ? [...nextSaved, draft]
        : nextSaved,
    )
    onEntryCommit?.()
  }

  function handleDraftChange(patch: Partial<JobReviewTimelineEntry>) {
    const nextDraft = { ...draft, ...patch }
    if (draftMode === 'add') syncAddDraft(nextDraft)
    else syncEditDraft(nextDraft)
  }

  return (
    <div ref={rootRef} className={cn('space-y-4', className)}>
      {savedEntries.length > 0 ? (
        <section className='space-y-2 rounded-2xl bg-[#f8f8f9] p-3 ring-1 ring-black/[0.04] sm:p-3.5'>
          <SectionHeading
            title={t('timeline.addedTitle', { count: savedEntries.length })}
            description={t('timeline.savedDescription')}
          />
          {savedEntries.map((entry, index) => {
            const isActiveEdit = draftMode === 'edit' && draft.id === entry.id
            return (
              <SavedEntryRow
                key={entry.id}
                entry={entry}
                index={index}
                active={isActiveEdit}
                onEdit={() => startEdit(entry)}
                onRemove={() => removeSaved(entry.id)}
              />
            )
          })}
        </section>
      ) : null}

      <section className='space-y-2.5'>
        {isEditing ? (
          <div className='flex items-center justify-between gap-2'>
            <p className='text-[14px] font-semibold text-[var(--foreground)]'>
              {t('timeline.editingSelected')}
            </p>
            <button
              type='button'
              onClick={cancelDraft}
              className='shrink-0 rounded-full bg-white px-3 py-1.5 text-[12px] font-medium text-[var(--muted)] ring-1 ring-black/[0.08] touch-manipulation hover:text-[var(--foreground)]'
            >
              {t('timeline.cancel')}
            </button>
          </div>
        ) : null}

        {(!isEditing && canAddMore) || isEditing ? (
          <>
            <SingleEntryForm
              key={draft.id}
              entry={draft}
              jobReviewType={jobReviewType}
              highlight
              showQuickSteps={!isEditing}
              onChange={handleDraftChange}
            />

            <div className='flex flex-wrap items-center gap-2'>
              <button
                type='button'
                disabled={!draftComplete || (!isEditing && !canAddMore)}
                onClick={commitCurrentDraft}
                className='inline-flex h-10 items-center justify-center rounded-full bg-[var(--brand)] px-4 text-[13px] font-semibold text-white touch-manipulation transition hover:bg-[var(--brand-hover)] disabled:opacity-40'
              >
                {isEditing ? t('timeline.finishEdit') : t('timeline.addEntry')}
              </button>
              {!isEditing && isJobReviewTimelineEntryFilled(draft) ? (
                <button
                  type='button'
                  onClick={startAdd}
                  className='text-[12px] font-medium text-[var(--muted)] touch-manipulation hover:text-[var(--foreground)]'
                >
                  {t('timeline.clearDraft')}
                </button>
              ) : null}
            </div>
            <AutoCommitHint />
          </>
        ) : (
          <p className='rounded-xl bg-[#f8f8f9] px-3.5 py-3 text-[12px] text-[var(--muted)] ring-1 ring-black/[0.04]'>
            {t('timeline.limitReached')}
          </p>
        )}
      </section>
    </div>
  )
}

export function UpdateTimelineForm({
  value,
  onChange,
  jobReviewType,
  existingIdSet,
  onEntryCommit,
  className,
}: {
  value: JobReviewTimelineEntry[]
  onChange: (next: JobReviewTimelineEntry[]) => void
  jobReviewType: JobReviewTypeId | null
  existingIdSet: Set<string>
  onEntryCommit?: () => void
  className?: string
}) {
  const t = useT('reviews')
  const [draftMode, setDraftMode] = useState<DraftMode>('add')
  const [draft, setDraft] = useState(() => createEmptyJobReviewTimelineEntry())
  const [editSnapshot, setEditSnapshot] = useState<JobReviewTimelineEntry | null>(
    null,
  )
  // 자동 저장본에서 복원된 새 기록도 목록에 보이도록 처음부터 포함
  const [sessionCommittedIds, setSessionCommittedIds] = useState<string[]>(() =>
    value
      .filter(
        (entry) =>
          !existingIdSet.has(entry.id) && isJobReviewTimelineEntryFilled(entry),
      )
      .map((entry) => entry.id),
  )

  const savedIdSet = useMemo(() => {
    const next = new Set(existingIdSet)
    for (const id of sessionCommittedIds) next.add(id)
    return next
  }, [existingIdSet, sessionCommittedIds])

  const savedEntries = useMemo(
    () =>
      sortJobReviewTimelineByDate(
        value.filter((entry) => savedIdSet.has(entry.id)),
      ),
    [value, savedIdSet],
  )

  const canAddMore = savedEntries.length < JOB_REVIEW_TIMELINE_MAX
  const isEditing = draftMode === 'edit'
  const draftComplete = isJobReviewTimelineEntryComplete(draft)

  function syncAddDraft(nextDraft: JobReviewTimelineEntry) {
    setDraft(nextDraft)
    onChange(
      isJobReviewTimelineEntryFilled(nextDraft)
        ? [...savedEntries, nextDraft]
        : savedEntries,
    )
  }

  function syncEditDraft(nextDraft: JobReviewTimelineEntry) {
    setDraft(nextDraft)
    onChange(
      value.map((entry) => (entry.id === nextDraft.id ? nextDraft : entry)),
    )
  }

  function startAdd() {
    setDraftMode('add')
    setEditSnapshot(null)
    const empty = createEmptyJobReviewTimelineEntry()
    setDraft(empty)
    onChange(savedEntries)
  }

  function commitCurrentDraft() {
    if (!draftComplete) return
    if (!canAddMore && !isEditing) return

    const nextSaved = sortJobReviewTimelineByDate(
      savedEntries.some((entry) => entry.id === draft.id)
        ? savedEntries.map((entry) =>
            entry.id === draft.id ? draft : entry,
          )
        : [...savedEntries, draft],
    )
    setSessionCommittedIds(
      nextSaved
        .map((entry) => entry.id)
        .filter((id) => !existingIdSet.has(id)),
    )
    setDraftMode('add')
    setEditSnapshot(null)
    setDraft(createEmptyJobReviewTimelineEntry())
    onChange(nextSaved)
    onEntryCommit?.()
  }

  function startEdit(entry: JobReviewTimelineEntry) {
    // 작성 중이던 새 기록은 버리지 않고 목록에 먼저 올린다.
    const keepDraft =
      draftMode === 'add' && canAddMore && isJobReviewTimelineEntryFilled(draft)
    const nextSaved = keepDraft
      ? sortJobReviewTimelineByDate([...savedEntries, draft])
      : savedEntries
    if (keepDraft) {
      setSessionCommittedIds(
        nextSaved
          .map((item) => item.id)
          .filter((id) => !existingIdSet.has(id)),
      )
    }
    setDraftMode('edit')
    setEditSnapshot(entry)
    setDraft({ ...entry })
    onChange(nextSaved)
    if (keepDraft) onEntryCommit?.()
  }

  const rootRef = useRef<HTMLDivElement>(null)
  useFocusLeave(rootRef, () => {
    if (draftComplete && (isEditing || canAddMore)) commitCurrentDraft()
  })

  function cancelDraft() {
    if (draftMode === 'edit' && editSnapshot) {
      onChange(
        value.map((entry) =>
          entry.id === editSnapshot.id ? editSnapshot : entry,
        ),
      )
    } else {
      onChange(savedEntries)
    }
    startAdd()
  }

  function removeSaved(id: string) {
    const nextSaved = savedEntries.filter((entry) => entry.id !== id)
    setSessionCommittedIds(
      nextSaved
        .map((entry) => entry.id)
        .filter((entryId) => !existingIdSet.has(entryId)),
    )

    if (draftMode === 'edit' && draft.id === id) {
      setDraftMode('add')
      setEditSnapshot(null)
      setDraft(createEmptyJobReviewTimelineEntry())
      onChange(nextSaved)
      onEntryCommit?.()
      return
    }

    onChange(
      draftMode === 'add' && isJobReviewTimelineEntryFilled(draft)
        ? [...nextSaved, draft]
        : nextSaved,
    )
    onEntryCommit?.()
  }

  function handleDraftChange(patch: Partial<JobReviewTimelineEntry>) {
    const nextDraft = { ...draft, ...patch }
    if (draftMode === 'add') syncAddDraft(nextDraft)
    else syncEditDraft(nextDraft)
  }

  return (
    <div ref={rootRef} className={cn('space-y-4', className)}>
      <GuideBox
        tone='update'
        title={isEditing ? t('timeline.updateGuide.editingTitle') : t('timeline.updateGuide.addTitle')}
        description={
          isEditing
            ? t('jobReview.timeline.editingDescription')
            : t('timeline.updateGuide.addDescription')
        }
      />

      {savedEntries.length > 0 ? (
        <section className='space-y-2 rounded-2xl bg-[#f8f8f9] p-3 ring-1 ring-black/[0.04] sm:p-3.5'>
          <SectionHeading
            title={t('timeline.savedTitle', { count: savedEntries.length })}
            description={t('timeline.savedDescription')}
          />
          {savedEntries.map((entry, index) => {
            const isActiveEdit = draftMode === 'edit' && draft.id === entry.id
            return (
              <SavedEntryRow
                key={entry.id}
                entry={entry}
                index={index}
                active={isActiveEdit}
                onEdit={() => startEdit(entry)}
                onRemove={
                  savedEntries.length > 1 ||
                  isJobReviewTimelineEntryFilled(draft)
                    ? () => removeSaved(entry.id)
                    : undefined
                }
              />
            )
          })}
        </section>
      ) : null}

      <section className='space-y-2.5'>
        <div className='flex items-center justify-between gap-2'>
          <div>
            <p className='text-[14px] font-semibold text-[var(--brand)]'>
              {isEditing ? t('timeline.editingSelected') : t('timeline.newEntry')}
            </p>
            <p className='mt-0.5 text-[11px] text-[var(--muted)]'>
              {isEditing
                ? t('timeline.editHint')
                : canAddMore
                  ? t('timeline.maxCanAdd', { max: JOB_REVIEW_TIMELINE_MAX })
                  : t('timeline.maxReached', { max: JOB_REVIEW_TIMELINE_MAX })}
            </p>
          </div>
          {isEditing ? (
            <button
              type='button'
              onClick={cancelDraft}
              className='shrink-0 rounded-full bg-white px-3 py-1.5 text-[12px] font-medium text-[var(--muted)] ring-1 ring-black/[0.08] touch-manipulation hover:text-[var(--foreground)]'
            >
              {t('timeline.cancel')}
            </button>
          ) : null}
        </div>

        {(!isEditing && canAddMore) || isEditing ? (
          <>
            <SingleEntryForm
              key={draft.id}
              entry={draft}
              jobReviewType={jobReviewType}
              highlight
              showQuickSteps={!isEditing}
              onChange={handleDraftChange}
            />

            <div className='flex flex-wrap items-center gap-2'>
              <button
                type='button'
                disabled={!draftComplete || (!isEditing && !canAddMore)}
                onClick={commitCurrentDraft}
                className='inline-flex h-10 items-center justify-center rounded-full bg-[var(--brand)] px-4 text-[13px] font-semibold text-white touch-manipulation transition hover:bg-[var(--brand-hover)] disabled:opacity-40'
              >
                {isEditing ? t('timeline.finishEdit') : t('timeline.addEntry')}
              </button>
              {!isEditing && isJobReviewTimelineEntryFilled(draft) ? (
                <button
                  type='button'
                  onClick={startAdd}
                  className='text-[12px] font-medium text-[var(--muted)] touch-manipulation hover:text-[var(--foreground)]'
                >
                  {t('timeline.clearDraft')}
                </button>
              ) : null}
            </div>
            <AutoCommitHint />
          </>
        ) : (
          <p className='rounded-xl bg-[#f8f8f9] px-3.5 py-3 text-[12px] text-[var(--muted)] ring-1 ring-black/[0.04]'>
            {t('timeline.limitReached')}
          </p>
        )}
      </section>
    </div>
  )
}

export function AutoCommitHint() {
  const t = useT('reviews')
  return (
    <p className='text-[11px] leading-relaxed text-[var(--muted)]'>
      {t('jobReview.timeline.autoCommitHint')}
    </p>
  )
}

export function SavedEntryRow({
  entry,
  index,
  active,
  onEdit,
  onRemove,
}: {
  entry: JobReviewTimelineEntry
  index: number
  active: boolean
  onEdit: () => void
  onRemove?: () => void
}) {
  const t = useT('reviews')
  const locale = useLocale()
  const summary = summarizeJobReviewTimelineEntry(entry)

  return (
    <div
      className={cn(
        'flex items-start gap-2 rounded-2xl px-3.5 py-3 ring-1 sm:px-4',
        active
          ? 'bg-brand-soft ring-[var(--brand)]/30'
          : 'bg-white ring-black/[0.06]',
      )}
    >
      <span className='inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-[#f1f3f5] text-[11px] font-bold text-[var(--muted)]'>
        {index + 1}
      </span>
      <div className='min-w-0 flex-1'>
        <p className='text-[13px] font-semibold text-[var(--foreground)]'>
          {entry.date ? formatJobReviewDate(entry.date, { locale }) : t('timeline.noDate')}
        </p>
        {summary ? (
          <p className='mt-0.5 line-clamp-2 text-[12px] leading-relaxed text-[var(--muted)]'>
            {summary}
          </p>
        ) : null}
      </div>
      <div className='flex shrink-0 items-center gap-2'>
        {!active ? (
          <button
            type='button'
            onClick={onEdit}
            className='text-[11px] font-semibold text-[var(--brand)] touch-manipulation hover:underline'
          >
            {t('timeline.edit')}
          </button>
        ) : (
          <span className='text-[11px] font-semibold text-[var(--brand)]'>
            {t('timeline.editing')}
          </span>
        )}
        {onRemove ? (
          <button
            type='button'
            onClick={onRemove}
            className='text-[11px] font-medium text-[var(--muted)] touch-manipulation hover:text-red-600'
          >
            {t('timeline.delete')}
          </button>
        ) : null}
      </div>
    </div>
  )
}
