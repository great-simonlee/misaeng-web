'use client'

import { useEffect, useRef, useState } from 'react'

import { MISAENG_DESIGN } from '@lib/brand/design'
import { FEED_WEB } from '@lib/community/feedWeb'
import { useT } from '@lib/i18n/client'
import { cn } from '@lib/utils'
import { FeedSprout } from './FeedIcons'

/** Boards whose composers offer "피드에도 공유" (owner 12-10). cpt-opt = the visa board's old id. */
export type ShareToFeedComposerBoard = 'food' | 'marketplace' | 'job-review' | 'status'

const SHARE_TEXT_MAX = 200

/**
 * State of the composer's "피드에도 공유" row: on by default unless the post is anonymous (then off, with a notice).
 * The text follows the title (default "맛집 후기 남겼어요 — {title}") until the writer edits it.
 * `payload` goes into POST /api/community as `shareToFeed` (undefined when off). Misaeng only (Ellieo has no feed) and
 * only with the website feed on (NEXT_PUBLIC_FEED_WEB=1): elsewhere the row renders nothing and the payload stays
 * undefined, so misaeng.com composers are unchanged until the feed launches on the web.
 */
const SHARE_ROW_ON = MISAENG_DESIGN && FEED_WEB

export function useShareToFeed(board: ShareToFeedComposerBoard, title: string, anonymous = false) {
  const t = useT('community')
  const [enabled, setEnabled] = useState(!anonymous && SHARE_ROW_ON)
  const [edited, setEdited] = useState(false)
  const defaultText = t(`feed.share.defaults.${board}`, { title: title.trim() }).slice(0, SHARE_TEXT_MAX)
  const [text, setTextState] = useState(defaultText)
  useEffect(() => {
    if (!edited) setTextState(defaultText)
  }, [defaultText, edited])
  const setText = (value: string) => {
    setEdited(true)
    setTextState(value.slice(0, SHARE_TEXT_MAX))
  }
  return {
    enabled,
    setEnabled,
    text,
    setText,
    anonymous,
    payload: enabled && SHARE_ROW_ON ? { text: text.trim() } : undefined,
  }
}

export type ShareToFeedState = ReturnType<typeof useShareToFeed>

/** The compact row just above a composer's submit button: sprout + "피드에도 공유" + switch, then the one-line text. */
export function ShareToFeedRow({ state, className }: { state: ShareToFeedState; className?: string }) {
  const t = useT('community')
  const inputRef = useRef<HTMLInputElement>(null)
  if (!SHARE_ROW_ON) return null
  return (
    <div className={cn('rounded-2xl bg-[#f6f8f7] px-3.5 py-3 ring-1 ring-inset ring-black/[0.05]', className)} data-testid='share-to-feed'>
      <label className='flex cursor-pointer items-center gap-2.5'>
        <FeedSprout size={22} className='shrink-0' />
        <span className='flex-1 text-[14px] font-semibold text-[var(--foreground)]'>{t('feed.share.toggle')}</span>
        <button
          type='button'
          role='switch'
          aria-checked={state.enabled}
          aria-label={t('feed.share.toggle')}
          onClick={() => state.setEnabled(!state.enabled)}
          className={cn(
            'relative h-[26px] w-[44px] shrink-0 rounded-full transition-colors',
            state.enabled ? 'bg-[var(--brand)]' : 'bg-[#d5d9de]',
          )}
        >
          <span
            className={cn(
              'absolute top-[3px] size-5 rounded-full bg-white shadow-sm transition-transform',
              state.enabled ? 'translate-x-[21px]' : 'translate-x-[3px]',
            )}
          />
        </button>
      </label>
      {state.anonymous ? (
        <p className='mt-1.5 pl-[32px] text-[12px] text-[var(--muted)]'>{t('feed.share.anonymousNotice')}</p>
      ) : null}
      {state.enabled ? (
        <input
          ref={inputRef}
          value={state.text}
          maxLength={SHARE_TEXT_MAX}
          onChange={(event) => state.setText(event.target.value)}
          placeholder={t('feed.share.textPlaceholder')}
          className='mt-2.5 h-10 w-full rounded-xl bg-white px-3 text-[14px] text-[var(--foreground)] ring-1 ring-inset ring-black/[0.08] outline-none focus:ring-[var(--brand)]'
        />
      ) : null}
    </div>
  )
}
