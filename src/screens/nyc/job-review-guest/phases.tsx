'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { TermsConsentFields } from '@components/consent/TermsConsentFields'
import type { GuestJobReviewCreditInfo } from '@lib/community/client'
import { BRAND_CONFIG } from '@lib/brand'
import { useT } from '@lib/i18n/client'
import { MISAENG_DESIGN } from '@lib/brand/design'
import { WriteStepCard } from '@widgets/nyc/WriteFormLayout'
import { hrefForCommunityPost } from '@lib/constants/cities'
import {
  COMMUNITY_CREDIT_BONUS_RULES,
  COMMUNITY_CREDIT_REDEEM_OPTIONS,
  COMMUNITY_CREDIT_TIMELINE_ENTRY,
  COMMUNITY_CREDIT_TIMELINE_POST_MAX,
} from '@lib/constants/communityCredit'
import { cn } from '@lib'
import type { CommunityPost } from '@/types/nyc'
import { GoogleSignInButton } from '@widgets/nyc/GoogleSignInButton'

export type WriteMode = 'guest' | 'member'

export const FIRST_POST_BONUS =
  COMMUNITY_CREDIT_BONUS_RULES.find((rule) => rule.id === 'first-post')?.amount ?? 0

export const COFFEE_CHAT_COST =
  COMMUNITY_CREDIT_REDEEM_OPTIONS.find((option) => option.id === 'coffee-chat')
    ?.cost ?? 120

export function ChoosePhase({
  canUseGoogle,
  acceptedTerms,
  showTermsError,
  signingIn,
  onTermsChange,
  onGoogleCredential,
  onGoogleError,
  onGuest,
}: {
  canUseGoogle: boolean
  acceptedTerms: boolean
  showTermsError: boolean
  signingIn: boolean
  onTermsChange: (next: boolean) => void
  onGoogleCredential: (credential: {
    idToken: string
    email: string | null
    name: string | null
  }) => void
  onGoogleError: (message: string) => void
  onGuest: () => void
}) {
  const t = useT('reviews')
  return (
    <div>
      <p className='text-[11px] font-semibold tracking-[0.08em] text-[var(--muted)]'>
        {t('guest.choose.eyebrow')}
      </p>
      <h1 className='mt-1.5 text-[1.35rem] font-semibold tracking-[-0.03em] text-[var(--foreground)] sm:text-[1.55rem]'>
        {t('guest.choose.title')}
      </h1>
      <p className='mt-2 text-[13px] leading-relaxed text-[var(--muted)]'>
        {t('guest.choose.intro')}
      </p>

      <CreditPitch />

      <div className='mt-6 space-y-3'>
        <section className='rounded-2xl bg-white p-4 ring-1 ring-[var(--brand)]/30 sm:p-5'>
          <div className='flex items-start justify-between gap-3'>
            <div>
              <p className='text-[11px] font-semibold tracking-[0.08em] text-[var(--brand)]'>
                {t('guest.choose.recommended')}
              </p>
              <h2 className='mt-1 text-[15px] font-semibold text-[var(--foreground)]'>
                {t('guest.choose.googleTitle')}
              </h2>
            </div>
          </div>
          <ul className='mt-2.5 space-y-1.5 text-[13px] leading-relaxed text-[var(--muted-foreground)]'>
            <PitchItem>{t('guest.choose.googlePitch1')}</PitchItem>
            <PitchItem>{t('guest.choose.googlePitch2')}</PitchItem>
          </ul>
          <div className='mt-4 space-y-3'>
            <TermsConsentFields
              checked={acceptedTerms}
              onChange={onTermsChange}
              error={showTermsError}
              showLocaleToggle={false}
            />
            <GoogleSignInButton
              disabled={signingIn || !canUseGoogle}
              onCredential={onGoogleCredential}
              onError={onGoogleError}
            />
          </div>
        </section>

        <section className='rounded-2xl bg-white p-4 ring-1 ring-black/[0.06] sm:p-5'>
          <h2 className='text-[15px] font-semibold text-[var(--foreground)]'>
            {t('guest.choose.guestTitle')}
          </h2>
          <ul className='mt-2.5 space-y-1.5 text-[13px] leading-relaxed text-[var(--muted-foreground)]'>
            <PitchItem>{t('guest.choose.guestPitch1')}</PitchItem>
            <PitchItem>{t('guest.choose.guestPitch2')}</PitchItem>
          </ul>
          <button
            type='button'
            onClick={onGuest}
            className='mt-4 inline-flex h-11 w-full items-center justify-center rounded-full bg-[var(--foreground)] text-[14px] font-semibold text-white touch-manipulation transition hover:opacity-90'
          >
            {t('guest.choose.guestCta')}
          </button>
        </section>
      </div>
    </div>
  )
}

