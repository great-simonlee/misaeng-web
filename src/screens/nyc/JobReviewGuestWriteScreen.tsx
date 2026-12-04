'use client'

import type { FormEvent } from 'react'
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { LoadingState, TipTapEditor } from '@components'
import { useConsentLocale } from '@components/consent/ConsentLocaleProvider'
import { NicknameAvailabilityHint } from '@components/NicknameAvailabilityHint'
import { useAuth } from '@hooks/useAuth'
import { useCity, useCityPath } from '@hooks/useCity'
import { useNicknameAvailability } from '@hooks/useNicknameAvailability'
import { useStepAutosave } from '@hooks/useStepAutosave'
import { getErrorMessage, useToast } from '@hooks/useToast'
import {
  claimGuestPostsRequest,
  createGuestJobReviewRequest,
  type GuestJobReviewCreditInfo,
  localizeCommunityError,
} from '@lib/community/client'
import { COMMUNITY_BODY_MAX } from '@lib/community/food'
import {
  GUEST_NICKNAME_MAX,
  GUEST_NICKNAME_MIN,
  isValidGuestEmail,
  isValidGuestNickname,
  isValidLinkedinUrl,
} from '@lib/community/guest'
import { htmlToPlainText } from '@lib/community/html'
import {
  JOB_REVIEW_TIPS_MAX,
  getJobReviewTypeLabel,
  isJobReviewTimelineEntryComplete,
  isJobReviewTimelineEntryFilled,
  normalizeJobReviewTimeline,
  type JobReviewTimelineEntry,
} from '@lib/community/jobReview'
import { useFormat, useT } from '@lib/i18n/client'
import { MISAENG_DESIGN } from '@lib/brand/design'
import { WriteColumns, WriteSubmitCard, writeSubmitClass } from '@widgets/nyc/WriteFormLayout'
import { isAccountSuspended } from '@lib/community/schoolGate'
import { clearWriteDraft, loadWriteDraft, saveWriteDraft } from '@lib/community/writeDraft'
import { DEFAULT_PRIVACY_VERSION, DEFAULT_TERMS_VERSION } from '@lib/consent/copy'
import type { LegalPolicy } from '@lib/consent/types'
import { communityBoardKey } from '@lib/constants/nyc'
import { isGoogleSignInConfigured } from '@lib/google/config'
import { cn } from '@lib'
import type { CommunityPost, JobReviewTypeId } from '@/types/nyc'
import { AccountSuspendedNotice } from '@widgets/nyc/AccountSuspendedNotice'
import { BoardBackLink, BoardPageShell } from '@widgets/nyc/BoardPageShell'
import { CommunityWritingGuidelines } from '@widgets/nyc/CommunityWritingGuidelines'
import { JobReviewTimelineEditor } from '@widgets/nyc/JobReviewTimelineEditor'
import { JobReviewTypePicker } from '@widgets/nyc/JobReviewTypeBadge'
import { JobReviewOutcomePicker } from '@widgets/nyc/JobReviewOutcomePicker'
import { ContactSourcePicker } from '@widgets/nyc/ContactSourcePicker'
import { isContactSourceComplete } from '@lib/community/contactSources'
import type { JobReviewOutcomeId } from '@lib/community/jobReview'
import { isJobReviewCompanyCategory, JobReviewCompanyFields } from '@widgets/nyc/JobReviewCompanyFields'
import { WriteDraftActions } from '@widgets/nyc/WriteDraftActions'
import { AutosaveNotice } from '@widgets/nyc/AutosaveNotice'
import {
  type WriteMode,
  ChoosePhase,
  WriteHero,
  CreditPreview,
  DonePhase,
  CreateSection,
  inputClass,
  Field,
} from './job-review-guest/phases'

/**
 * 가입 없이 남기는 면접·취업 후기 (현직자 초대용).
 * 1) 선택: Google로 가입하고 남기기 / 가입 없이 남기기
 * 2) 작성: 연락처(닉네임·이메일·LinkedIn·커피챗) + 기존 후기 폼
 * 3) 완료: 크레딧 안내 + 선택적 가입(같은 이메일이면 글·크레딧 자동 연결)
 */

type Phase = 'choose' | 'write' | 'done'

type GuestWriteDraft = {
  nickname: string
  email: string
  linkedinUrl: string
  coffeeChatOk: boolean
  postTitle: string
  contentHtml: string
  location: string
  industry: string
  jobReviewType: JobReviewTypeId | null
  timeline: JobReviewTimelineEntry[]
}

