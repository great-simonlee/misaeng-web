'use client'

import { useMemo } from 'react'
import type { JobReviewTimelineEntry, JobReviewTypeId } from '@lib/community/jobReview'
import { CreateTimelineForm, UpdateTimelineForm } from './job-review-timeline/forms'

type JobReviewTimelineEditorProps = {
  value: JobReviewTimelineEntry[]
  onChange: (next: JobReviewTimelineEntry[]) => void
  jobReviewType?: JobReviewTypeId | null
  mode?: 'create' | 'update'
  existingEntryIds?: string[]
  /** 기록을 추가·수정·삭제한 직후 (자동 저장 시점) */
  onEntryCommit?: () => void
  className?: string
}

export function JobReviewTimelineEditor({
  value,
  onChange,
  jobReviewType = null,
  mode = 'create',
  existingEntryIds = [],
  onEntryCommit,
  className,
}: JobReviewTimelineEditorProps) {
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
        jobReviewType={jobReviewType}
        onEntryCommit={onEntryCommit}
        className={className}
      />
    )
  }

  return (
    <UpdateTimelineForm
      value={value}
      onChange={onChange}
      jobReviewType={jobReviewType}
      existingIdSet={existingIdSet}
      onEntryCommit={onEntryCommit}
      className={className}
    />
  )
}