export function CreditPitch() {
  const t = useT('reviews')
  return (
    <div className='mt-5 rounded-2xl bg-brand-soft p-4 ring-1 ring-[var(--brand)]/15 sm:p-5'>
      <p className='text-[12px] font-semibold text-[var(--brand)]'>
        {t('guest.creditPitch.title')}
      </p>
      <ul className='mt-2 space-y-1.5 text-[13px] leading-relaxed text-[var(--muted-foreground)]'>
        <PitchItem accent>
          {t(
            FIRST_POST_BONUS > 0
              ? 'guest.creditPitch.perStepWithBonus'
              : 'guest.creditPitch.perStep',
            {
              perStep: COMMUNITY_CREDIT_TIMELINE_ENTRY,
              max: COMMUNITY_CREDIT_TIMELINE_POST_MAX,
              bonus: FIRST_POST_BONUS,
            },
          )}
        </PitchItem>
        <PitchItem accent>
          {t('guest.creditPitch.review')}
        </PitchItem>
        <PitchItem accent>
          {t('guest.creditPitch.coffeeChat', { cost: COFFEE_CHAT_COST })}
        </PitchItem>
        <PitchItem accent>
          {t('guest.creditPitch.optionalSignup')}
        </PitchItem>
      </ul>
    </div>
  )
}

export function PitchItem({
  children,
  accent = false,
}: {
  children: ReactNode
  accent?: boolean
}) {
  return (
    <li className='flex gap-2'>
      <span
        className={cn(
          'mt-[7px] size-1.5 shrink-0 rounded-full',
          accent ? 'bg-[var(--brand)]/70' : 'bg-[var(--muted)]/60',
        )}
        aria-hidden
      />
      <span>{children}</span>
    </li>
  )
}

/* ---------- 2) 작성 ---------- */

export function WriteHero({ mode, writeLabel }: { mode: WriteMode; writeLabel: string }) {
  const t = useT('reviews')
  return (
    <div>
      <p className='text-[11px] font-semibold tracking-[0.08em] text-[var(--muted)]'>
        {mode === 'member' ? t('guest.hero.memberEyebrow') : t('guest.choose.guestTitle')}
      </p>
      <h1 className='mt-1.5 text-[1.35rem] font-semibold tracking-[-0.03em] text-[var(--foreground)] sm:text-[1.55rem]'>
        {writeLabel}
      </h1>
      <p className='mt-2 text-[13px] leading-relaxed text-[var(--muted)]'>
        {mode === 'member'
          ? t('guest.hero.memberIntro')
          : t('guest.hero.guestIntro')}
      </p>
    </div>
  )
}

export function CreditPreview({
  timelineCount,
  mode,
}: {
  timelineCount: number
  mode: WriteMode
}) {
  const t = useT('reviews')
  const estimated = Math.min(
    timelineCount * COMMUNITY_CREDIT_TIMELINE_ENTRY,
    COMMUNITY_CREDIT_TIMELINE_POST_MAX,
  )
  return (
    <div className='flex flex-wrap items-center justify-between gap-2 rounded-xl bg-brand-soft px-4 py-3 text-[13px] ring-1 ring-[var(--brand)]/15'>
      <span className='text-[var(--muted-foreground)]'>
        {t('guest.preview.count', { count: timelineCount })}
      </span>
      <span className='font-semibold text-[var(--brand)]'>
        {t(
          `guest.preview.${mode === 'member' ? 'member' : 'guest'}${FIRST_POST_BONUS > 0 ? 'WithBonus' : ''}`,
          { credit: estimated, bonus: FIRST_POST_BONUS },
        )}
      </span>
    </div>
  )
}

