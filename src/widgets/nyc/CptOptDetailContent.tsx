'use client'

import type { ReactNode } from 'react'

import Link from 'next/link'

import { useCity } from '@hooks/useCity'
import { hrefForCommunityPost } from '@lib/constants/cities'
import {
  CPT_OPT_TIMELINE_FIELDS,
  formatCptOptDate,
  getCptOptTypeStyle,
  getLatestTimelineEntryId,
  getTimelineEntryPreview,
  sortTimelineByDate,
} from '@lib/community/cptOpt'
import { htmlToPlainText } from '@lib/community/html'
import { useFormat, useLocale, useT } from '@lib/i18n/client'
import type { CommunityPost } from '@/types/nyc'
import { BoardSurface } from '@widgets/nyc/BoardPageShell'
import { CptOptActivityMeta } from '@widgets/nyc/CptOptActivityMeta'
import { CptOptTypeBadge, CptOptTypeChip } from '@widgets/nyc/CptOptTypeBadge'
import { CommunityRichBody } from '@widgets/nyc/CommunityRichBody'
import { CommunityPostFooter } from '@widgets/nyc/CommunityPostFooter'
import { CreditReviewRequestCard } from '@widgets/nyc/CreditReviewRequestCard'
import { TIMELINE_FIELD_COLORS, TimelineAccordion, type TimelineStepField } from '@widgets/nyc/TimelineAccordion'
import { ReviewAuthorRow } from '@widgets/nyc/ReviewAuthorRow'
import { ReviewTipsNote } from '@widgets/nyc/ReviewTipsNote'
import { MISAENG_DESIGN } from '@lib/brand/design'
import { formatReviewPeriod } from '@lib/community/reviewPeriod'
import { TimelineFieldGrid } from '@widgets/nyc/TimelineFieldGrid'
import type { NycCommunityBoardId } from '@lib/constants/nyc'
import { ReviewFreshnessHint } from '@widgets/nyc/protect/ReviewProtection'

/** Misaeng rail: each fact's colour; a short 결과 is the pill beside the step's name (same as the app) */
const RAIL_FIELD: Record<string, Pick<TimelineStepField, 'color' | 'role'>> = {
  stageLabel: { color: TIMELINE_FIELD_COLORS.blue },
  prepared: { color: TIMELINE_FIELD_COLORS.blue },
  submitted: { color: TIMELINE_FIELD_COLORS.purple },
  resultReceived: { color: TIMELINE_FIELD_COLORS.red, role: 'result' },
  nextStep: { color: TIMELINE_FIELD_COLORS.green },
}

type CptOptDetailContentProps = {
  post: CommunityPost
  boardId: NycCommunityBoardId
  boardTitle: string
  isAuthor: boolean
  onDelete: () => void
  /** 번역 표시 + 원문 보기 (번역된 글일 때만 그려진다) */
  translationNotice?: ReactNode
  /** 원문/번역 글자의 언어 (lang 속성) */
  contentLang?: string
}

