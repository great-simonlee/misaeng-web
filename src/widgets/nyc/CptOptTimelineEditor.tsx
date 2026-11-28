'use client'

import { useMemo } from 'react'
import type { CptOptTimelineEntry, CptOptTypeId } from '@lib/community/cptOpt'
import { CreateTimelineForm, UpdateTimelineForm } from './cpt-opt-timeline/forms'

type CptOptTimelineEditorProps = {
  value: CptOptTimelineEntry[]
  onChange: (next: CptOptTimelineEntry[]) => void
  cptOptType?: CptOptTypeId | null
  mode?: 'create' | 'update'
  existingEntryIds?: string[]
  className?: string
}

export function CptOptTimelineEditor({
  value,
  onChange,
  cptOptType = null,
  mode = 'create',
  existingEntryIds = [],
  className,
}: CptOptTimelineEditorProps) {
  const existingIdSet = useMemo(
    () => new Set(existingEntryIds),
    [existingEntryIds],
  )
  const isUpdateMode = mode === 'update' && existingIdSet.size > 0

  if (!isUpdateMode) {
    return (
      <CreateTimelineForm
        value={value}
        onChange={onChange}
        cptOptType={cptOptType}
        className={className}
      />
    )
  }

  return (
    <UpdateTimelineForm
      value={value}
      onChange={onChange}
      cptOptType={cptOptType}
      existingIdSet={existingIdSet}
      className={className}
    />
  )
}
