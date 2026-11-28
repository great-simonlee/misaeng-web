'use client'

import { useMemo, useState } from 'react'
import { cn } from '@lib'
import {
  CPT_OPT_TIMELINE_MAX,
  createEmptyTimelineEntry,
  formatCptOptDate,
  isTimelineEntryComplete,
  isTimelineEntryFilled,
  sortTimelineByDate,
  summarizeTimelineEntry,
  type CptOptTimelineEntry,
  type CptOptTypeId,
} from '@lib/community/cptOpt'
import { useLocale, useT } from '@lib/i18n/client'
import {
  type DraftMode,
  SingleEntryForm,
  GuideBox,
  SectionHeading,
} from './fields'

export function CreateTimelineForm({
  value,
  onChange,
  cptOptType,
  className,
}: {
  value: CptOptTimelineEntry[]
  onChange: (next: CptOptTimelineEntry[]) => void
  cptOptType: CptOptTypeId | null
  className?: string
}) {
  const t = useT('reviews')
  const [draftMode, setDraftMode] = useState<DraftMode>('add')
  const [draft, setDraft] = useState(() => createEmptyTimelineEntry())
  const [editSnapshot, setEditSnapshot] = useState<CptOptTimelineEntry | null>(
    null,
  )
  const [committedIds, setCommittedIds] = useState<string[]>(() =>
    value.filter(isTimelineEntryFilled).map((entry) => entry.id),
  )

  const committedIdSet = useMemo(
    () => new Set(committedIds),
    [committedIds],
  )

  const savedEntries = useMemo(
    () =>
      sortTimelineByDate(
        value.filter((entry) => committedIdSet.has(entry.id)),
      ),
    [value, committedIdSet],
  )

  const canAddMore = savedEntries.length < CPT_OPT_TIMELINE_MAX
  const isEditing = draftMode === 'edit'
  const draftComplete = isTimelineEntryComplete(draft)

  function syncAddDraft(nextDraft: CptOptTimelineEntry) {
    setDraft(nextDraft)
    onChange(
      isTimelineEntryFilled(nextDraft)
        ? [...savedEntries, nextDraft]
        : savedEntries,
    )
  }

  function syncEditDraft(nextDraft: CptOptTimelineEntry) {
    setDraft(nextDraft)
    onChange(
      value.map((entry) => (entry.id === nextDraft.id ? nextDraft : entry)),
    )
  }

  function startAdd() {
    setDraftMode('add')
    setEditSnapshot(null)
    setDraft(createEmptyTimelineEntry())
    onChange(savedEntries)
  }

  function commitCurrentDraft() {
    if (!draftComplete) return
    if (!canAddMore && !isEditing) return

    const nextSaved = sortTimelineByDate(
      savedEntries.some((entry) => entry.id === draft.id)
        ? savedEntries.map((entry) =>
            entry.id === draft.id ? draft : entry,
          )
        : [...savedEntries, draft],
    )
    setCommittedIds(nextSaved.map((entry) => entry.id))
    setDraftMode('add')
    setEditSnapshot(null)
    setDraft(createEmptyTimelineEntry())
    onChange(nextSaved)
  }

  function startEdit(entry: CptOptTimelineEntry) {
    setDraftMode('edit')
    setEditSnapshot(entry)
    setDraft({ ...entry })
    onChange(savedEntries)
  }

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
      setDraft(createEmptyTimelineEntry())
      onChange(nextSaved)
      return
    }

    onChange(
      draftMode === 'add' && isTimelineEntryFilled(draft)
        ? [...nextSaved, draft]
        : nextSaved,
    )
  }

  function handleDraftChange(patch: Partial<CptOptTimelineEntry>) {
    const nextDraft = { ...draft, ...patch }
    if (draftMode === 'add') syncAddDraft(nextDraft)
    else syncEditDraft(nextDraft)
  }

  return (
    <div className={cn('space-y-4', className)}>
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
              cptOptType={cptOptType}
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
              {!isEditing && isTimelineEntryFilled(draft) ? (
                <button
                  type='button'
                  onClick={startAdd}
                  className='text-[12px] font-medium text-[var(--muted)] touch-manipulation hover:text-[var(--foreground)]'
                >
                  {t('timeline.clearDraft')}
                </button>
              ) : null}
            </div>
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
  cptOptType,
  existingIdSet,
  className,
}: {
  value: CptOptTimelineEntry[]
  onChange: (next: CptOptTimelineEntry[]) => void
  cptOptType: CptOptTypeId | null
  existingIdSet: Set<string>
  className?: string
}) {
  const t = useT('reviews')
  const [draftMode, setDraftMode] = useState<DraftMode>('add')
  const [draft, setDraft] = useState(() => createEmptyTimelineEntry())
  const [editSnapshot, setEditSnapshot] = useState<CptOptTimelineEntry | null>(
    null,
  )
  const [sessionCommittedIds, setSessionCommittedIds] = useState<string[]>([])

  const savedIdSet = useMemo(() => {
    const next = new Set(existingIdSet)
    for (const id of sessionCommittedIds) next.add(id)
    return next
  }, [existingIdSet, sessionCommittedIds])

  const savedEntries = useMemo(
    () =>
      sortTimelineByDate(value.filter((entry) => savedIdSet.has(entry.id))),
    [value, savedIdSet],
  )

  const canAddMore = savedEntries.length < CPT_OPT_TIMELINE_MAX
  const isEditing = draftMode === 'edit'
  const draftComplete = isTimelineEntryComplete(draft)

  function syncAddDraft(nextDraft: CptOptTimelineEntry) {
    setDraft(nextDraft)
    onChange(
      isTimelineEntryFilled(nextDraft)
        ? [...savedEntries, nextDraft]
        : savedEntries,
    )
  }

  function syncEditDraft(nextDraft: CptOptTimelineEntry) {
    setDraft(nextDraft)
    onChange(
      value.map((entry) => (entry.id === nextDraft.id ? nextDraft : entry)),
    )
  }

  function startAdd() {
    setDraftMode('add')
    setEditSnapshot(null)
    const empty = createEmptyTimelineEntry()
    setDraft(empty)
    onChange(savedEntries)
  }

  function commitCurrentDraft() {
    if (!draftComplete) return
    if (!canAddMore && !isEditing) return

    const nextSaved = sortTimelineByDate(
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
    setDraft(createEmptyTimelineEntry())
    onChange(nextSaved)
  }

  function startEdit(entry: CptOptTimelineEntry) {
    setDraftMode('edit')
    setEditSnapshot(entry)
    setDraft({ ...entry })
    onChange(savedEntries)
  }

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
      setDraft(createEmptyTimelineEntry())
      onChange(nextSaved)
      return
    }

    onChange(
      draftMode === 'add' && isTimelineEntryFilled(draft)
        ? [...nextSaved, draft]
        : nextSaved,
    )
  }

  function handleDraftChange(patch: Partial<CptOptTimelineEntry>) {
    const nextDraft = { ...draft, ...patch }
    if (draftMode === 'add') syncAddDraft(nextDraft)
    else syncEditDraft(nextDraft)
  }

  return (
    <div className={cn('space-y-4', className)}>
      <GuideBox
        tone='update'
        title={isEditing ? t('timeline.updateGuide.editingTitle') : t('timeline.updateGuide.addTitle')}
        description={
          isEditing
            ? t('cptOpt.timeline.editingDescription')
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
                  savedEntries.length > 1 || isTimelineEntryFilled(draft)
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
                  ? t('timeline.maxCanAdd', { max: CPT_OPT_TIMELINE_MAX })
                  : t('timeline.maxReached', { max: CPT_OPT_TIMELINE_MAX })}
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
              cptOptType={cptOptType}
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
              {!isEditing && isTimelineEntryFilled(draft) ? (
                <button
                  type='button'
                  onClick={startAdd}
                  className='text-[12px] font-medium text-[var(--muted)] touch-manipulation hover:text-[var(--foreground)]'
                >
                  {t('timeline.clearDraft')}
                </button>
              ) : null}
            </div>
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

export function SavedEntryRow({
  entry,
  index,
  active,
  onEdit,
  onRemove,
}: {
  entry: CptOptTimelineEntry
  index: number
  active: boolean
  onEdit: () => void
  onRemove?: () => void
}) {
  const t = useT('reviews')
  const locale = useLocale()
  const summary = summarizeTimelineEntry(entry)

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
          {entry.date ? formatCptOptDate(entry.date, { locale }) : t('timeline.noDate')}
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
