'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react'

import { BottomSheet, LoadingState, UserAvatar } from '@components'
import { useAuth } from '@hooks/useAuth'
import { useCity, useCityPath } from '@hooks/useCity'
import { useRequireAuth } from '@hooks/useRequireAuth'
import { getErrorMessage, useToast } from '@hooks/useToast'
import { hrefForCommunityPost } from '@lib/constants/cities'
import { fetchCommunityPost, localizeCommunityError } from '@lib/community/client'
import { COMMUNITY_BODY_MAX } from '@lib/community/food'
import { POLL_OPTION_TEXT_MAX, POLL_OPTIONS_MAX, POLL_OPTIONS_MIN } from '@lib/community/poll'
import { canWriteOnBoard, isAccountSuspended } from '@lib/community/schoolGate'
import { COMMUNITY_SPACE_REQUIRED_CODE } from '@lib/community/space'
import { uploadCommunityImageFile } from '@lib/community/upload.client'
import { isAnonymousBoard } from '@lib/constants/nyc'
import { useFormat, useT } from '@lib/i18n/client'
import { cn } from '@lib'
import { AccountSuspendedNotice } from '@widgets/nyc/AccountSuspendedNotice'
import { BoardPageShell } from '@widgets/nyc/BoardPageShell'
import { useAnonymousWriteOrientation } from '@widgets/nyc/CptOptWriteOrientationModal'
import { SchoolVerificationRequired } from '@widgets/nyc/SchoolVerificationRequired'
import {
  createFeedPost,
  FEED_PHOTO_MAX,
  FeedRequestError,
  feedPlainText,
  updateFeedPost,
  type FeedPollInput,
} from '@widgets/nyc/feed/feedApi'
import {
  CheckIcon,
  CloseIcon,
  FeedTopicIcon,
  HashIcon,
  PhotoIcon,
  PlusIcon,
  PollIcon,
  QuestionIcon,
  SparklesIcon,
} from '@widgets/nyc/feed/FeedIcons'
import { FEED_TOPIC_COLORS, FEED_TOPICS, feedTopicColor, feedTopicKey, feedTopicLabel } from '@widgets/nyc/feed/feedTopics'

type PollDraft = { options: string[]; multi: boolean; days: 1 | 3 | 7 }
type Draft = { text: string; topic: string; photos: string[]; poll: PollDraft | null; isQuestion: boolean }

const EMPTY_DRAFT: Draft = { text: '', topic: '', photos: [], poll: null, isQuestion: false }
const DRAFT_KEY = (uid: string) => `misaeng.feed.draft.${uid}`

/** "이런 이야기는 어때요?" — a tap writes the line, files the topic and puts the cursor under it (app starters) */
const STARTERS = [
  { id: 'food', topic: '일상', icon: '일상' },
  { id: 'opt', topic: 'OPT·CPT·STEM OPT', icon: 'OPT·CPT·STEM OPT' },
  { id: 'housing', topic: '주거·룸메', icon: '주거·룸메' },
] as const

function readDraft(uid: string): Draft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY(uid))
    if (!raw) return null
    const data = JSON.parse(raw) as Partial<Draft>
    return {
      text: typeof data.text === 'string' ? data.text : '',
      topic: typeof data.topic === 'string' ? data.topic : '',
      photos: Array.isArray(data.photos) ? data.photos.filter((url) => typeof url === 'string').slice(0, FEED_PHOTO_MAX) : [],
      poll: data.poll && Array.isArray(data.poll.options) ? data.poll : null,
      isQuestion: data.isQuestion === true,
    }
  } catch {
    return null
  }
}

function writeDraft(uid: string, draft: Draft | null) {
  try {
    if (!draft) window.localStorage.removeItem(DRAFT_KEY(uid))
    else window.localStorage.setItem(DRAFT_KEY(uid), JSON.stringify(draft))
  } catch {
    /* storage unavailable: the draft just isn't kept */
  }
}

function isDraftEmpty(draft: Draft) {
  return !draft.text.trim() && draft.photos.length === 0 && !draft.poll && !draft.topic
}

/**
 * 피드 글쓰기 (owner 12-10, Misaeng web — same as the app's FeedComposerView): the writer with a topic pill, a growing
 * text box, starter cards while it's empty, photos (up to 4) / poll / question, and 게시. Posted under the member's
 * nickname; the topic goes in `location`. Photos, poll and question are mutually exclusive like on the server.
 * `editPostId`: the author's own post (text + topic only).
 */
