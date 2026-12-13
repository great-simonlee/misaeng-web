'use client'

import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

import { useAuth } from '@hooks/useAuth'
import { sanitizeCommunityNickname } from '@lib/community/author'
import { cityPath, getCityFromPathname } from '@lib/constants/cities'
import { nicknameNeedsReset } from '@lib/constants/profile'
import { useT } from '@lib/i18n/client'
import { fetchPremiumMe } from '@lib/premium/client'
import { MisaengStoreButtons } from '@widgets/nyc/MisaengStoreButtons'

/**
 * Job posting + visa alerts go only to school / approved-workplace verified members (owner 12-13). Signed-in members
 * who are not verified — and have no workplace review pending — are asked to verify, on any page: "인증하기" opens the
 * existing 학교·직장 chooser on My page (/me?verify=identity); either button hides it for 3 days (per member, this browser).
 * Paid Premium members (Stripe / App Store / Play) get the alerts anyway, so they never see it; code / gift / launch-gift
 * Premium members do. Alerts are app-only, so the popup also shows the store buttons. Misaeng only. Waits for the profile setup prompt and
 * the nickname reset gate (it never stacks on them).
 */
const SNOOZE_KEY = 'misaeng.verifyPromptSnoozedAt'
const SNOOZE_MS = 3 * 24 * 60 * 60 * 1000
const PAID_SOURCES = new Set(['stripe', 'apple', 'google'])

export function VerifyAlertsPrompt() {
  const t = useT('common')
  const tHandoff = useT('common.appHandoff')
  const pathname = usePathname() || ''
  const router = useRouter()
  const { user, profile, loading, sessionLoading } = useAuth()
  const [open, setOpen] = useState(false)

  const needsVerify = Boolean(
    profile &&
      profile.status !== 'suspended' &&
      profile.accountType !== 'parent' &&
      !profile.schoolEmailVerified &&
      profile.workplaceStatus !== 'approved' &&
      profile.workplaceStatus !== 'pending',
  )
  // Other prompts come first: an unfinished profile (ProfileSetupPrompt) or a nickname to reset (NicknameResetGate)
  const otherPromptFirst = Boolean(
    profile &&
      (nicknameNeedsReset(profile.nickname ?? null) ||
        !sanitizeCommunityNickname(profile.nickname, user?.email) ||
        !profile.firstName?.trim() ||
        !profile.gender?.trim()),
  )
  // My page has the verification sheets itself; sign-in and legal pages stay quiet
  const quietHere = /\/(me|login|terms-of-use|privacy-policy)(\/|$)/.test(pathname) || pathname === '/terms' || pathname === '/privacy'

  useEffect(() => {
    if (loading || sessionLoading || !user || !needsVerify || otherPromptFirst || quietHere) return
    let snoozed = false
    try {
      const at = Number(localStorage.getItem(`${SNOOZE_KEY}:${user.uid}`) || 0)
      snoozed = at > 0 && Date.now() - at < SNOOZE_MS
    } catch {}
    if (snoozed) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      // Paid Premium gets the alerts without verifying; if Premium can't be read, ask anyway
      void fetchPremiumMe().then((me) => {
        if (cancelled) return
        const paid = Boolean(me?.premium && me.source && PAID_SOURCES.has(me.source))
        if (!paid) setOpen(true)
      })
    }, 1200)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [loading, sessionLoading, user, needsVerify, otherPromptFirst, quietHere])

  function later() {
    setOpen(false)
    try {
      if (user) localStorage.setItem(`${SNOOZE_KEY}:${user.uid}`, String(Date.now()))
    } catch {}
  }

  if (!open || !user || !needsVerify) return null

  return (
    <div className='fixed inset-0 z-[10040] flex items-end justify-center bg-black/40 sm:items-center sm:p-6' onClick={later}>
      <div
        role='dialog'
        aria-modal='true'
        aria-labelledby='verify-prompt-title'
        onClick={(e) => e.stopPropagation()}
        className='w-full max-w-[420px] rounded-t-[1.75rem] bg-white px-6 pb-[calc(env(safe-area-inset-bottom)+20px)] pt-7 shadow-2xl sm:rounded-[1.75rem] sm:pb-6'
      >
        <span className='flex size-12 items-center justify-center rounded-2xl bg-[#FFF1E8] text-[var(--brand)]'>
          <svg viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2' className='size-6' aria-hidden>
            <path strokeLinecap='round' strokeLinejoin='round' d='M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9' />
            <path strokeLinecap='round' d='M10.3 21a1.94 1.94 0 0 0 3.4 0' />
          </svg>
        </span>
        <h2 id='verify-prompt-title' className='mt-4 text-[1.35rem] font-bold tracking-[-0.03em] text-[var(--foreground)]'>
          {t('verifyPrompt.title')}
        </h2>
        <p className='mt-2 text-[14.5px] leading-relaxed text-[var(--muted-foreground)]'>{t('verifyPrompt.body')}</p>

        <p className='mt-5 text-[13px] font-semibold text-[var(--foreground)]'>{t('verifyPrompt.appHint')}</p>
        <MisaengStoreButtons
          className='mt-2.5'
          appStoreLabel={tHandoff('appStore')}
          googlePlayLabel={tHandoff('googlePlay')}
        />

        <div className='mt-5 flex gap-2.5'>
          <button type='button' onClick={later} className='h-12 rounded-full bg-[#F4F5F7] px-5 text-[15px] font-semibold text-[var(--foreground)]'>
            {t('verifyPrompt.later')}
          </button>
          <button
            type='button'
            onClick={() => {
              later()
              router.push(`${cityPath(getCityFromPathname(pathname), '/me')}?verify=identity`)
            }}
            className='h-12 flex-1 rounded-full bg-[var(--brand)] text-[15px] font-bold text-white shadow-[0_10px_24px_-12px_rgba(246,67,16,0.7)] transition hover:bg-[var(--brand-hover)]'
          >
            {t('verifyPrompt.verify')}
          </button>
        </div>
      </div>
    </div>
  )
}
