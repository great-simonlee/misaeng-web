'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useState, type MouseEvent } from 'react'

import { AuthorBadges, PhotoLightbox, UserAvatar } from '@components'
import { useCityPath } from '@hooks/useCity'
import type { AttachmentKind, AttachmentView } from '@lib/community/attachment'
import { useT } from '@lib/i18n/client'
import { cn } from '@lib'
import { useCommunityFormat } from '@widgets/nyc/CommunityPostCard'

import type { FeedPost } from './feedApi'
import { feedTopicLabel } from './feedTopics'
import { CheckIcon, ChevronRightIcon, FeedTopicIcon, QuestionIcon } from './FeedIcons'

/** "name › topic": a thin chevron, then the topic's icon and label, muted, on one line (truncates, never wraps) */
export function FeedTopicLabel({ value, compact = false }: { value: string; compact?: boolean }) {
  const t = useT('community')
  return (
    <span className='flex min-w-0 items-center gap-1.5 text-[var(--muted-foreground)]'>
      <ChevronRightIcon size={compact ? 9 : 10} className='shrink-0 text-[var(--slate-muted)]' />
      <span className='flex min-w-0 items-center gap-[3px]'>
        <FeedTopicIcon value={value} size={compact ? 12 : 13} strokeWidth={2} className='shrink-0' />
        <span className={cn('truncate font-medium', compact ? 'text-[12px]' : 'text-[13px]')}>
          {feedTopicLabel(value, t)}
        </span>
      </span>
    </span>
  )
}

/** Photo + nickname › topic + time; legacy anonymous posts show 익명 (with the writer's badge kind) */
export function FeedAuthorLine({ post, compact = false }: { post: FeedPost; compact?: boolean }) {
  const t = useT('community')
  const format = useCommunityFormat()
  const author = post.author ?? null
  const topic = post.location?.trim() ?? ''
  return (
    <div className='flex min-w-0 items-center gap-2.5'>
      {author ? (
        <UserAvatar photoURL={author.avatarUrl} name={author.nickname} size={compact ? 'sm' : 'md'} className='shrink-0' />
      ) : (
        <UserAvatar muted size={compact ? 'sm' : 'md'} className='shrink-0' />
      )}
      <div className='min-w-0 flex-1'>
        <div className='flex min-w-0 items-center gap-1.5'>
          <span
            className={cn(
              'shrink-0 truncate font-semibold text-[var(--foreground)]',
              compact ? 'max-w-[55%] text-[13px]' : 'max-w-[60%] text-[14px]',
            )}
          >
            {author ? author.nickname : t('feed.anonymous')}
          </span>
          {!author && post.anonBadgeKind ? <AuthorBadges anonKind={post.anonBadgeKind} /> : null}
          {/* owner 12-24: 학교 인증(학교 이름) / 직장인 인증 = 진한 체크 배지, 인증 전 = 회색 "학교 미인증" · "직장 미인증" */}
          {author ? (
            <AuthorBadges
              schoolId={post.authorSchoolId}
              schoolName={post.authorSchoolName}
              workplaceVerified={post.authorWorkplaceVerified}
              workplaceUnverified={post.authorWorkplaceUnverified}
              schoolUnverified={post.authorSchoolUnverified}
            />
          ) : null}
          {topic ? <FeedTopicLabel value={topic} compact={compact} /> : null}
        </div>
        <time className={cn('block text-[var(--muted)]', compact ? 'text-[11px]' : 'text-[12px]')}>
          {format.relativeTime(post.createdAt)}
        </time>
      </div>
    </div>
  )
}

/** "질문" (brand soft pill) and, once an answer is adopted, "해결됨 ✓" (green) */
export function FeedQuestionBadges({
  resolved,
  compact = false,
}: {
  resolved: boolean
  compact?: boolean
}) {
  const t = useT('community')
  const pill = cn(
    'inline-flex items-center gap-[3px] rounded-full px-2 font-semibold ring-1 ring-inset',
    compact ? 'h-5 text-[11px]' : 'h-[22px] text-[12px]',
  )
  return (
    <div className='flex items-center gap-1.5'>
      <span className={cn(pill, 'bg-[var(--brand-soft)] text-[var(--brand-deep)] ring-[rgb(var(--brand-rgb)/0.18)]')}>
        <QuestionIcon filled size={compact ? 11 : 12} />
        {t('feed.question.badge')}
      </span>
      {resolved ? (
        <span className={cn(pill, 'bg-emerald-50 text-emerald-600 ring-emerald-600/20')}>
          {t('feed.question.resolved')}
          <CheckIcon size={compact ? 10 : 11} />
        </span>
      ) : null}
    </div>
  )
}

