'use client'

import { useRouter } from 'next/navigation'
import type { FormEvent } from 'react'
import { useEffect, useState } from 'react'

import { LoadingState, TipTapEditor } from '@components'
import { useCity, useCityPath } from '@hooks/useCity'
import { useRequireAuth } from '@hooks/useRequireAuth'
import { getErrorMessage, useToast } from '@hooks/useToast'
import { cityLoginPath, hrefForCommunityPost } from '@lib/constants/cities'
import {
  createCommunityPostRequest,
  fetchCommunityPost,
  localizeCommunityError,
  updateCommunityPostRequest,
} from '@lib/community/client'
import { COMMUNITY_BODY_MAX } from '@lib/community/food'
import { htmlToPlainText } from '@lib/community/html'
import { canWriteOnBoard, isAccountSuspended } from '@lib/community/schoolGate'
import {
  clearWriteDraft,
  loadWriteDraft,
  saveWriteDraft,
} from '@lib/community/writeDraft'
import {
  ANONYMOUS_TITLE_MAX,
  ANONYMOUS_TOPICS,
  anonymousTopicKey,
} from '@lib/constants/anonymousTopics'
import {
  communityBoardKey,
  isAnonymousBoard,
  type NycCommunityBoardId,
} from '@lib/constants/nyc'
import { useFormat, useT } from '@lib/i18n/client'
import { CommunityWritingGuidelines } from '@widgets/nyc/CommunityWritingGuidelines'
import { WriteAsideCard, WriteColumns, WritePageHeader, WriteStepCard, WriteSubmitCard, writeSubmitClass } from '@widgets/nyc/WriteFormLayout'
import { WriteGuideButton } from '@widgets/nyc/WriteGuideButton'
import { BoardBackLink, BoardPageShell } from '@widgets/nyc/BoardPageShell'
import { BoardQuickChip } from '@widgets/nyc/BoardListToolbar'
import {
  AnonymousWriteOrientationModal,
  useAnonymousWriteOrientation,
} from '@widgets/nyc/CptOptWriteOrientationModal'
import { AccountSuspendedNotice } from '@widgets/nyc/AccountSuspendedNotice'
import { SchoolVerificationRequired } from '@widgets/nyc/SchoolVerificationRequired'
import { PostingGuidelines } from '@widgets/nyc/protect/ReviewProtection'

type AnonymousWriteDraft = {
  postTitle: string
  contentHtml: string
  topic: string
}

interface AnonymousWriteScreenProps {
  title: string
  editPostId?: string
}

