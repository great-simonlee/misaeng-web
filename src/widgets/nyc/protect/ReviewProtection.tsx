'use client'

import Link from 'next/link'

import { useCityPath } from '@hooks/useCity'
import { useT } from '@lib/i18n/client'

/**
 * Review data protection UI (owner 2026-12-15), kept in one file so the review screens only gain one line each:
 *   ReviewFreshnessBadge  "오래된 후기 (2023)" when the API marks a review stale (freshness.stale, src/lib/protect/reviewShape.ts)
 *   ReviewLockNotice      the verification lock (bodyLocked + lockReason 'verification') — web reviews now need a
 *                         verified member while the verification gate is on (memberGate.server.ts reviewBodiesLockedFor)
 *   PostingGuidelines     the short guide in the review / 맛집 / Q&A composers (own experience, no confidential info,
 *                         no personal info, no defamation)
 */

type FreshnessCarrier = { freshness?: { year?: number; stale?: boolean } | null }

export function ReviewFreshnessBadge({ post, className = '' }: { post: object; className?: string }) {
  const t = useT('reviews')
  const freshness = (post as FreshnessCarrier).freshness
  if (!freshness?.stale || !freshness.year) return null
  return (
    <span
      title={t('freshness.staleHint')}
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-[var(--surface-muted,#f1f5f9)] px-2 py-0.5 text-[11px] font-semibold text-[var(--muted-foreground)] ${className}`}
    >
      {t('freshness.stale', { year: freshness.year })}
    </span>
  )
}

/** One-line hint under a stale review's title (detail screens). */
export function ReviewFreshnessHint({ post }: { post: object }) {
  const t = useT('reviews')
  const freshness = (post as FreshnessCarrier).freshness
  if (!freshness?.stale || !freshness.year) return null
  return (
    <p className='mt-2 flex flex-wrap items-center gap-2 px-1 text-[12.5px] text-[var(--muted-foreground)] sm:px-0'>
      <ReviewFreshnessBadge post={post} />
      <span>{t('freshness.staleHint')}</span>
    </p>
  )
}

export function ReviewLockNotice({ post }: { post: object }) {
  const t = useT('reviews')
  const href = useCityPath()
  const locked = post as { bodyLocked?: boolean; lockReason?: string; premiumLocked?: boolean }
  if (!locked.bodyLocked || locked.premiumLocked || locked.lockReason !== 'verification') return null
  return (
    <div className='mb-4 rounded-2xl bg-[var(--surface)] px-4 py-4 text-center ring-1 ring-[var(--border)]'>
      <p className='text-[15px] font-semibold text-[var(--foreground)]'>🔒 {t('freshness.lockTitle')}</p>
      <p className='mt-1 text-[13px] leading-relaxed text-[var(--muted-foreground)]'>{t('freshness.lockBody')}</p>
      <Link
        href={`${href('/me')}?verify=identity`}
        className='mt-3 inline-flex min-h-[40px] items-center rounded-xl bg-[var(--brand)] px-4 text-[14px] font-semibold text-white'
      >
        {t('freshness.lockCta')}
      </Link>
    </div>
  )
}

export function PostingGuidelines({ className = '' }: { className?: string }) {
  const t = useT('reviews')
  const lines = ['ownExperience', 'noConfidential', 'noPersonalInfo', 'noDefamation'] as const
  return (
    <aside
      className={`rounded-2xl bg-[var(--surface)] px-4 py-3 text-[12.5px] leading-relaxed text-[var(--muted-foreground)] ring-1 ring-[var(--border)] ${className}`}
    >
      <p className='text-[13px] font-semibold text-[var(--foreground)]'>{t('guidelines.title')}</p>
      <ul className='mt-1 list-disc space-y-0.5 pl-4'>
        {lines.map((key) => (
          <li key={key}>{t(`guidelines.${key}`)}</li>
        ))}
      </ul>
    </aside>
  )
}