export function CptOptDetailContent({
  post,
  boardId,
  isAuthor,
  onDelete,
  translationNotice,
  contentLang,
}: CptOptDetailContentProps) {
  const city = useCity()
  const t = useT('reviews')
  const locale = useLocale()
  const format = useFormat()
  const tipsHtml = (() => {
    const html = post.contentHtml?.trim() || ''
    if (html && htmlToPlainText(html)) return html
    const tips = post.cptOptTips?.trim() || ''
    if (!tips) return ''
    return `<p>${tips
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('\n', '<br />')}</p>`
  })()
  const timeline = sortTimelineByDate(post.cptOptTimeline || [])
  const typeStyle = getCptOptTypeStyle(post.cptOptType)
  const latestEntryId = getLatestTimelineEntryId(timeline)
  const period = formatReviewPeriod(timeline.map((entry) => entry.date))

  const accordionItems = timeline.map((entry, index) => {
    const hasReview = Boolean(htmlToPlainText(entry.stageReviewHtml || ''))
    const fieldItems = CPT_OPT_TIMELINE_FIELDS.map((field) => ({
      key: field.key,
      label: t(`cptOpt.fields.${field.key}.shortLabel`),
      value: entry[field.key],
      rowClass: field.rowClass,
      labelClass: field.labelClass,
    }))
    return {
      id: entry.id,
      stepNumber: index + 1,
      title: entry.date
        ? formatCptOptDate(entry.date, { locale })
        : t('detail.noDate'),
      isLatest: entry.id === latestEntryId,
      preview: getTimelineEntryPreview(entry) || null,
      hasReview,
      date: entry.date,
      // The step's own name first when it has one, else the first fact reads as the name
      fields: [
        ...(entry.stageLabel?.trim()
          ? [{ key: 'stageLabel', label: t('cptOpt.fields.stageLabel.shortLabel'), value: entry.stageLabel }]
          : []),
        ...fieldItems,
      ].map((field) => ({
        key: field.key,
        label: field.label,
        value: field.value,
        color: RAIL_FIELD[field.key]?.color ?? TIMELINE_FIELD_COLORS.blue,
        role: RAIL_FIELD[field.key]?.role,
      })),
      reviewHtml: entry.stageReviewHtml,
      body: (
        <>
          {entry.stageLabel?.trim() ? (
            <p className='mb-2.5 text-[15px] font-bold text-[var(--foreground)]'>
              {entry.stageLabel.trim()}
            </p>
          ) : null}
          <TimelineFieldGrid items={fieldItems} />
          {hasReview ? (
            <div className='mt-3 rounded-xl bg-[#fafbfc] px-3.5 py-3 ring-1 ring-black/[0.05] sm:px-4 sm:py-3.5'>
              <p className='text-[11px] font-semibold text-[var(--muted)]'>
                {t('detail.stageReview')}
              </p>
              <CommunityRichBody
                html={entry.stageReviewHtml}
                className='mt-1.5 text-[14px] leading-[1.65] text-[var(--foreground)] sm:text-[15px]'
              />
            </div>
          ) : null}
        </>
      ),
    }
  })

  return (
    <article>
      {isAuthor ? (
        <div className='mb-5 px-1 sm:px-0'>
          <BoardSurface className='flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5'>
            <div>
              <p className='text-[13px] font-semibold text-[var(--foreground)]'>
                {t('cptOpt.detail.authorTitle')}
              </p>
              <p className='mt-0.5 text-[12px] leading-relaxed text-[var(--muted)]'>
                {t('cptOpt.detail.authorBody')}
              </p>
            </div>
            <Link
              href={hrefForCommunityPost(post, city, 'edit')}
              className='inline-flex h-10 shrink-0 items-center justify-center rounded-full bg-[var(--brand)] px-4 text-[13px] font-semibold text-white touch-manipulation transition hover:bg-[var(--brand-hover)]'
            >
              {t('cptOpt.detail.addEntry')}
            </Link>
          </BoardSurface>
        </div>
      ) : null}

      {isAuthor ? (
        <div className='mb-5 px-1 sm:px-0'>
          <CreditReviewRequestCard
            post={post}
            boardId={boardId}
            isAuthor={isAuthor}
          />
        </div>
      ) : null}

      {MISAENG_DESIGN ? (
        // Slim line: the type chip and the period on the right (the step count is the section title below)
        <div className='mb-3 flex items-center gap-2 px-1 sm:px-0'>
          <CptOptTypeChip type={post.cptOptType} size='md' />
          <span className='flex-1' />
          {period ? (
            <span className='inline-flex min-w-0 items-center gap-1 text-[12px] tabular-nums text-[var(--muted)]'>
              <CalendarIcon />
              <span className='truncate'>{period}</span>
            </span>
          ) : null}
        </div>
      ) : null}

      <h1 lang={contentLang} className='px-1 text-[1.55rem] font-semibold leading-[1.25] tracking-[-0.035em] text-[var(--foreground)] sm:px-0 sm:text-[1.9rem]'>
        {post.title}
      </h1>

      {translationNotice ? <div className='mt-1.5 px-1 sm:px-0'>{translationNotice}</div> : null}
      <ReviewFreshnessHint post={post} />

      {MISAENG_DESIGN ? (
        <ReviewAuthorRow
          post={post}
          boardId='status'
          loginNext={hrefForCommunityPost(post, city)}
          className='mx-1 sm:mx-0'
          meta={
            <>
              <CptOptActivityMeta createdAt={post.createdAt} updatedAt={post.updatedAt} compact className='!text-[12px]' />
              <span className='text-black/20' aria-hidden>
                ·
              </span>
              <span>{t('detail.views', { views: formatViewCount(format.number, post.viewCount) })}</span>
            </>
          }
        />
      ) : (
      <div className='mt-2.5 flex flex-wrap items-center gap-x-1.5 gap-y-1.5 px-1 text-[12px] text-[var(--muted)] sm:px-0'>
        <CptOptTypeBadge type={post.cptOptType} />
        <span className='text-black/20' aria-hidden>
          ·
        </span>
        <CptOptActivityMeta
          createdAt={post.createdAt}
          updatedAt={post.updatedAt}
          compact
        />
        <span className='text-black/20' aria-hidden>
          ·
        </span>
        <span>
          {t('detail.views', {
            views: formatViewCount(format.number, post.viewCount),
          })}
        </span>
      </div>
      )}

      {timeline.length > 0 && MISAENG_DESIGN ? (
        <section className='mt-8'>
          <TimelineAccordion
            title={t('cptOpt.detail.timelineTitle', { count: timeline.length })}
            items={accordionItems}
            accentColor={typeStyle.accent}
            softColor={typeStyle.soft}
          />
        </section>
      ) : timeline.length > 0 ? (
        <section className='mt-8'>
          <SectionLabel>
            {t('cptOpt.detail.timelineTitle', { count: timeline.length })}
          </SectionLabel>
          <p className='mt-1.5 px-1 text-[12px] text-[var(--muted)] sm:px-0'>
            {t('detail.accordionHint')}
          </p>
          <TimelineAccordion
            className='mt-4 px-1 sm:px-0'
            items={accordionItems}
            accentColor={typeStyle.accent}
            softColor={typeStyle.soft}
          />
        </section>
      ) : null}

      {tipsHtml && MISAENG_DESIGN ? (
        <div className='mt-6'>
          <ReviewTipsNote title={t('cptOpt.detail.tipsTitle')} html={tipsHtml} />
        </div>
      ) : tipsHtml ? (
        <section className='mt-8'>
          <SectionLabel>{t('cptOpt.detail.tipsTitle')}</SectionLabel>
          <BoardSurface className='mt-4 overflow-hidden'>
            <div className='flex gap-3 bg-[#fffbeb] p-4 sm:p-5'>
              <span
                className='inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-[#fef3c7] text-[15px]'
                aria-hidden
              >
                ⚠️
              </span>
              <div className='min-w-0 flex-1'>
                <CommunityRichBody
                  html={tipsHtml}
                  className='!text-[13px] !leading-[1.65] text-[var(--foreground)]'
                />
              </div>
            </div>
          </BoardSurface>
        </section>
      ) : null}

      <div className='mt-8'>
        <CommunityPostFooter
          post={post}
          boardId={boardId}
          anonymous={false}
          isAuthor={isAuthor}
          loginNext={hrefForCommunityPost(post, city)}
          editLabel={t('detail.editLabel')}
          onDelete={onDelete}
          showRecommend={!MISAENG_DESIGN}
        />
      </div>
    </article>
  )
}

/** 1만 이상은 축약 (10K / 1만) */
function formatViewCount(
  formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string,
  value: number,
) {
  const n = Math.max(0, Math.floor(Number(value) || 0))
  if (n >= 10_000) {
    return `${formatNumber(n, { notation: 'compact', maximumFractionDigits: 0 })}+`
  }
  return formatNumber(n)
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <h2 className='flex items-center gap-3 px-1 text-[13px] font-semibold tracking-wide text-[var(--muted)] sm:px-0'>
      {children}
      <span className='h-px flex-1 bg-black/[0.06]' aria-hidden />
    </h2>
  )
}

function CalendarIcon() {
  return (
    <svg viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2' className='size-3 shrink-0' aria-hidden>
      <rect x='3.5' y='5' width='17' height='15.5' rx='2.5' />
      <path strokeLinecap='round' d='M3.5 10h17M8 3v4M16 3v4' />
    </svg>
  )
}