/** One photo full width; two or more side by side, scrolling sideways (Threads-style). Tap → full screen. */
export function FeedPhotoStrip({ photos, className }: { photos: string[]; className?: string }) {
  const [viewer, setViewer] = useState<number | null>(null)
  if (photos.length === 0) return null
  const open = (event: MouseEvent, index: number) => {
    event.preventDefault()
    event.stopPropagation()
    setViewer(index)
  }
  return (
    <div className={className}>
      {photos.length === 1 ? (
        <button
          type='button'
          onClick={(event) => open(event, 0)}
          className='relative block h-[260px] w-full overflow-hidden rounded-[14px] bg-[#f2f3f5] ring-1 ring-inset ring-black/[0.06] sm:h-[320px]'
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- member photo (any host) */}
          <img src={photos[0]} alt='' loading='lazy' className='absolute inset-0 size-full object-cover' />
        </button>
      ) : (
        <div className='-mr-4 flex snap-x gap-1.5 overflow-x-auto pr-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'>
          {photos.map((url, index) => (
            <button
              key={`${url}-${index}`}
              type='button'
              onClick={(event) => open(event, index)}
              className='relative h-[240px] w-[190px] shrink-0 snap-start overflow-hidden rounded-[14px] bg-[#f2f3f5] ring-1 ring-inset ring-black/[0.06]'
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- member photo (any host) */}
              <img src={url} alt='' loading='lazy' className='absolute inset-0 size-full object-cover' />
            </button>
          ))}
        </div>
      )}
      <PhotoLightbox
        open={viewer != null}
        items={photos.map((imageUrl, index) => ({ id: `p${index}`, imageUrl }))}
        index={viewer ?? 0}
        onClose={() => setViewer(null)}
        onIndexChange={setViewer}
      />
    </div>
  )
}

const ATTACHMENT_LABEL_KEYS: Record<AttachmentKind, string> = {
  housing: 'feed.attachment.housing',
  job: 'feed.attachment.job',
  food: 'feed.attachment.food',
  company: 'feed.attachment.company',
  post: 'feed.attachment.post',
}

/** Web page of an attached Misaeng item (the apps use the snapshot's misaeng:// deepLink) */
function attachmentPath(kind: AttachmentKind, id: string, board?: string): string {
  const safe = encodeURIComponent(id)
  // 피드에도 공유: the original post on its board (/food/<id>, /marketplace/<id>, /job-review/<id>, /status/<id>)
  if (kind === 'post') return `/${board === 'cpt-opt' ? 'status' : board || 'food'}/${safe}`
  if (kind === 'housing') return `/housing/${safe}`
  if (kind === 'job') return `/companies/postings/${safe}`
  if (kind === 'food') return `/food/${safe}`
  return `/companies/${safe}`
}

/**
 * The attached Misaeng item (매물 / 채용 / 맛집 / 회사): tiny Misaeng logo + kind, 56px thumbnail, title, subtitle;
 * links to the item. `missing` → a muted "더 이상 볼 수 없는 항목이에요" card.
 */
export function FeedAttachmentCard({ attachment, className }: { attachment: AttachmentView; className?: string }) {
  const t = useT('community')
  const href = useCityPath()
  const label = (
    <span className='flex items-center gap-1 text-[11px] font-semibold text-[var(--brand)]'>
      <Image src='/img/app_icon.png' alt='' width={14} height={14} className='rounded-[4px]' />
      {'label' in attachment && attachment.label ? attachment.label : t(ATTACHMENT_LABEL_KEYS[attachment.kind])}
    </span>
  )
  if ('missing' in attachment) {
    return (
      <div className={cn('rounded-2xl bg-[#f6f7f9] px-3.5 py-3 ring-1 ring-inset ring-black/[0.05]', className)}>
        {label}
        <p className='mt-1 text-[13px] text-[var(--muted)]'>{t('feed.attachment.missing')}</p>
      </div>
    )
  }
  return (
    <Link
      href={href(attachmentPath(attachment.kind, attachment.id, attachment.board))}
      onClick={(event) => event.stopPropagation()}
      className={cn(
        'flex items-center gap-3 rounded-2xl bg-white p-2.5 pr-3.5 ring-1 ring-inset ring-black/[0.08] transition hover:bg-[#fafbfc]',
        className,
      )}
    >
      <span className='relative size-14 shrink-0 overflow-hidden rounded-xl bg-[#f2f3f5]'>
        {attachment.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- item photo (any host)
          <img src={attachment.imageUrl} alt='' loading='lazy' className='absolute inset-0 size-full object-cover' />
        ) : (
          <Image src='/img/app_icon.png' alt='' fill sizes='56px' className='object-cover opacity-80' />
        )}
      </span>
      <span className='min-w-0 flex-1'>
        {label}
        <span className='mt-0.5 block truncate text-[14px] font-semibold text-[var(--foreground)]'>{attachment.title}</span>
        {attachment.subtitle ? (
          <span className='block truncate text-[12px] text-[var(--muted)]'>{attachment.subtitle}</span>
        ) : null}
      </span>
      <ChevronRightIcon size={12} className='shrink-0 text-[var(--slate-muted)]' />
    </Link>
  )
}
