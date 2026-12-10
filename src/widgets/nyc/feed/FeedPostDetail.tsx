'use client'

import Link from 'next/link'
import { useState, type ReactNode } from 'react'

import { useCity } from '@hooks/useCity'
import { hrefForCommunityPost } from '@lib/constants/cities'
import { useT } from '@lib/i18n/client'
import type { CommunityPost } from '@/types/nyc'
import { CommunityBlockAction } from '@widgets/nyc/CommunityBlockAction'
import { CommunityCommentsSection } from '@widgets/nyc/CommunityCommentsSection'
import { CommunityPostReportAction } from '@widgets/nyc/CommunityPostReportAction'
import { CommunityRichBody } from '@widgets/nyc/CommunityRichBody'
import { CopyLinkButton } from '@widgets/nyc/CopyLinkButton'
import { PostLikeButton } from '@widgets/nyc/PostLikeButton'

import { feedPlainText, feedTitle, type FeedPost } from './feedApi'
import { FeedAttachmentCard, FeedAuthorLine, FeedPhotoStrip, FeedQuestionBadges } from './FeedParts'
import { FeedPoll } from './FeedPoll'

/**
 * 피드 글 (owner 12-10, Misaeng web — same as the app's post screen): writer › topic + time, question badges, the text,
 * photos / poll / attachment, like · share · report, then comments. On a question the asker can adopt one answer
 * (pinned on top in a green box, undo within 10 minutes).
 */
export function FeedPostDetail({
  post: storedPost,
  isAuthor,
  onDelete,
  translationNotice,
  contentLang,
}: {
  post: CommunityPost
  isAuthor: boolean
  onDelete: () => void
  translationNotice?: ReactNode
  contentLang?: string
}) {
  const t = useT('community')
  const city = useCity()
  const post = storedPost as unknown as FeedPost
  const [adoption, setAdoption] = useState<{ id: string | null; at: number | null } | null>(null)
  const adoptedCommentId = adoption ? adoption.id : (post.adoptedCommentId ?? null)
  const adoptedAt = adoption ? adoption.at : (post.adoptedAt ?? null)
  const loginNext = hrefForCommunityPost(post, city)
  const text = feedPlainText(post)
  const title = feedTitle(post, text)
  // The body shows its own inline images; the uploaded photos come from the gallery
  const photos =
    post.poll || post.attachment
      ? []
      : (post.galleryPhotos ?? []).map((photo) => photo.imageUrl).filter(Boolean).length > 0
        ? (post.galleryPhotos ?? []).map((photo) => photo.imageUrl).filter(Boolean)
        : post.thumbnailUrl && !(post.contentHtml || '').includes(post.thumbnailUrl)
          ? [post.thumbnailUrl]
          : []
  const bodyHtml = post.contentHtml || `<p>${post.description}</p>`

  return (
    <>
      <article className='bg-white px-4 py-4 sm:rounded-2xl sm:px-6 sm:py-5 sm:ring-1 sm:ring-black/[0.05]'>
        <div className='flex items-start gap-2'>
          <div className='min-w-0 flex-1'>
            <FeedAuthorLine post={post} />
          </div>
          {isAuthor ? (
            <div className='flex shrink-0 items-center gap-0.5 text-[12px]'>
              <Link
                href={hrefForCommunityPost(post, city, 'edit')}
                className='rounded-lg px-2 py-1 font-medium text-[var(--muted-foreground)] hover:bg-black/[0.04] hover:text-[var(--foreground)]'
              >
                {t('detail.edit')}
              </Link>
              <button
                type='button'
                onClick={onDelete}
                className='rounded-lg px-2 py-1 font-medium text-red-600/90 hover:bg-red-50 hover:text-red-700'
              >
                {t('detail.delete')}
              </button>
            </div>
          ) : null}
        </div>

        <div className='mt-3 space-y-2'>
          {post.isQuestion ? <FeedQuestionBadges resolved={Boolean(adoptedCommentId)} /> : null}
          {title ? (
            <h1 lang={contentLang} className='text-[17px] font-semibold leading-snug tracking-[-0.02em] text-[var(--foreground)]'>
              {title}
            </h1>
          ) : (
            <h1 className='sr-only'>{post.title}</h1>
          )}
          {translationNotice}
          <div lang={contentLang} className='text-[15px]'>
            <CommunityRichBody html={bodyHtml} />
          </div>
        </div>

        {post.poll ? (
          <div className='mt-4'>
            <FeedPoll post={post} />
          </div>
        ) : null}
        {post.attachment ? <FeedAttachmentCard attachment={post.attachment} className='mt-4' /> : null}
        {photos.length > 0 ? <FeedPhotoStrip photos={photos} className='mt-4' /> : null}

        <div className='mt-4 flex flex-wrap items-center gap-2 border-t border-black/[0.05] pt-3.5'>
          <PostLikeButton kind='community' id={post.id} boardId='anonymous' variant='pill' />
          <CopyLinkButton variant='pill' />
          <span className='flex-1' />
          {!isAuthor ? (
            <div className='flex items-center gap-3'>
              <CommunityPostReportAction postId={post.id} boardId='anonymous' loginNext={loginNext} />
              <CommunityBlockAction postId={post.id} onBlocked={() => window.location.reload()} />
            </div>
          ) : null}
        </div>
      </article>

      <CommunityCommentsSection
        postId={post.id}
        boardId='anonymous'
        anonymousBoard
        loginNext={loginNext}
        question={
          post.isQuestion
            ? {
                isAsker: isAuthor,
                adoptedCommentId,
                adoptedAt,
                onChange: (id, at) => setAdoption({ id, at }),
              }
            : undefined
        }
      />
    </>
  )
}