export function AnonymousWriteScreen({
  title,
  editPostId,
}: AnonymousWriteScreenProps) {
  const t = useT('community')
  const tCommon = useT('common')
  const fmt = useFormat()
  const city = useCity()
  const href = useCityPath()
  const boardId: NycCommunityBoardId = 'anonymous'
  const topicLabel = (value: string) => {
    const key = anonymousTopicKey(value)
    return key ? t(key) : value
  }
  const isEdit = Boolean(editPostId)
  const loginNext = editPostId
    ? href(`/${boardId}/${editPostId}/edit`)
    : href(`/${boardId}/new`)
  const { user, profile, loading, isAuthenticated } = useRequireAuth(loginNext)
  const { error: toastError, success } = useToast()
  const router = useRouter()

  const [submitting, setSubmitting] = useState(false)
  const [loadingEdit, setLoadingEdit] = useState(Boolean(editPostId))
  const [postTitle, setPostTitle] = useState('')
  const [contentHtml, setContentHtml] = useState('')
  const [topic, setTopic] = useState('')
  /** 질문·자유: 기본 익명, 고르면 닉네임·프로필·인증 배지를 보인다 */
  const [showNickname, setShowNickname] = useState(false)
  const [draftHydrated, setDraftHydrated] = useState(isEdit)
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null)
  const orientation = useAnonymousWriteOrientation(!isEdit)

  useEffect(() => {
    if (isEdit || !user?.uid) return
    const stored = loadWriteDraft<AnonymousWriteDraft>(
      'anonymous',
      city,
      user.uid,
    )
    if (stored) {
      setPostTitle(stored.data.postTitle ?? '')
      setContentHtml(stored.data.contentHtml ?? '')
      setTopic(stored.data.topic ?? '')
      setDraftSavedAt(stored.savedAt)
    }
    setDraftHydrated(true)
  }, [city, isEdit, user?.uid])

  useEffect(() => {
    if (!editPostId || !user?.uid) return
    let cancelled = false
    ;(async () => {
      try {
        const post = await fetchCommunityPost(editPostId)
        if (cancelled) return
        if (!post || !isAnonymousBoard(post.categoryId)) {
          toastError(t('write.errors.postNotFound'))
          router.replace(href('/me/posts'))
          return
        }
        if (post.authorUid !== user.uid) {
          toastError(t('write.errors.noEditPermission'))
          router.replace(hrefForCommunityPost(post, city))
          return
        }
        setPostTitle(post.title.slice(0, ANONYMOUS_TITLE_MAX))
        setContentHtml(post.contentHtml)
        setTopic(post.location)
        setShowNickname(post.showNickname === true)
      } catch (err) {
        if (!cancelled) {
          toastError(
            getErrorMessage(
              localizeCommunityError(err, t),
              t('detail.loadFailed'),
            ),
          )
          router.replace(href('/me/posts'))
        }
      } finally {
        if (!cancelled) setLoadingEdit(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [city, editPostId, href, user?.uid, router, t, toastError])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!user?.email) {
      toastError(t('errors.loginRequired'))
      router.replace(cityLoginPath(city, loginNext))
      return
    }

    const trimmedTitle = postTitle.trim()
    if (!trimmedTitle) {
      toastError(t('write.errors.titleRequired'))
      return
    }
    if (trimmedTitle.length > ANONYMOUS_TITLE_MAX) {
      toastError(t('write.errors.titleTooLong', { max: ANONYMOUS_TITLE_MAX }))
      return
    }

    const plain = htmlToPlainText(contentHtml)
    if (!plain) {
      toastError(t('write.errors.bodyRequired'))
      return
    }
    if (plain.length > COMMUNITY_BODY_MAX) {
      toastError(
        t('write.errors.bodyTooLong', { max: fmt.number(COMMUNITY_BODY_MAX) }),
      )
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        title: trimmedTitle,
        contentHtml,
        location: topic.trim(),
        detail: '',
        showNickname,
      }
      const post =
        isEdit && editPostId
          ? await updateCommunityPostRequest(editPostId, payload)
          : await createCommunityPostRequest({
              categoryId: boardId,
              city,
              ...payload,
              authorNickname: null,
              authorPhotoURL: null,
              authorSchoolId: null,
              authorSchoolName: null,
            })
      if (!isEdit && user.uid) {
        clearWriteDraft('anonymous', city, user.uid)
      }
      success(isEdit ? t('write.updated') : t('write.created'))
      router.push(hrefForCommunityPost(post, city))
    } catch (err) {
      toastError(
        getErrorMessage(
          localizeCommunityError(err, t),
          isEdit ? t('errors.updateFailed') : t('errors.createFailed'),
        ),
      )
    } finally {
      setSubmitting(false)
    }
  }

  function handleSaveDraft() {
    if (!user?.uid) return
    try {
      const savedAt = saveWriteDraft<AnonymousWriteDraft>(
        'anonymous',
        city,
        user.uid,
        {
          postTitle,
          contentHtml,
          topic,
        },
      )
      setDraftSavedAt(savedAt)
      success(t('write.draftSaved'))
    } catch {
      toastError(t('write.draftSaveFailed'))
    }
  }

  if (loading || loadingEdit || !draftHydrated || !isAuthenticated || !user) {
    return (
      <BoardPageShell width='narrow' rail={null}>
        <LoadingState
          fullPage
          label={
            !loading && !isAuthenticated ? t('write.redirectingToLogin') : undefined
          }
        />
      </BoardPageShell>
    )
  }

  if (isAccountSuspended(profile)) {
    return <AccountSuspendedNotice />
  }

  if (!canWriteOnBoard(profile, boardId)) {
    return <SchoolVerificationRequired nextPath={loginNext} boardId={boardId} />
  }

  // 물건 올리기 layout (owner 11-23): topic/title/body cards left; who it shows as + guidelines + submit right
  const missing = [
    !postTitle.trim() ? t('write.titleLabel') : null,
    !htmlToPlainText(contentHtml) ? t('write.bodyLabel') : null,
  ].filter((item): item is string => Boolean(item))
  return (
    <BoardPageShell width='wide' rail={null}>
      <WritePageHeader
        back={
          <BoardBackLink
            href={isEdit && editPostId ? href(`/${boardId}/${editPostId}`) : href(`/${boardId}`)}
            label={isEdit ? t('write.backToPost') : t('detail.backToList', { board: title })}
            className='mb-4'
          />
        }
        title={isEdit ? t('write.editTitle', { board: title }) : t('anonymousWrite.createTitle')}
        intro={isEdit ? postTitle : t('anonymousWrite.createDescription')}
      />
      <form onSubmit={(e) => void handleSubmit(e)}>
        <PostingGuidelines className='mb-5' />
        <WriteColumns
          main={
            <>
              <WriteStepCard step={1} title={t('anonymousWrite.topicTitle')} description={t('anonymousWrite.topicDescription')}>
          <div
            className='flex flex-wrap gap-1.5'
            aria-label={t('anonymousWrite.topicAria')}
          >
            <BoardQuickChip
              label={t('list.none')}
              active={!topic}
              onClick={() => setTopic('')}
            />
            {ANONYMOUS_TOPICS.map((item) => (
              <BoardQuickChip
                key={item}
                label={topicLabel(item)}
                active={topic === item}
                onClick={() => setTopic(item)}
              />
            ))}
          </div>
              </WriteStepCard>
              <WriteStepCard
                step={2}
                title={t('write.titleLabel')}
                description={t('anonymousWrite.titleDescription')}
                trailing={`${postTitle.length}/${ANONYMOUS_TITLE_MAX}`}
              >
          <input
            required
            value={postTitle}
            maxLength={ANONYMOUS_TITLE_MAX}
            onChange={(e) =>
              setPostTitle(e.target.value.slice(0, ANONYMOUS_TITLE_MAX))
            }
            className={inputClass}
            placeholder={t(communityBoardKey(boardId, 'titlePlaceholder'))}
          />
              </WriteStepCard>
              <WriteStepCard step={3} title={t('write.bodyLabel')} description={t('anonymousWrite.bodyDescription')}>
          <TipTapEditor
            value={contentHtml}
            onChange={setContentHtml}
            placeholder={t(communityBoardKey(boardId, 'descriptionPlaceholder'))}
            minHeightClassName='min-h-[200px]'
            contentClassName='!text-[13px] !leading-[1.65]'
            simpleToolbar
            maxLength={COMMUNITY_BODY_MAX}
          />
              </WriteStepCard>
            </>
          }
          aside={
            <>
              <WriteAsideCard title={t('anonymousWrite.authorLabel')}>
          {/* Who the post shows as: anonymous (default) or the writer's nickname with their verification marks */}
          <div className='mt-4 flex items-center gap-3'>
            <span className='text-[13px] font-medium text-[var(--muted-foreground)]'>{t('anonymousWrite.authorLabel')}</span>
            <div className='inline-flex rounded-full bg-black/[0.05] p-0.5' role='radiogroup' aria-label={t('anonymousWrite.authorLabel')}>
              {([false, true] as const).map((value) => (
                <button
                  key={String(value)}
                  type='button'
                  role='radio'
                  aria-checked={showNickname === value}
                  onClick={() => setShowNickname(value)}
                  className={`h-8 rounded-full px-3.5 text-[13px] font-semibold transition ${
                    showNickname === value ? 'bg-white text-[var(--foreground)] shadow-sm' : 'text-[var(--muted-foreground)]'
                  }`}
                >
                  {t(value ? 'anonymousWrite.authorNickname' : 'anonymousWrite.authorAnonymous')}
                </button>
              ))}
            </div>
          </div>
              </WriteAsideCard>
              <CommunityWritingGuidelines anonymous className='rounded-[1.375rem] p-5' />
              <WriteSubmitCard
                missing={missing}
                submit={isEdit ? (
          <button
            type='submit'
            disabled={submitting || !postTitle.trim()}
            className={writeSubmitClass}
          >
            {submitting ? t('comments.saving') : t('comments.saveEdit')}
          </button>
                ) : (
            <button
              type='submit'
              disabled={submitting || !postTitle.trim()}
              className={writeSubmitClass}
            >
              {submitting ? t('comments.submitting') : t('write.submit')}
            </button>
                )}
                extra={
                  <>
                    {!isEdit ? (
                      <button
                        type='button'
                        onClick={handleSaveDraft}
                        disabled={submitting}
                        className='inline-flex h-11 w-full items-center justify-center rounded-full bg-white text-[14px] font-semibold text-[var(--foreground)] ring-1 ring-black/[0.08] transition hover:bg-[#f7f8fa] disabled:opacity-50'
                      >
                        {tCommon('ui.draft.save')}
                      </button>
                    ) : null}
                    {draftSavedAt && !isEdit ? (
                      <p className='text-center text-[12px] text-[var(--muted)]'>{tCommon('ui.draft.savedAt', { time: fmt.relative(draftSavedAt) })}</p>
                    ) : null}
                    <WriteGuideButton onClick={orientation.show} />
                  </>
                }
              />
            </>
          }
        />
      </form>
      <AnonymousWriteOrientationModal
        open={orientation.open}
        agreeing={orientation.agreeing}
        error={orientation.error}
        onClose={() => void orientation.agree()}
        readOnly={orientation.readOnly}
        listHref={href(`/${boardId}`)}
      />
    </BoardPageShell>
  )
}

const inputClass =
  'h-11 w-full rounded-xl bg-white px-3.5 text-[15px] outline-none ring-1 ring-black/[0.08] transition placeholder:text-[var(--muted)] focus:ring-black/20'
