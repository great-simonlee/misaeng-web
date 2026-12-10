'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'

import { useAuth } from '@hooks/useAuth'
import { useCity } from '@hooks/useCity'
import { hrefForCommunityPost } from '@lib/constants/cities'
import { useT } from '@lib/i18n/client'
import { UserAvatar } from '@components'
import { useCommunityFormat } from '@widgets/nyc/CommunityPostCard'

import { feedPhotos, feedPlainText, feedTitle, type FeedPost } from './feedApi'
import { CommentIcon, FeedSprout, HeartIcon } from './FeedIcons'
import { FeedAttachmentCard, FeedAuthorLine, FeedPhotoStrip, FeedQuestionBadges } from './FeedParts'
import { FeedPoll } from './FeedPoll'

/** One post in the feed: writer › topic + time, text (up to 8 lines), photos / poll / attachment, like + comment counts */
export function FeedCard({ post }: { post: FeedPost }) {
  const city = useCity()
  const router = useRouter()
  const format = useCommunityFormat()
  const t = useT('community')
  const href = hrefForCommunityPost(post, city)
  const text = feedPlainText(post)
  const title = feedTitle(post, text)
  const photos = post.poll || post.attachment ? [] : feedPhotos(post)

  return (
    <article
      className='cursor-pointer px-4 py-3.5 transition-colors hover:bg-[#fafbfc] sm:px-5'
      onClick={(event) => {
        // Text selection / inner links and buttons handle their own clicks
        if (window.getSelection()?.toString()) return
        if ((event.target as HTMLElement).closest('a,button')) return
        router.push(href)
      }}
    >
      <FeedAuthorLine post={post} compact />
      <div className='mt-2 pl-[42px]'>
        <Link href={href} className='block space-y-1.5 outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)]/30'>
          {post.isQuestion ? <FeedQuestionBadges resolved={Boolean(post.adoptedCommentId)} compact /> : null}
          {title ? (
            <p className='text-[15px] font-semibold leading-snug tracking-[-0.02em] text-[var(--foreground)]'>{title}</p>
          ) : null}
          {text ? (
            <p
              className='line-clamp-[8] whitespace-pre-line break-words text-[14px] leading-[1.55] text-[var(--foreground)]'
            >
              {text}
            </p>
          ) : null}
        </Link>
        {post.poll ? (
          <div className='mt-2.5'>
            <FeedPoll post={post} compact />
          </div>
        ) : null}
        {post.attachment ? <FeedAttachmentCard attachment={post.attachment} className='mt-2.5' /> : null}
        {photos.length > 0 ? <FeedPhotoStrip photos={photos} className='mt-2.5' /> : null}
        <div className='mt-2.5 flex items-center gap-4 text-[12px] text-[var(--muted)]'>
          <span className='inline-flex items-center gap-1' aria-label={t('feed.like')}>
            <HeartIcon size={15} />
            <span className='tabular-nums'>{format.count(post.recommendCount)}</span>
          </span>
          <span className='inline-flex items-center gap-1' aria-label={t('feed.comments')}>
            <CommentIcon size={15} />
            <span className='tabular-nums'>{format.count(post.commentCount)}</span>
          </span>
        </div>
      </div>
    </article>
  )
}

/** Top of the feed: my photo, nickname and "궁금한 거, 자랑하고 싶은 거 뭐든지!" with the sprout — opens the composer */
export function FeedComposerEntry({ href }: { href: string }) {
  const t = useT('community')
  const { user, avatarURL, avatarName, nickname } = useAuth()
  return (
    <Link
      href={href}
      aria-label={t('feed.composerAria')}
      className='flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-[#fafbfc] active:bg-[#f5f6f8] sm:px-5'
    >
      <UserAvatar photoURL={user ? avatarURL : null} name={user ? avatarName : null} size='lg' className='shrink-0' />
      <span className='min-w-0 flex-1'>
        {user && nickname ? (
          <span className='block truncate text-[13px] font-semibold text-[var(--foreground)]'>{nickname}</span>
        ) : null}
        <span className='block truncate text-[14px] text-[var(--muted)]'>{t('feed.composerPrompt')}</span>
      </span>
      <FeedSprout size={28} className='shrink-0' />
    </Link>
  )
}