/* ---------- 3) 완료 ---------- */

export function DonePhase({
  post,
  credit,
  city,
  listHref,
  creditHref,
  isMember,
  claim,
  canUseGoogle,
  acceptedTerms,
  showTermsError,
  signingIn,
  onTermsChange,
  onGoogleCredential,
  onGoogleError,
}: {
  post: CommunityPost
  credit: GuestJobReviewCreditInfo
  city: Parameters<typeof hrefForCommunityPost>[1]
  listHref: string
  creditHref: string
  isMember: boolean
  claim: { linkedCount: number; creditAwarded: number } | null
  canUseGoogle: boolean
  acceptedTerms: boolean
  showTermsError: boolean
  signingIn: boolean
  onTermsChange: (next: boolean) => void
  onGoogleCredential: (credential: {
    idToken: string
    email: string | null
    name: string | null
  }) => void
  onGoogleError: (message: string) => void
}) {
  const t = useT('reviews')
  const postHref = hrefForCommunityPost(post, city)
  const linkedNow = credit.linked || (claim?.linkedCount ?? 0) > 0
  const awarded = credit.linked ? credit.awarded : claim?.creditAwarded ?? 0
  const pending = credit.estimated + credit.firstPostBonus

  return (
    <div>
      <div className='rounded-2xl bg-white p-5 ring-1 ring-black/[0.06] sm:p-6'>
        <p className='text-[11px] font-semibold tracking-[0.08em] text-[var(--brand)]'>
          {t('guest.done.eyebrow')}
        </p>
        <h1 className='mt-1.5 text-[1.35rem] font-semibold tracking-[-0.03em] text-[var(--foreground)] sm:text-[1.5rem]'>
          {t('guest.done.title')}
        </h1>
        <p className='mt-2 text-[13px] leading-relaxed text-[var(--muted)]'>
          {t('guest.done.body', {
            title: post.title,
            count: post.jobReviewTimeline.length,
          })}
        </p>

        <div className='mt-4 rounded-xl bg-brand-soft px-4 py-3.5 ring-1 ring-[var(--brand)]/15'>
          {linkedNow ? (
            <>
              <p className='text-[13px] font-semibold text-[var(--brand)]'>
                {awarded > 0
                  ? t('guest.done.awarded', { credit: awarded })
                  : credit.pendingReview
                    ? t('guest.done.linkedReviewPending')
                    : t('guest.done.linked')}
              </p>
              <p className='mt-1 text-[12px] leading-relaxed text-[var(--muted-foreground)]'>
                {t('guest.done.coffeeChat', { cost: COFFEE_CHAT_COST })}
              </p>
            </>
          ) : (
            <>
              <p className='text-[13px] font-semibold text-[var(--brand)]'>
                {credit.pendingReview
                  ? t('guest.done.pendingReview')
                  : t('guest.done.pending', { credit: pending })}
              </p>
              <p className='mt-1 text-[12px] leading-relaxed text-[var(--muted-foreground)]'>
                {credit.pendingReview
                  ? t('guest.done.pendingReviewNote')
                  : t(
                      credit.firstPostBonus > 0
                        ? 'guest.done.breakdownWithBonus'
                        : 'guest.done.breakdown',
                      {
                        count: post.jobReviewTimeline.length,
                        credit: credit.estimated,
                        bonus: credit.firstPostBonus,
                      },
                    )}
              </p>
            </>
          )}
        </div>

        <div className='mt-4 flex flex-col gap-2 sm:flex-row'>
          <Link
            href={postHref}
            className='inline-flex h-11 flex-1 items-center justify-center rounded-full bg-[var(--foreground)] text-[14px] font-semibold text-white transition hover:opacity-90'
          >
            {t('guest.done.viewPost')}
          </Link>
          <Link
            href={linkedNow ? creditHref : listHref}
            className='inline-flex h-11 flex-1 items-center justify-center rounded-full bg-white text-[14px] font-semibold text-[var(--foreground)] ring-1 ring-black/[0.1] transition hover:bg-[#fafafa]'
          >
            {linkedNow ? t('guest.done.viewCredit') : t('guest.done.toList')}
          </Link>
        </div>
      </div>

      {!isMember && !linkedNow ? (
        <section className='mt-4 rounded-2xl bg-white p-5 ring-1 ring-[var(--brand)]/30 sm:p-6'>
          <p className='text-[11px] font-semibold tracking-[0.08em] text-[var(--brand)]'>
            {t('guest.done.optional')}
          </p>
          <h2 className='mt-1 text-[16px] font-semibold text-[var(--foreground)]'>
            {t('guest.done.signupTitle', { brand: BRAND_CONFIG.name })}
          </h2>
          <ul className='mt-2.5 space-y-1.5 text-[13px] leading-relaxed text-[var(--muted-foreground)]'>
            <PitchItem>
              {credit.pendingReview
                ? t('guest.done.signupPitch1Review')
                : t('guest.done.signupPitch1', { credit: pending })}
            </PitchItem>
            <PitchItem>{t('guest.done.signupPitch2')}</PitchItem>
            <PitchItem>{t('guest.done.signupPitch3')}</PitchItem>
          </ul>
          {claim && claim.linkedCount === 0 ? (
            <p className='mt-3 rounded-xl bg-[#f4f5f7] px-3.5 py-2.5 text-[12px] leading-relaxed text-[var(--muted-foreground)]'>
              {t('guest.done.emailMismatch')}
            </p>
          ) : null}
          <div className='mt-4 space-y-3'>
            <TermsConsentFields
              checked={acceptedTerms}
              onChange={onTermsChange}
              error={showTermsError}
              showLocaleToggle={false}
            />
            <GoogleSignInButton
              disabled={signingIn || !canUseGoogle}
              onCredential={onGoogleCredential}
              onError={onGoogleError}
            />
          </div>
          <p className='mt-3 text-center text-[12px] text-[var(--muted)]'>
            {t('guest.done.skipNote')}{' '}
            <Link href={listHref} className='underline-offset-2 hover:underline'>
              {t('guest.done.skip')}
            </Link>
          </p>
        </section>
      ) : null}
    </div>
  )
}

