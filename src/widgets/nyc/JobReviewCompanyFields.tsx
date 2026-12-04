'use client'

import { useMemo } from 'react'

import { BottomSheetSelect } from '@components'
import { useT } from '@lib/i18n/client'
import {
  getStatusEmployerLabel,
  isStatusEmployerCategoryLabel,
  parseStatusEmployerLocation,
  STATUS_EMPLOYER_OPTIONS,
  STATUS_EMPLOYER_OTHER_VALUE,
  translateStatusEmployerOption,
} from '@lib/constants/statusEmployer'
import { cn } from '@lib'

/** Same as the app's company name field (40). */
export const JOB_REVIEW_COMPANY_NAME_MAX = 40

const CATEGORY_OPTIONS = STATUS_EMPLOYER_OPTIONS.filter((option) => option.value !== STATUS_EMPLOYER_OTHER_VALUE)

/** A stored category label ("한국계 IT·소프트웨어 회사") is one of the fixed options — "그 외" text is not. */
export function isJobReviewCompanyCategory(label: string): boolean {
  return isStatusEmployerCategoryLabel(label)
}

/**
 * Older reviews kept either a company name or a category label in `location` (the old one-field picker):
 * a category there moves to the category field, like the app does when it opens one for editing.
 */
export function splitJobReviewCompany(location: string, industry: string): { location: string; industry: string } {
  if (!industry.trim() && isJobReviewCompanyCategory(location)) return { location: '', industry: location.trim() }
  return { location, industry }
}

type Props = {
  location: string
  industry: string
  onLocationChange: (next: string) => void
  onIndustryChange: (next: string) => void
  className?: string
  inputClassName?: string
}

/** 면접·취업 후기: 회사명 + 회사 카테고리, both required (same as the app composer). */
export function JobReviewCompanyFields({
  location,
  industry,
  onLocationChange,
  onIndustryChange,
  className,
  inputClassName,
}: Props) {
  const t = useT('reviews')
  const tRoot = useT()
  const options = useMemo(
    () => CATEGORY_OPTIONS.map((option) => ({ value: option.value, label: translateStatusEmployerOption(tRoot, option.value) })),
    [tRoot],
  )
  const categoryValue = isJobReviewCompanyCategory(industry) ? parseStatusEmployerLocation(industry).optionValue : ''

  return (
    <div className={cn('space-y-4', className)}>
      <div>
        <div className='flex items-baseline justify-between'>
          <p className='text-[13px] font-medium text-[var(--foreground)]'>
            {t('jobReview.write.company.nameLabel')}
            <span className='text-[var(--brand)]'> *</span>
          </p>
          <span className='text-[11px] tabular-nums text-[var(--muted)]'>
            {location.length}/{JOB_REVIEW_COMPANY_NAME_MAX}
          </span>
        </div>
        <input
          value={location}
          onChange={(e) => onLocationChange(e.target.value.slice(0, JOB_REVIEW_COMPANY_NAME_MAX))}
          maxLength={JOB_REVIEW_COMPANY_NAME_MAX}
          className={cn(
            'mt-1.5 h-11 w-full rounded-xl bg-white px-3.5 text-[15px] outline-none ring-1 ring-black/[0.08] transition placeholder:text-[var(--muted)] focus:ring-black/20',
            inputClassName,
          )}
          placeholder={t('jobReview.write.company.namePlaceholder')}
        />
      </div>
      <div>
        <p className='text-[13px] font-medium text-[var(--foreground)]'>
          {t('jobReview.write.company.categoryLabel')}
          <span className='text-[var(--brand)]'> *</span>
        </p>
        <div className='mt-1.5'>
          <BottomSheetSelect
            title={t('jobReview.write.company.categoryLabel')}
            value={categoryValue}
            options={options}
            onChange={(value) => onIndustryChange(value ? getStatusEmployerLabel(value) ?? '' : '')}
            placeholder={t('jobReview.write.company.categoryPlaceholder')}
          />
        </div>
      </div>
    </div>
  )
}