const BOARD_ID = 'job-review' as const

const DRAFT_UID_GUEST = 'guest'

export function JobReviewGuestWriteScreen() {
  const city = useCity()
  const href = useCityPath()
  const { user, profile, loading, signInGoogle } = useAuth()
  const { success, error: toastError } = useToast()
  const t = useT('reviews')
  const tCommunity = useT('community')
  const tCommon = useT('common')
  const format = useFormat()
  const { locale } = useConsentLocale()

  const [phase, setPhase] = useState<Phase>('choose')
  const [mode, setMode] = useState<WriteMode>('guest')

  // 연락처
  const [nickname, setNickname] = useState('')
  const [email, setEmail] = useState('')
  const [linkedinUrl, setLinkedinUrl] = useState('')
  const [coffeeChatOk, setCoffeeChatOk] = useState(false)
  const [guidelinesAccepted, setGuidelinesAccepted] = useState(false)
  const [honeypot, setHoneypot] = useState('')

  // 후기 본문 (JobReviewWriteScreen 생성 폼과 동일)
  const [postTitle, setPostTitle] = useState('')
  const [contentHtml, setContentHtml] = useState('')
  const [location, setLocation] = useState('')
  const [industry, setIndustry] = useState('')
  const [jobReviewType, setJobReviewType] = useState<JobReviewTypeId | null>(null)
  const [jobReviewSource, setJobReviewSource] = useState<string | null>(null)
  const [jobReviewSourceOrgId, setJobReviewSourceOrgId] = useState<string | null>(null)
  const [jobReviewOutcome, setJobReviewOutcome] = useState<JobReviewOutcomeId | null>(null)
  const sourceComplete = isContactSourceComplete(jobReviewSource, jobReviewSourceOrgId)
  const [timeline, setTimeline] = useState<JobReviewTimelineEntry[]>([])
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null)
  const [draftHydrated, setDraftHydrated] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<{
    post: CommunityPost
    credit: GuestJobReviewCreditInfo
  } | null>(null)

  // Google 가입 (선택 단계 · 완료 단계 공용)
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [showTermsError, setShowTermsError] = useState(false)
  const [policy, setPolicy] = useState<LegalPolicy | null>(null)
  const [signingIn, setSigningIn] = useState(false)
  const [claim, setClaim] = useState<{
    linkedCount: number
    creditAwarded: number
  } | null>(null)
  const canUseGoogle = useMemo(() => isGoogleSignInConfigured(), [])

  const consentPayload = useMemo(
    () => ({
      acceptedTerms,
      termsVersion: policy?.termsVersion || DEFAULT_TERMS_VERSION,
      privacyVersion: policy?.privacyVersion || DEFAULT_PRIVACY_VERSION,
      uiLanguage: locale,
    }),
    [acceptedTerms, locale, policy?.privacyVersion, policy?.termsVersion],
  )

  useEffect(() => {
    let cancelled = false
    void fetch('/api/legal/policy', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data: { policy?: LegalPolicy }) => {
        if (!cancelled && data?.policy) setPolicy(data.policy)
      })
      .catch(() => null)
    return () => {
      cancelled = true
    }
  }, [])

  // 이미 로그인한 사용자는 선택 단계를 건너뛰고 계정에 바로 연결해 작성
  useEffect(() => {
    if (loading || !user) return
    setMode('member')
    if (phase === 'choose') setPhase('write')
    setEmail((prev) => prev || user.email || '')
    setNickname((prev) => prev || profile?.nickname?.trim() || '')
  }, [loading, user, profile?.nickname, phase])

  const draftUid = user?.uid || DRAFT_UID_GUEST

  const nicknameAvailability = useNicknameAvailability(nickname, {
    scope: 'guest',
    currentNickname: profile?.nickname,
    enabled: phase === 'write' && isValidGuestNickname(nickname),
  })

  useEffect(() => {
    if (loading || draftHydrated) return
    const stored = loadWriteDraft<GuestWriteDraft>(BOARD_ID, city, `${draftUid}:share`)
    if (stored) {
      setNickname((prev) => prev || stored.data.nickname || '')
      setEmail((prev) => prev || stored.data.email || '')
      setLinkedinUrl(stored.data.linkedinUrl || '')
      setCoffeeChatOk(Boolean(stored.data.coffeeChatOk))
      setPostTitle(stored.data.postTitle || '')
      setContentHtml(stored.data.contentHtml || '')
      setLocation(stored.data.location || '')
      setIndustry(stored.data.industry || '')
      setJobReviewType(stored.data.jobReviewType ?? null)
      setTimeline(Array.isArray(stored.data.timeline) ? stored.data.timeline : [])
      setDraftSavedAt(stored.savedAt)
    }
    setDraftHydrated(true)
  }, [city, draftHydrated, draftUid, loading])

  const persistDraft = useCallback((): number => {
    const savedAt = saveWriteDraft<GuestWriteDraft>(
      BOARD_ID,
      city,
      `${draftUid}:share`,
      {
        nickname,
        email,
        linkedinUrl,
        coffeeChatOk,
        postTitle,
        contentHtml,
        location,
        industry,
        jobReviewType,
        timeline,
      },
    )
    setDraftSavedAt(savedAt)
    return savedAt
  }, [
    city,
    coffeeChatOk,
    contentHtml,
    draftUid,
    email,
    industry,
    jobReviewType,
    linkedinUrl,
    location,
    nickname,
    postTitle,
    timeline,
  ])

  const handleSaveDraft = useCallback(() => {
    try {
      persistDraft()
      success(t('write.draftSaved'))
    } catch {
      toastError(t('write.draftSaveFailed'))
    }
  }, [persistDraft, success, t, toastError])

  const { requestSave, handleSectionFocus } = useStepAutosave(() => {
    try {
      persistDraft()
    } catch (err) {
      console.error('Guest job review autosave error:', err)
    }
  }, draftHydrated && phase === 'write' && !submitting)

  const handleGoogleCredential = useCallback(
    async (
      credential: { idToken: string; email: string | null; name: string | null },
      after: 'write' | 'claim',
    ) => {
      if (!acceptedTerms) {
        setShowTermsError(true)
        return
      }
      setSigningIn(true)
      try {
        await signInGoogle({ ...credential, consent: consentPayload })
        if (after === 'write') {
          setMode('member')
          setPhase('write')
          success(t('guest.signedIn'))
          return
        }
        try {
          const claimed = await claimGuestPostsRequest()
          setClaim({
            linkedCount: claimed.posts.length,
            creditAwarded: claimed.creditAwarded,
          })
          success(
            claimed.posts.length > 0
              ? t('guest.claimLinked')
              : t('guest.claimDone'),
          )
        } catch (claimError) {
          setClaim({ linkedCount: 0, creditAwarded: 0 })
          toastError(getErrorMessage(localizeCommunityError(claimError, tCommunity), t('guest.claimFailed')))
        }
      } catch (err) {
        toastError(getErrorMessage(localizeCommunityError(err, tCommunity), t('guest.googleFailed')))
      } finally {
        setSigningIn(false)
      }
    },
    [acceptedTerms, consentPayload, signInGoogle, success, t, tCommunity, toastError],
  )

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()

    if (!isValidGuestNickname(nickname)) {
      toastError(
        t('guest.errors.nicknameLength', {
          min: GUEST_NICKNAME_MIN,
          max: GUEST_NICKNAME_MAX,
        }),
      )
      return
    }
    if (nicknameAvailability.status === 'taken') {
      toastError(t('guest.errors.nicknameTaken'))
      return
    }
    if (!isValidGuestEmail(email)) {
      toastError(t('guest.errors.emailInvalid'))
      return
    }
    if (!isValidLinkedinUrl(linkedinUrl)) {
      toastError(t('guest.errors.linkedinInvalid'))
      return
    }
    if (!jobReviewType) {
      toastError(t('jobReview.write.errors.typeRequired'))
      return
    }
    // A review without the company shows no name in the lists (owner 12-04)
    if (!location.trim()) {
      toastError(t('jobReview.write.errors.companyRequired'))
      return
    }
    if (!isJobReviewCompanyCategory(industry)) {
      toastError(t('jobReview.write.errors.companyCategoryRequired'))
      return
    }
    if (!postTitle.trim()) {
      toastError(t('guest.errors.titleRequired'))
      return
    }

    const plain = htmlToPlainText(contentHtml)
    if (!plain) {
      toastError(t('jobReview.write.errors.tipsRequired'))
      return
    }
    if (plain.length > COMMUNITY_BODY_MAX) {
      toastError(
        t('jobReview.write.errors.tipsTooLong', {
          max: format.number(COMMUNITY_BODY_MAX),
        }),
      )
      return
    }

    const readyTimeline = timeline.filter(isJobReviewTimelineEntryComplete)
    const normalizedTimeline = normalizeJobReviewTimeline(readyTimeline)
    if (normalizedTimeline.length === 0) {
      toastError(
        t('jobReview.write.errors.timelineRequired'),
      )
      return
    }
    // Every step needs its 「어땠나요?」 text (owner 11-26; the server refuses it too)
    if (normalizedTimeline.some((entry) => !htmlToPlainText(entry.stageReviewHtml || ''))) {
      toastError(t('jobReview.write.errors.stageReviewRequired'))
      return
    }
    const incomplete = timeline.find(
      (entry) =>
        isJobReviewTimelineEntryFilled(entry) &&
        !isJobReviewTimelineEntryComplete(entry),
    )
    if (incomplete) {
      toastError(t('write.errors.timelineIncomplete'))
      return
    }
    if (!jobReviewOutcome) {
      toastError(t('jobReview.write.errors.outcomeRequired'))
      return
    }
    if (!jobReviewSource || !sourceComplete) {
      toastError(
        jobReviewSource === 'student-org'
          ? t('contactSource.studentOrg.required')
          : t('jobReview.write.errors.sourceRequired'),
      )
      return
    }
    if (!guidelinesAccepted) {
      toastError(t('guest.errors.guidelinesRequired'))
      return
    }

    setSubmitting(true)
    try {
      const created = await createGuestJobReviewRequest({
        title: postTitle.trim(),
        contentHtml,
        location: location.trim(),
        jobReviewIndustry: industry.trim() || null,
        detail: getJobReviewTypeLabel(jobReviewType),
        jobReviewType,
        jobReviewTimeline: normalizedTimeline,
        jobReviewTips: plain.slice(0, JOB_REVIEW_TIPS_MAX) || null,
        jobReviewSource,
        jobReviewSourceOrgId,
        jobReviewOutcome,
        guest: {
          nickname: nickname.trim(),
          email: email.trim(),
          linkedinUrl: linkedinUrl.trim(),
          coffeeChatOk,
          guidelinesAccepted,
        },
        website: honeypot,
      })
      // 작성 도중 로그인했다면 게스트 키에도 예전 초안이 남아 있다.
      clearWriteDraft(BOARD_ID, city, `${draftUid}:share`)
      clearWriteDraft(BOARD_ID, city, `${DRAFT_UID_GUEST}:share`)
      setResult(created)
      setPhase('done')
      setAcceptedTerms(false)
      setShowTermsError(false)
      success(t('guest.created'))
      if (typeof window !== 'undefined') window.scrollTo({ top: 0 })
    } catch (err) {
      toastError(getErrorMessage(localizeCommunityError(err, tCommunity), t('guest.createFailed')))
    } finally {
      setSubmitting(false)
    }
  }

  if (user && isAccountSuspended(profile)) {
    return <AccountSuspendedNotice />
  }

  const listHref = href(`/${BOARD_ID}`)
  // Same step sections in both layouts
  const guestSections = (
    <>
              <CreateSection
                step={1}
                title={t('guest.authorSection')}
                description={
                  mode === 'member'
                    ? t('guest.authorSectionMember')
                    : t('guest.authorSectionGuest')
                }
              >
                <div className='space-y-4'>
                  <Field
                    label={t('guest.nicknameLabel')}
                    required
                    hint={t('guest.nicknameHint')}
                  >
                    <input
                      required
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      className={inputClass}
                      maxLength={GUEST_NICKNAME_MAX}
                      placeholder={t('guest.nicknamePlaceholder')}
                      autoComplete='nickname'
                    />
                    <NicknameAvailabilityHint
                      availability={nicknameAvailability}
                      className='mt-1.5'
                    />
                  </Field>
                  <Field
                    label={t('guest.emailLabel')}
                    required
                    hint={
                      mode === 'member'
                        ? t('guest.emailHintMember')
                        : t('guest.emailHintGuest')
                    }
                  >
                    <input
                      required
                      type='email'
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      readOnly={mode === 'member' && Boolean(user?.email)}
                      className={cn(
                        inputClass,
                        mode === 'member' && user?.email && 'bg-[#f4f5f7] text-[var(--muted-foreground)]',
                      )}
                      placeholder='you@company.com'
                      autoComplete='email'
                    />
                  </Field>
                  <Field
                    label={t('guest.linkedinLabel')}
                    required
                    hint={t('guest.linkedinHint')}
                  >
                    {/* type=text: 브라우저의 url 검증은 스킴 없는 붙여넣기를 막는다. 형식은 제출 시 normalizeLinkedinUrl로 검사 */}
                    <input
                      required
                      type='text'
                      inputMode='url'
                      value={linkedinUrl}
                      onChange={(e) => setLinkedinUrl(e.target.value)}
                      className={inputClass}
                      placeholder='https://www.linkedin.com/in/your-name'
                      autoComplete='url'
                    />
                  </Field>
                  <label className='flex cursor-pointer items-start gap-3 rounded-xl bg-[#f4f5f7] px-3.5 py-3 ring-1 ring-black/[0.05]'>
                    <input
                      type='checkbox'
                      checked={coffeeChatOk}
                      onChange={(e) => setCoffeeChatOk(e.target.checked)}
                      className='mt-0.5 size-4 shrink-0 accent-[var(--brand)]'
                    />
                    <span className='min-w-0'>
                      <span className='block text-[13px] font-medium text-[var(--foreground)]'>
                        {t('guest.coffeeChatLabel')}{' '}
                        <span className='font-normal text-[var(--muted)]'>
                          {t('guest.optional')}
                        </span>
                      </span>
                      <span className='mt-0.5 block text-[12px] leading-relaxed text-[var(--muted)]'>
                        {t('guest.coffeeChatHint')}
                      </span>
                    </span>
                  </label>
                </div>
                {/* 허니팟 — 스크린리더·사람에게는 보이지 않음 */}
                <div className='hidden' aria-hidden>
                  <label>
                    Website
                    <input
                      tabIndex={-1}
                      autoComplete='off'
                      value={honeypot}
                      onChange={(e) => setHoneypot(e.target.value)}
                    />
                  </label>
                </div>
              </CreateSection>

              <CreateSection step={2} title={t('jobReview.write.typeSection')}>
                <JobReviewTypePicker
                  value={jobReviewType}
                  onChange={(next) => {
                    setJobReviewType(next)
                    requestSave()
                  }}
                />
              </CreateSection>

              <CreateSection
                step={3}
                title={t('jobReview.write.basicSection')}
                description={t('jobReview.write.basicSectionDescription')}
              >
                <Field label={t('write.titleLabel')} required>
                  <input
                    required
                    value={postTitle}
                    onChange={(e) => setPostTitle(e.target.value)}
                    className={inputClass}
                    placeholder={tCommunity(communityBoardKey(BOARD_ID, 'titlePlaceholder'))}
                  />
                </Field>
                <JobReviewCompanyFields
                  className='mt-4'
                  location={location}
                  industry={industry}
                  onLocationChange={(next) => {
                    setLocation(next)
                    requestSave()
                  }}
                  onIndustryChange={(next) => {
                    setIndustry(next)
                    requestSave()
                  }}
                />
              </CreateSection>

              <CreateSection
                step={4}
                title={t('jobReview.write.timelineSection')}
                description={t('write.timelineSectionDescription')}
              >
                <JobReviewTimelineEditor
                  value={timeline}
                  onChange={setTimeline}
                  jobReviewType={jobReviewType}
                  mode='create'
                  onEntryCommit={requestSave}
                />
              </CreateSection>

              <CreateSection
                step={5}
                title={t('jobReview.write.tipsTitle')}
                description={t('jobReview.write.tipsDescription')}
              >
                <TipTapEditor
                  value={contentHtml}
                  onChange={setContentHtml}
                  placeholder={t('jobReview.write.tipsPlaceholder')}
                  minHeightClassName='min-h-[200px]'
                  contentClassName='!text-[13px] !leading-[1.65]'
                  simpleToolbar
                  maxLength={COMMUNITY_BODY_MAX}
                />
              </CreateSection>

              <CreateSection
                step={6}
                title={t('jobReview.write.outcomeSection')}
                description={t('jobReview.write.outcomeSectionDescription')}
              >
                <JobReviewOutcomePicker value={jobReviewOutcome} onChange={setJobReviewOutcome} />
              </CreateSection>

              <CreateSection
                step={7}
                title={t('jobReview.write.sourceSection')}
                description={t('jobReview.write.sourceSectionDescription')}
              >
                <ContactSourcePicker
                  source={jobReviewSource}
                  orgId={jobReviewSourceOrgId}
                  onChange={({ source, orgId }) => {
                    setJobReviewSource(source)
                    setJobReviewSourceOrgId(orgId)
                  }}
                />
              </CreateSection>

    </>
  )

  return (
    <BoardPageShell width={MISAENG_DESIGN ? 'wide' : 'narrow'} rail={MISAENG_DESIGN ? null : undefined}>
      <div className={MISAENG_DESIGN ? 'pb-16 pt-4 sm:pt-5 lg:pt-6' : 'pb-16 pt-4 sm:pt-6'}>
        <BoardBackLink
          href={listHref}
          label={t('guest.backToList')}
          className='mb-5'
        />

        {phase === 'choose' ? (
          <div className={MISAENG_DESIGN ? 'max-w-2xl' : undefined}>
          <ChoosePhase
            canUseGoogle={canUseGoogle}
            acceptedTerms={acceptedTerms}
            showTermsError={showTermsError}
            signingIn={signingIn || loading}
            onTermsChange={(next) => {
              setAcceptedTerms(next)
              if (next) setShowTermsError(false)
            }}
            onGoogleCredential={(credential) =>
              void handleGoogleCredential(credential, 'write')
            }
            onGoogleError={toastError}
            onGuest={() => {
              setMode('guest')
              setPhase('write')
            }}
          />
          </div>
        ) : null}

        {phase === 'write' && !draftHydrated ? (
          <LoadingState label={t('guest.checkingDraft')} />
        ) : null}

        {phase === 'write' && draftHydrated ? (
          <>
            <WriteHero mode={mode} writeLabel={tCommunity(communityBoardKey(BOARD_ID, 'writeLabel'))} />
            {MISAENG_DESIGN ? (
            <form onSubmit={(e) => void handleSubmit(e)} onFocus={handleSectionFocus}>
              <WriteColumns
                main={
                  <>
                    {guestSections}
                  </>
                }
                aside={
                  <>
                    <div className='rounded-[1.375rem] bg-white p-5 ring-1 ring-[var(--card-ring)] [&>section]:space-y-3'>
              <section className='space-y-3'>
                <CommunityWritingGuidelines />
                <label className='flex cursor-pointer items-start gap-3 px-1'>
                  <input
                    type='checkbox'
                    checked={guidelinesAccepted}
                    onChange={(e) => setGuidelinesAccepted(e.target.checked)}
                    className='mt-0.5 size-4 shrink-0 accent-[var(--brand)]'
                  />
                  <span className='text-[13px] leading-relaxed text-[var(--foreground)]'>
                    {t('guest.guidelinesAgree')}
                    <span className='text-[var(--brand)]'> *</span>
                  </span>
                </label>
              </section>
                    </div>

              <CreditPreview timelineCount={timeline.filter(isJobReviewTimelineEntryComplete).length} mode={mode} />

                    <WriteSubmitCard
                      missing={[
                        !jobReviewType ? t('jobReview.write.typeSection') : null,
                        !location.trim() ? t('jobReview.write.company.nameLabel') : null,
                        !isJobReviewCompanyCategory(industry) ? t('jobReview.write.company.categoryLabel') : null,
                        !postTitle.trim() ? t('write.titleLabel') : null,
                        !jobReviewOutcome ? t('jobReview.write.outcomeSection') : null,
                        !sourceComplete ? t('jobReview.write.sourceSection') : null,
                      ].filter((item): item is string => Boolean(item))}
                      submit={
                <button
                  type='submit'
                  disabled={
                    submitting || !postTitle.trim() || !jobReviewType || !jobReviewOutcome || !sourceComplete
                  }
                  className={writeSubmitClass}
                >
                  {submitting
                    ? t('write.submitting')
                    : !jobReviewType
                      ? t('write.selectTypeFirst')
                      : !jobReviewOutcome
                        ? t('jobReview.write.errors.outcomeRequired')
                        : !sourceComplete
                          ? t('jobReview.write.selectSourceFirst')
                          : mode === 'member'
                        ? t('write.submit')
                        : t('guest.submitGuest')}
                </button>
                      }
                      extra={
                        <>
                          <button
                            type='button'
                            onClick={handleSaveDraft}
                            disabled={submitting}
                            className='inline-flex h-11 w-full items-center justify-center rounded-full bg-white text-[14px] font-semibold text-[var(--foreground)] ring-1 ring-black/[0.08] transition hover:bg-[#f7f8fa] disabled:opacity-50'
                          >
                            {tCommon('ui.draft.save')}
                          </button>
              <AutosaveNotice savedAt={draftSavedAt} />

              <p className='text-center text-[12px] text-[var(--muted)]'>
                {mode === 'guest' ? (
                  <>
                    {t('guest.footnoteBefore')}{' '}
                    <button
                      type='button'
                      onClick={() => {
                        setPhase('choose')
                        if (typeof window !== 'undefined') window.scrollTo({ top: 0 })
                      }}
                      className='font-medium text-[var(--brand)] underline-offset-2 hover:underline'
                    >
                      {t('guest.footnoteLink')}
                    </button>
                    {t('guest.footnoteAfter')}
                  </>
                ) : (
                  t('guest.footnoteMember')
                )}
              </p>
                        </>
                      }
                    />
                  </>
                }
              />
            </form>
            ) : (
            <form
              onSubmit={(e) => void handleSubmit(e)}
              onFocus={handleSectionFocus}
              className='mt-6 space-y-8'
            >
              <AutosaveNotice savedAt={draftSavedAt} />
              {guestSections}
              <section className='space-y-3'>
                <CommunityWritingGuidelines />
                <label className='flex cursor-pointer items-start gap-3 px-1'>
                  <input
                    type='checkbox'
                    checked={guidelinesAccepted}
                    onChange={(e) => setGuidelinesAccepted(e.target.checked)}
                    className='mt-0.5 size-4 shrink-0 accent-[var(--brand)]'
                  />
                  <span className='text-[13px] leading-relaxed text-[var(--foreground)]'>
                    {t('guest.guidelinesAgree')}
                    <span className='text-[var(--brand)]'> *</span>
                  </span>
                </label>
              </section>

              <CreditPreview timelineCount={timeline.filter(isJobReviewTimelineEntryComplete).length} mode={mode} />

              <WriteDraftActions
                onSave={handleSaveDraft}
                savedAt={draftSavedAt}
                disabled={submitting}
              >
                <button
                  type='submit'
                  disabled={
                    submitting || !postTitle.trim() || !jobReviewType || !jobReviewOutcome || !sourceComplete
                  }
                  className='inline-flex h-11 w-full items-center justify-center rounded-full bg-[var(--foreground)] text-[14px] font-semibold text-white touch-manipulation transition hover:opacity-90 disabled:opacity-50 sm:h-12 sm:text-[15px]'
                >
                  {submitting
                    ? t('write.submitting')
                    : !jobReviewType
                      ? t('write.selectTypeFirst')
                      : !jobReviewOutcome
                        ? t('jobReview.write.errors.outcomeRequired')
                        : !sourceComplete
                          ? t('jobReview.write.selectSourceFirst')
                          : mode === 'member'
                        ? t('write.submit')
                        : t('guest.submitGuest')}
                </button>
              </WriteDraftActions>

              <p className='text-center text-[12px] text-[var(--muted)]'>
                {mode === 'guest' ? (
                  <>
                    {t('guest.footnoteBefore')}{' '}
                    <button
                      type='button'
                      onClick={() => {
                        setPhase('choose')
                        if (typeof window !== 'undefined') window.scrollTo({ top: 0 })
                      }}
                      className='font-medium text-[var(--brand)] underline-offset-2 hover:underline'
                    >
                      {t('guest.footnoteLink')}
                    </button>
                    {t('guest.footnoteAfter')}
                  </>
                ) : (
                  t('guest.footnoteMember')
                )}
              </p>
            </form>
            )}
          </>
        ) : null}

        {phase === 'done' && result ? (
          <div className={MISAENG_DESIGN ? 'max-w-2xl' : undefined}>
          <DonePhase
            post={result.post}
            credit={result.credit}
            city={city}
            listHref={listHref}
            creditHref={href('/credit')}
            isMember={Boolean(user)}
            claim={claim}
            canUseGoogle={canUseGoogle}
            acceptedTerms={acceptedTerms}
            showTermsError={showTermsError}
            signingIn={signingIn}
            onTermsChange={(next) => {
              setAcceptedTerms(next)
              if (next) setShowTermsError(false)
            }}
            onGoogleCredential={(credential) =>
              void handleGoogleCredential(credential, 'claim')
            }
            onGoogleError={toastError}
          />
          </div>
        ) : null}
      </div>
    </BoardPageShell>
  )
}

/* ---------- 1) 선택 ---------- */