/* ---------- 공용 ---------- */

export function CreateSection({
  step,
  title,
  description,
  children,
}: {
  step: number
  title: string
  description?: string
  children: ReactNode
}) {
  if (MISAENG_DESIGN) {
    return (
      <div data-autosave-section={`step-${step}`}>
        <WriteStepCard step={step} title={title} description={description}>
          {children}
        </WriteStepCard>
      </div>
    )
  }
  return (
    <section data-autosave-section={`step-${step}`}>
      <div className='mb-3 flex items-start gap-3'>
        <span className='inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-[var(--foreground)] text-[12px] font-bold text-white'>
          {step}
        </span>
        <div className='min-w-0'>
          <h2 className='text-[15px] font-semibold text-[var(--foreground)]'>
            {title}
          </h2>
          {description ? (
            <p className='mt-0.5 text-[12px] leading-relaxed text-[var(--muted)]'>
              {description}
            </p>
          ) : null}
        </div>
      </div>
      <div className='pl-10'>{children}</div>
    </section>
  )
}

export const inputClass =
  'mt-1.5 h-11 w-full rounded-xl bg-white px-3.5 text-[15px] outline-none ring-1 ring-black/[0.08] transition placeholder:text-[var(--muted)] focus:ring-black/20'

export function Field({
  label,
  required,
  hint,
  className,
  children,
}: {
  label: string
  required?: boolean
  hint?: string
  className?: string
  children: ReactNode
}) {
  return (
    <label className={cn('block', className)}>
      <span className='flex items-baseline justify-between gap-2'>
        <span className='text-[13px] font-medium text-[var(--foreground)]'>
          {label}
          {required ? <span className='text-[var(--brand)]'> *</span> : null}
        </span>
        {hint ? (
          <span className='text-[11px] text-[var(--muted)]'>{hint}</span>
        ) : null}
      </span>
      {children}
    </label>
  )
}