export function FeedComposerScreen({ editPostId }: { editPostId?: string }) {
  const t = useT('community')
  const tReviews = useT('reviews')
  const fmt = useFormat()
  const city = useCity()
  const href = useCityPath()
  const router = useRouter()
  const isEdit = Boolean(editPostId)
  const loginNext = editPostId ? href(`/anonymous/${editPostId}/edit`) : href('/anonymous/new')
  const { user, profile, loading, isAuthenticated } = useRequireAuth(loginNext)
  const { avatarURL, avatarName, nickname } = useAuth()
  const { error: toastError, success } = useToast()
  const orientation = useAnonymousWriteOrientation(!isEdit)

  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT)
  const [hydrated, setHydrated] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [uploading, setUploading] = useState(0)
  const [topicOpen, setTopicOpen] = useState(false)
  const textRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  // New post: restore the saved draft. Edit: load the post (text + topic).
  useEffect(() => {
    if (!user?.uid || hydrated) return
    if (!editPostId) {
      const saved = readDraft(user.uid)
      const timer = window.setTimeout(() => {
        if (saved) setDraft(saved)
        setHydrated(true)
      }, 0)
      return () => window.clearTimeout(timer)
    }
    let cancelled = false
    void (async () => {
      try {
        const post = await fetchCommunityPost(editPostId)
        if (cancelled) return
        if (!post || !isAnonymousBoard(post.categoryId)) {
          toastError(t('write.errors.postNotFound'))
          router.replace(href('/anonymous'))
          return
        }
        if (post.authorUid !== user.uid) {
          toastError(t('write.errors.noEditPermission'))
          router.replace(hrefForCommunityPost(post, city))
          return
        }
        setDraft({ ...EMPTY_DRAFT, text: feedPlainText(post), topic: post.location || '' })
        setHydrated(true)
      } catch (err) {
        if (cancelled) return
        toastError(getErrorMessage(localizeCommunityError(err, t), t('detail.loadFailed')))
        router.replace(href('/anonymous'))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [city, editPostId, hydrated, href, router, t, toastError, user?.uid])

  // Keep the new post's draft (debounced)
  useEffect(() => {
    if (isEdit || !hydrated || !user?.uid) return
    const uid = user.uid
    const timer = window.setTimeout(() => writeDraft(uid, isDraftEmpty(draft) ? null : draft), 400)
    return () => window.clearTimeout(timer)
  }, [draft, hydrated, isEdit, user?.uid])

  // Growing text box
  useLayoutEffect(() => {
    const node = textRef.current
    if (!node) return
    node.style.height = 'auto'
    node.style.height = `${Math.max(node.scrollHeight, 96)}px`
  }, [draft.text, hydrated])

  const backHref = isEdit && editPostId ? href(`/anonymous/${editPostId}`) : href('/anonymous')
  const textLength = draft.text.trim().length
  const pollValid =
    !draft.poll ||
    (draft.poll.options.filter((option) => option.trim()).length >= POLL_OPTIONS_MIN &&
      draft.poll.options.every((option) => option.trim()) &&
      new Set(draft.poll.options.map((option) => option.trim().toLocaleLowerCase())).size === draft.poll.options.length)
  const canPost = textLength > 0 && textLength <= COMMUNITY_BODY_MAX && pollValid && uploading === 0 && !submitting

  function update(patch: Partial<Draft>) {
    setDraft((prev) => ({ ...prev, ...patch }))
  }

  /** A new post's draft stays saved (debounced above), so closing never loses it */
  function close() {
    if (!isEdit && user?.uid) writeDraft(user.uid, isDraftEmpty(draft) ? null : draft)
    router.push(backHref)
  }

  async function addPhotos(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length === 0) return
    const room = FEED_PHOTO_MAX - draft.photos.length - uploading
    if (files.length > room) toastError(t('feed.photoLimit', { count: FEED_PHOTO_MAX }))
    const picked = files.slice(0, Math.max(0, room))
    if (picked.length === 0) return
    setUploading((n) => n + picked.length)
    await Promise.all(
      picked.map(async (file) => {
        try {
          const url = await uploadCommunityImageFile(file, t)
          setDraft((prev) =>
            prev.photos.length >= FEED_PHOTO_MAX ? prev : { ...prev, photos: [...prev.photos, url] },
          )
        } catch (err) {
          toastError(getErrorMessage(err, t('errors.uploadFailed')))
        } finally {
          setUploading((n) => n - 1)
        }
      }),
    )
  }

  async function submit() {
    if (!canPost || !user) return
    if (draft.poll && !pollValid) {
      toastError(t('feed.pollNeedsOptions'))
      return
    }
    setSubmitting(true)
    try {
      if (isEdit && editPostId) {
        const saved = await updateFeedPost(editPostId, { text: draft.text, topic: draft.topic })
        success(t('write.updated'))
        router.push(hrefForCommunityPost(saved, city))
        return
      }
      const poll: FeedPollInput | null = draft.poll
        ? { options: draft.poll.options.map((option) => option.trim()), multi: draft.poll.multi, durationDays: draft.poll.days }
        : null
      await createFeedPost({
        city,
        text: draft.text,
        topic: draft.topic,
        photos: poll ? [] : draft.photos,
        poll,
        isQuestion: !poll && draft.isQuestion,
      })
      writeDraft(user.uid, null)
      success(t('write.created'))
      router.push(href('/anonymous'))
    } catch (err) {
      if (err instanceof FeedRequestError && err.code === COMMUNITY_SPACE_REQUIRED_CODE) {
        toastError(t('feed.needSpace'))
      } else {
        toastError(getErrorMessage(err, isEdit ? t('errors.updateFailed') : t('errors.createFailed')))
      }
    } finally {
      setSubmitting(false)
    }
  }

  if (loading || !isAuthenticated || !user || !hydrated) {
    return (
      <BoardPageShell width='narrow' rail={null}>
        <LoadingState fullPage label={!loading && !isAuthenticated ? t('write.redirectingToLogin') : undefined} />
      </BoardPageShell>
    )
  }
  if (isAccountSuspended(profile)) return <AccountSuspendedNotice />
  if (!canWriteOnBoard(profile, 'anonymous')) return <SchoolVerificationRequired nextPath={loginNext} boardId='anonymous' />

  const topicColor = draft.topic ? feedTopicColor(draft.topic) : null
  const showStarters = !isEdit && !draft.text.trim() && !draft.poll
  const toolsLocked = isEdit
  const photoEnabled = !toolsLocked && !draft.poll && draft.photos.length + uploading < FEED_PHOTO_MAX
  const pollEnabled = !toolsLocked && !draft.isQuestion && draft.photos.length === 0 && uploading === 0
  const questionEnabled = !toolsLocked && !draft.poll
  const placeholder = draft.poll
    ? t('feed.poll.placeholderQuestion')
    : draft.isQuestion
      ? t('feed.question.placeholder')
      : t('feed.placeholder')

  return (
    <BoardPageShell width='narrow' rail={null}>
      <div className='mx-auto max-w-[640px] pb-10 sm:pt-6'>
        <div className='flex min-h-[calc(100dvh-8rem)] flex-col bg-white sm:min-h-0 sm:rounded-2xl sm:ring-1 sm:ring-black/[0.06]'>
          {/* Top bar */}
          <div className='flex h-12 items-center gap-2 border-b border-black/[0.06] px-2 sm:px-3'>
            <button
              type='button'
              onClick={close}
              aria-label={t('feed.close')}
              className='flex size-9 items-center justify-center rounded-full text-[var(--foreground)] hover:bg-black/[0.04]'
            >
              <CloseIcon size={18} />
            </button>
            <h1 className='flex-1 text-center text-[15px] font-semibold text-[var(--foreground)]'>
              {isEdit ? t('feed.editTitle') : t('feed.newPost')}
            </h1>
            <span className='size-9' aria-hidden />
          </div>

          {/* Writer + topic */}
          <div className='flex-1 px-4 pt-4 sm:px-5'>
            <div className='flex gap-3'>
              <UserAvatar photoURL={avatarURL} name={avatarName} size='lg' className='shrink-0' />
              <div className='min-w-0 flex-1'>
                <div className='flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1'>
                  <span className='truncate text-[14px] font-semibold text-[var(--foreground)]'>{nickname}</span>
                  <button
                    type='button'
                    onClick={() => setTopicOpen(true)}
                    aria-label={t('feed.topicAria')}
                    className={cn(
                      'inline-flex h-7 max-w-full items-center gap-1 rounded-full px-2.5 text-[12px] font-medium transition',
                      draft.topic
                        ? 'text-[var(--foreground)]'
                        : 'border border-dashed border-[var(--border-muted)] text-[var(--muted)] hover:border-[var(--muted)]',
                    )}
                    style={topicColor ? { background: `${topicColor}14`, boxShadow: `inset 0 0 0 1px ${topicColor}33` } : undefined}
                  >
                    {draft.topic ? (
                      <>
                        <FeedTopicIcon value={draft.topic} size={13} strokeWidth={2} style={{ color: topicColor ?? undefined }} />
                        <span className='truncate'>{feedTopicLabel(draft.topic, t)}</span>
                      </>
                    ) : (
                      <>
                        <HashIcon size={12} strokeWidth={2.2} />
                        {t('feed.addTopic')}
                      </>
                    )}
                  </button>
                  {draft.isQuestion && !draft.poll ? (
                    <span className='inline-flex h-6 items-center gap-1 rounded-full bg-[var(--brand-soft)] px-2 text-[11px] font-semibold text-[var(--brand-deep)] ring-1 ring-inset ring-[rgb(var(--brand-rgb)/0.18)]'>
                      <QuestionIcon filled size={11} />
                      {t('feed.question.badge')}
                    </span>
                  ) : null}
                </div>

                <textarea
                  ref={textRef}
                  value={draft.text}
                  onChange={(event) => update({ text: event.target.value })}
                  placeholder={placeholder}
                  autoFocus={!isEdit}
                  rows={3}
                  className='mt-2 block w-full resize-none overflow-hidden bg-transparent text-[15px] leading-[1.6] text-[var(--foreground)] outline-none placeholder:text-[var(--slate-muted)]'
                />
                {textLength > COMMUNITY_BODY_MAX ? (
                  <p className='mt-1 text-[12px] text-red-600'>{t('feed.tooLong', { max: fmt.number(COMMUNITY_BODY_MAX) })}</p>
                ) : null}

                {draft.poll ? (
                  <PollEditor poll={draft.poll} onChange={(poll) => update({ poll })} />
                ) : null}

                {draft.photos.length > 0 || uploading > 0 ? (
                  <div className='mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]'>
                    {draft.photos.map((url, index) => (
                      <div key={url} className='relative h-36 w-28 shrink-0 overflow-hidden rounded-xl bg-[#f2f3f5] ring-1 ring-inset ring-black/[0.06]'>
                        {/* eslint-disable-next-line @next/next/no-img-element -- uploaded photo preview */}
                        <img src={url} alt='' className='size-full object-cover' />
                        <button
                          type='button'
                          aria-label={t('feed.removePhoto')}
                          onClick={() => update({ photos: draft.photos.filter((_, i) => i !== index) })}
                          className='absolute right-1.5 top-1.5 flex size-6 items-center justify-center rounded-full bg-black/60 text-white'
                        >
                          <CloseIcon size={12} />
                        </button>
                      </div>
                    ))}
                    {Array.from({ length: uploading }).map((_, index) => (
                      <div key={`uploading-${index}`} className='flex h-36 w-28 shrink-0 items-center justify-center rounded-xl bg-[#f2f3f5]'>
                        <span className='size-5 animate-spin rounded-full border-2 border-[var(--brand)] border-t-transparent' aria-label={t('feed.uploading')} />
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>

            {showStarters ? (
              <div className='mt-6 pl-[56px]'>
                <p className='flex items-center gap-1 text-[13px] font-semibold text-[var(--muted)]'>
                  <SparklesIcon size={12} className='text-[var(--brand)]' />
                  {t('feed.startersTitle')}
                </p>
                <div className='-mr-4 mt-2.5 flex gap-2.5 overflow-x-auto pb-2 pr-4 [scrollbar-width:none]'>
                  {STARTERS.map((starter) => (
                    <button
                      key={starter.id}
                      type='button'
                      onClick={() => {
                        update({ text: `${t(`feed.starters.${starter.id}.text`)}\n`, topic: draft.topic || starter.topic })
                        window.setTimeout(() => {
                          const node = textRef.current
                          if (!node) return
                          node.focus()
                          node.setSelectionRange(node.value.length, node.value.length)
                        }, 0)
                      }}
                      className='w-[168px] shrink-0 rounded-2xl bg-[var(--surface)] p-3.5 text-left ring-1 ring-inset ring-black/[0.06] transition hover:bg-white active:scale-[0.98]'
                    >
                      <span className='flex size-8 items-center justify-center rounded-full bg-[var(--brand-soft)] text-[var(--brand)]'>
                        <FeedTopicIcon value={starter.icon} size={15} strokeWidth={2} />
                      </span>
                      <span className='mt-2.5 line-clamp-2 min-h-[2.6em] text-[14px] font-medium leading-[1.3] text-[var(--foreground)]'>
                        {t(`feed.starters.${starter.id}.text`)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          {/* Bottom bar: photo · poll · question, then 게시 */}
          <div className='sticky bottom-0 z-10 flex items-center gap-1 border-t border-black/[0.06] bg-white/95 px-2.5 py-2 backdrop-blur sm:rounded-b-2xl sm:px-3'>
            <input ref={fileRef} type='file' accept='image/*' multiple hidden onChange={(event) => void addPhotos(event)} />
            {!isEdit ? (
              <>
                <ToolButton label={t('feed.addPhotos')} enabled={photoEnabled} onClick={() => fileRef.current?.click()}>
                  <PhotoIcon size={20} />
                </ToolButton>
                <ToolButton
                  label={t('feed.poll.add')}
                  enabled={pollEnabled || Boolean(draft.poll)}
                  active={Boolean(draft.poll)}
                  onClick={() =>
                    update({ poll: draft.poll ? null : { options: ['', ''], multi: false, days: 3 }, isQuestion: false })
                  }
                >
                  <PollIcon size={20} />
                </ToolButton>
                <ToolButton
                  label={t('feed.question.toggle')}
                  enabled={questionEnabled}
                  active={draft.isQuestion}
                  onClick={() => update({ isQuestion: !draft.isQuestion })}
                >
                  <QuestionIcon filled={draft.isQuestion} size={20} />
                </ToolButton>
              </>
            ) : null}
            <span className='flex-1' />
            <button
              type='button'
              disabled={!canPost}
              onClick={() => void submit()}
              className='inline-flex h-9 min-w-[64px] items-center justify-center rounded-full bg-[var(--brand)] px-4 text-[14px] font-semibold text-white shadow-sm shadow-[rgb(var(--brand-rgb)/0.3)] transition hover:bg-[var(--brand-hover)] disabled:bg-[#e5e7eb] disabled:text-[var(--muted)] disabled:shadow-none'
            >
              {submitting ? (
                <span className='size-4 animate-spin rounded-full border-2 border-white/40 border-t-white' />
              ) : isEdit ? (
                t('feed.save')
              ) : (
                t('feed.post')
              )}
            </button>
          </div>
        </div>
      </div>

      <TopicPicker
        open={topicOpen}
        value={draft.topic}
        onClose={() => setTopicOpen(false)}
        onPick={(topic) => {
          update({ topic })
          setTopicOpen(false)
        }}
      />

      {orientation.open && !orientation.readOnly ? (
        <ConsentCard
          agreeing={orientation.agreeing}
          error={orientation.error}
          onAgree={() => void orientation.agree()}
          onLeave={() => router.push(href('/anonymous'))}
          title={tReviews('orientation.title')}
          agreeLabel={orientation.agreeing ? tReviews('orientation.saving') : tReviews('orientation.agree')}
          leaveLabel={tReviews('orientation.backToList')}
        />
      ) : null}
    </BoardPageShell>
  )
}

function ToolButton({
  label,
  enabled,
  active = false,
  onClick,
  children,
}: {
  label: string
  enabled: boolean
  active?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type='button'
      aria-label={label}
      title={label}
      aria-pressed={active}
      disabled={!enabled}
      onClick={onClick}
      className={cn(
        'flex size-10 items-center justify-center rounded-full transition',
        active ? 'bg-[var(--brand-soft)] text-[var(--brand)]' : 'text-[var(--muted-foreground)] hover:bg-black/[0.04]',
        'disabled:text-[#c7ccd3] disabled:hover:bg-transparent',
      )}
    >
      {children}
    </button>
  )
}

/** 2–4 options (≤ 40 chars), 1 / 3 / 7 days, multiple choice switch, remove */
function PollEditor({ poll, onChange }: { poll: PollDraft; onChange: (poll: PollDraft | null) => void }) {
  const t = useT('community')
  const lower = poll.options.map((option) => option.trim().toLocaleLowerCase())
  const duplicate = lower.some((value, index) => value && lower.indexOf(value) !== index)
  return (
    <div className='mt-3 rounded-2xl bg-white p-3 ring-1 ring-inset ring-[var(--border)]'>
      <div className='space-y-2'>
        {poll.options.map((option, index) => (
          <div key={index} className='flex items-center gap-2'>
            <input
              value={option}
              maxLength={POLL_OPTION_TEXT_MAX}
              onChange={(event) => {
                const options = [...poll.options]
                options[index] = event.target.value.slice(0, POLL_OPTION_TEXT_MAX)
                onChange({ ...poll, options })
              }}
              placeholder={t('feed.poll.optionPlaceholder', { number: index + 1 })}
              className='h-10 min-w-0 flex-1 rounded-xl bg-[var(--surface)] px-3 text-[14px] outline-none ring-1 ring-inset ring-black/[0.05] focus:bg-white focus:ring-[rgb(var(--brand-rgb)/0.4)]'
            />
            {poll.options.length > POLL_OPTIONS_MIN ? (
              <button
                type='button'
                aria-label={t('feed.poll.removeOption')}
                onClick={() => onChange({ ...poll, options: poll.options.filter((_, i) => i !== index) })}
                className='flex size-8 shrink-0 items-center justify-center rounded-full text-[var(--muted)] hover:bg-black/[0.04]'
              >
                <CloseIcon size={14} />
              </button>
            ) : null}
          </div>
        ))}
      </div>
      {duplicate ? <p className='mt-1.5 text-[12px] text-red-600'>{t('feed.poll.duplicateOptions')}</p> : null}
      {poll.options.length < POLL_OPTIONS_MAX ? (
        <button
          type='button'
          onClick={() => onChange({ ...poll, options: [...poll.options, ''] })}
          className='mt-2 inline-flex h-9 items-center gap-1 rounded-full px-2 text-[13px] font-semibold text-[var(--brand)] hover:bg-[var(--brand-soft)]'
        >
          <PlusIcon size={13} />
          {t('feed.poll.addOption')}
        </button>
      ) : null}
      <div className='mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-black/[0.05] pt-3'>
        <div className='flex items-center gap-2'>
          <span className='text-[12px] font-medium text-[var(--muted)]'>{t('feed.poll.duration')}</span>
          <div className='flex rounded-full bg-[var(--surface)] p-0.5 ring-1 ring-inset ring-black/[0.05]'>
            {([1, 3, 7] as const).map((days) => (
              <button
                key={days}
                type='button'
                aria-pressed={poll.days === days}
                onClick={() => onChange({ ...poll, days })}
                className={cn(
                  'h-7 rounded-full px-3 text-[12px] font-semibold transition',
                  poll.days === days ? 'bg-white text-[var(--foreground)] shadow-sm' : 'text-[var(--muted)]',
                )}
              >
                {t(`feed.poll.day${days}`)}
              </button>
            ))}
          </div>
        </div>
        <label className='flex cursor-pointer items-center gap-2 text-[12px] font-medium text-[var(--muted-foreground)]'>
          <input
            type='checkbox'
            checked={poll.multi}
            onChange={(event) => onChange({ ...poll, multi: event.target.checked })}
            className='size-4 accent-[var(--brand)]'
          />
          {t('feed.poll.allowMultiple')}
        </label>
        <span className='flex-1' />
        <button
          type='button'
          onClick={() => onChange(null)}
          className='text-[12px] font-semibold text-red-600/90 hover:text-red-700'
        >
          {t('feed.poll.remove')}
        </button>
      </div>
    </div>
  )
}

/** 4-column grid of colored tiles, each topic its own color; brand ring + check on the chosen one */
function TopicPicker({
  open,
  value,
  onClose,
  onPick,
}: {
  open: boolean
  value: string
  onClose: () => void
  onPick: (topic: string) => void
}) {
  const t = useT('community')
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={t('feed.topicTitle')}
      maxHeightClassName='max-h-[min(80dvh,640px)]'
      footer={
        value ? (
          <button
            type='button'
            onClick={() => onPick('')}
            className='h-11 w-full rounded-xl text-[14px] font-semibold text-[var(--muted-foreground)] ring-1 ring-inset ring-black/[0.08] hover:bg-[#fafbfc]'
          >
            {t('feed.removeTopic')}
          </button>
        ) : undefined
      }
    >
      <p className='px-1 text-[13px] text-[var(--muted)]'>{t('feed.topicHint')}</p>
      <div className='mt-3 grid grid-cols-4 gap-x-2 gap-y-3 pb-2'>
        {FEED_TOPICS.map((topic) => {
          const key = feedTopicKey(topic) ?? 'other'
          const color = FEED_TOPIC_COLORS[key] ?? '#6B7380'
          const chosen = value === topic
          return (
            <button
              key={topic}
              type='button'
              aria-pressed={chosen}
              onClick={() => onPick(topic)}
              className='group flex flex-col items-center gap-1.5 rounded-xl p-1 text-center'
            >
              <span
                className={cn(
                  'relative flex size-14 items-center justify-center rounded-2xl transition group-active:scale-95',
                  chosen && 'ring-2 ring-[var(--brand)] ring-offset-2',
                )}
                style={{ background: `${color}1A`, color }}
              >
                <FeedTopicIcon value={topic} size={24} strokeWidth={2} />
                {chosen ? (
                  <span className='absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full bg-[var(--brand)] text-white'>
                    <CheckIcon size={11} />
                  </span>
                ) : null}
              </span>
              <span
                className={cn(
                  'line-clamp-2 text-[11.5px] leading-[1.25] [word-break:keep-all]',
                  chosen ? 'font-semibold text-[var(--foreground)]' : 'font-medium text-[var(--muted-foreground)]',
                )}
              >
                {feedTopicLabel(topic, t).replace(/·/g, '·​')}
              </span>
            </button>
          )
        })}
      </div>
    </BottomSheet>
  )
}

/** "작성 전에 확인해 주세요" before the first post: community rules + the feed's own two (nickname shown, no targeting) */
function ConsentCard({
  agreeing,
  error,
  onAgree,
  onLeave,
  title,
  agreeLabel,
  leaveLabel,
}: {
  agreeing: boolean
  error: string | null
  onAgree: () => void
  onLeave: () => void
  title: string
  agreeLabel: string
  leaveLabel: string
}) {
  const t = useT('community')
  const rules = [
    t('guidelines.common.noPersonalInfo'),
    t('guidelines.common.noAbuse'),
    t('guidelines.common.noPrivacyViolation'),
    t('guidelines.common.violationPenalty'),
    t('feed.ruleNickname'),
    t('feed.ruleNoTargeting'),
  ]
  return (
    <div className='fixed inset-0 z-[10050] flex items-end justify-center bg-black/30 sm:items-center sm:p-4' role='dialog' aria-modal='true' aria-labelledby='feed-consent-title'>
      <div className='w-full max-w-[480px] rounded-t-[28px] bg-white px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-6 shadow-2xl sm:rounded-[24px]'>
        <p className='text-[12px] font-semibold text-[var(--brand)]'>{t('feed.title')}</p>
        <h2 id='feed-consent-title' className='mt-1 text-[19px] font-bold tracking-[-0.02em] text-[var(--foreground)]'>
          {title}
        </h2>
        <ul className='mt-4 space-y-2.5'>
          {rules.map((rule) => (
            <li key={rule} className='flex gap-2.5 text-[14px] leading-[1.5] text-[var(--muted-foreground)]'>
              <span className='mt-[3px] flex size-4 shrink-0 items-center justify-center rounded-full bg-[var(--brand-soft)] text-[var(--brand)]'>
                <CheckIcon size={10} />
              </span>
              {rule}
            </li>
          ))}
        </ul>
        {error ? <p className='mt-3 text-[13px] text-red-600'>{error}</p> : null}
        <button
          type='button'
          disabled={agreeing}
          onClick={onAgree}
          className='mt-5 h-12 w-full rounded-2xl bg-[var(--brand)] text-[15px] font-semibold text-white transition hover:bg-[var(--brand-hover)] disabled:opacity-60'
        >
          {agreeLabel}
        </button>
        <button
          type='button'
          onClick={onLeave}
          className='mt-1.5 h-11 w-full rounded-2xl text-[14px] font-medium text-[var(--muted)] hover:text-[var(--foreground)]'
        >
          {leaveLabel}
        </button>
      </div>
    </div>
  )
}
