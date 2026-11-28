'use client'

import { BottomSheet, BottomSheetSelect } from '@components'
import { MbtiPicker } from '@components/MbtiPicker'
import { NicknameAvailabilityHint } from '@components/NicknameAvailabilityHint'
import {
  MAX_NICKNAME_LEN,
  MIN_NICKNAME_LEN,
  isValidNickname,
  sanitizeNicknameInput,
} from '@lib/constants/profile'
import { LOCALE_NATIVE_NAMES } from '@lib/i18n/locales'
import { LanguagePicker } from '@widgets/LanguagePicker'
import { ProfileCardAction } from '@widgets/nyc/ProfileCardAction'
import { MyPageCreditSection } from '@widgets/nyc/MyPageCreditSection'
import { MyPagePremiumCard } from '@widgets/nyc/MyPagePremiumCard'
import { MISAENG_DESIGN } from '@lib/brand/design'
import type { MyPageState } from './useMyPage'
import {
  ProfileOptionChips,
  ProfileImage,
  CameraIcon,
  LogoutSection,
  ChevronIcon,
  CheckIcon,
} from './parts'

/** Left column: profile card, Premium card, sign-out (desktop). */
export function MyPageProfileColumn({ page }: { page: MyPageState }) {
  const {
    t,
    fileInputRef,
    uploading,
    setWorkplaceVerifyOpen,
    setIdentityVerifyOpen,
    profileComplete,
    showWorkplacePendingCta,
    showIdentityVerifyCta,
    affiliationLabel,
    verifiedChips,
    handleLogout,
    handleDeleteAccount,
    handlePhotoChange,
    openCompleteProfile,
    isMisaengUser,
    avatarURL,
    displayName,
    avatarName,
  } = page
  return (
    <>
      <div className='flex flex-col gap-2 lg:sticky lg:top-24'>
        <aside className='overflow-hidden rounded-[1.5rem] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_rgba(15,23,42,0.05)] ring-1 ring-black/[0.04]'>
        <div className='relative h-20 bg-[linear-gradient(135deg,#1e293b_0%,#0f172a_55%,var(--brand)_160%)] lg:h-24' />
        <div className='relative px-5 pb-6 pt-0 sm:px-6 lg:px-4 lg:pb-5'>
          <div className='text-center'>
            <div className='flex justify-center'>
              <button
                type='button'
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className='group relative -mt-10 inline-flex touch-manipulation disabled:opacity-60 lg:-mt-12'
                aria-label={t('profile.changePhotoAria')}
              >
                <ProfileImage photoURL={avatarURL} displayName={displayName} avatarName={avatarName} />
                <span className='absolute -bottom-0.5 -right-0.5 flex size-8 items-center justify-center rounded-full border-[3px] border-white bg-[var(--foreground)] text-white shadow-sm transition group-active:scale-95'>
                  {uploading ? (
                    <span className='size-3.5 animate-pulse rounded-full bg-white/70' />
                  ) : (
                    <CameraIcon />
                  )}
                </span>
              </button>
            </div>
            <input
              ref={fileInputRef}
              type='file'
              accept='image/*'
              className='hidden'
              onChange={(e) => void handlePhotoChange(e.target.files?.[0])}
            />

            <div className='mt-4 flex flex-wrap items-center justify-center gap-2'>
              <h2 className='text-[1.25rem] font-semibold tracking-[-0.02em] text-[var(--foreground)] lg:text-[1.125rem]'>
                {displayName}
              </h2>
              {isMisaengUser && (
                <span className='rounded-md bg-[var(--brand-muted)] px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-[var(--brand)]'>
                  TEAM
                </span>
              )}
            </div>
            {affiliationLabel ? (
              <p className='mt-1.5 text-[13px] text-[var(--muted-foreground)] lg:text-[12px]'>
                {affiliationLabel}
              </p>
            ) : null}
            {MISAENG_DESIGN && verifiedChips.length > 0 ? (
              <ul
                aria-label={t('verifiedChips.ariaLabel')}
                className='mt-2.5 flex flex-wrap justify-center gap-1.5'
              >
                {verifiedChips.map((chip) => (
                  <li
                    key={chip}
                    className='inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-100'
                  >
                    <CheckIcon />
                    {t(`verifiedChips.${chip}`)}
                  </li>
                ))}
              </ul>
            ) : null}

            <MyPageCreditSection className='mt-3' />
          </div>

          {showWorkplacePendingCta ? (
            <ProfileCardAction
              variant='workplacePending'
              onClick={() => setWorkplaceVerifyOpen(true)}
            />
          ) : showIdentityVerifyCta ? (
            <ProfileCardAction
              variant='identity'
              onClick={() => setIdentityVerifyOpen(true)}
            />
          ) : !profileComplete ? (
            <ProfileCardAction
              variant='profile'
              onClick={openCompleteProfile}
            />
          ) : null}

        </div>
      </aside>

        <MyPagePremiumCard className='mt-4' />

        <LogoutSection
          onLogout={() => void handleLogout()}
          onDeleteAccount={() => void handleDeleteAccount()}
          className='hidden lg:block'
        />
      </div>
    </>
  )
}

/** Profile settings: nickname, MBTI, gender, occupation. */
export function MyPageProfileSettings({ page }: { page: MyPageState }) {
  const {
    t,
    genderOptions,
    occupationOptions,
    setEditingNickname,
    setNicknameDraft,
    savingNickname,
    savingMbti,
    savingGender,
    savingOccupation,
    handleSelectMbti,
    handleSelectGender,
    handleSelectOccupation,
    nickname,
    profile,
  } = page
  return (
    <>
      <section>
        <h3 className='mb-3 px-0.5 text-[13px] font-semibold tracking-tight text-[var(--foreground)]'>
          {t('profile.title')}
        </h3>
        <div className='overflow-hidden rounded-[1.25rem] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)] ring-1 ring-black/[0.04] lg:grid lg:grid-cols-2 lg:divide-x lg:divide-[#f0f1f3]'>
          <div className='px-5 py-4'>
            <button
              type='button'
              onClick={() => {
                setNicknameDraft(nickname ?? '')
                setEditingNickname(true)
              }}
              disabled={savingNickname}
              className='flex w-full items-center gap-3 text-left touch-manipulation disabled:opacity-50'
            >
              <div className='min-w-0 flex-1'>
                <p className='text-[12px] font-medium text-[var(--muted)]'>
                  {t('profile.nicknameLabel')}
                </p>
                <p className='mt-1 truncate text-[15px] font-medium tracking-tight text-[var(--foreground)]'>
                  {nickname ?? (
                    <span className='font-normal text-[var(--muted)]'>
                      {t('profile.notSet')}
                    </span>
                  )}
                </p>
              </div>
              <span className='shrink-0 text-[12px] font-medium text-[var(--muted)]'>
                {nickname ? t('profile.edit') : t('profile.set')}
              </span>
              <ChevronIcon />
            </button>
          </div>

          <div className='border-t border-[#f0f1f3] lg:border-t-0'>
            <div className='px-5 py-4'>
              <MbtiPicker
                value={profile?.mbti ?? ''}
                onChange={(next) => void handleSelectMbti(next)}
                disabled={savingMbti}
                allowClear
              >
                {({ open, displayLabel, selected }) => (
                  <button
                    type='button'
                    onClick={open}
                    disabled={savingMbti}
                    className='flex w-full items-center gap-3 text-left touch-manipulation disabled:opacity-50'
                  >
                    <div className='min-w-0 flex-1'>
                      <p className='text-[12px] font-medium text-[var(--muted)]'>
                        MBTI
                      </p>
                      <p className='mt-1 truncate text-[15px] font-medium tracking-tight text-[var(--foreground)]'>
                        {selected ? (
                          <>
                            <span className='tracking-[0.08em]'>
                              {displayLabel.split(' · ')[0]}
                            </span>
                            {displayLabel.includes(' · ') && (
                              <span className='mt-0.5 block truncate text-[12px] font-normal text-[var(--muted)]'>
                                {displayLabel.split(' · ')[1]}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className='font-normal text-[var(--muted)]'>
                            {t('profile.notSet')}
                          </span>
                        )}
                      </p>
                    </div>
                    <span className='shrink-0 text-[12px] font-medium text-[var(--muted)]'>
                      {savingMbti
                        ? t('profile.saving')
                        : selected
                          ? t('profile.edit')
                          : t('profile.set')}
                    </span>
                    <ChevronIcon />
                  </button>
                )}
              </MbtiPicker>
            </div>
          </div>

          <div className='border-t border-[#f0f1f3] lg:border-t-0'>
            <div className='px-5 py-4'>
              <BottomSheetSelect
                title={t('profile.genderLabel')}
                value={profile?.gender ?? ''}
                onChange={(next) => void handleSelectGender(next)}
                options={genderOptions}
                disabled={savingGender}
              >
                {({ open, displayLabel, selected }) => (
                  <button
                    type='button'
                    onClick={open}
                    disabled={savingGender}
                    className='flex w-full items-center gap-3 text-left touch-manipulation disabled:opacity-50'
                  >
                    <div className='min-w-0 flex-1'>
                      <p className='text-[12px] font-medium text-[var(--muted)]'>
                        {t('profile.genderLabel')}
                      </p>
                      <p className='mt-1 truncate text-[15px] font-medium tracking-tight text-[var(--foreground)]'>
                        {selected ? (
                          displayLabel
                        ) : (
                          <span className='font-normal text-[var(--muted)]'>
                            {t('profile.notSet')}
                          </span>
                        )}
                      </p>
                    </div>
                    <span className='shrink-0 text-[12px] font-medium text-[var(--muted)]'>
                      {savingGender
                        ? t('profile.saving')
                        : selected
                          ? t('profile.edit')
                          : t('profile.set')}
                    </span>
                    <ChevronIcon />
                  </button>
                )}
              </BottomSheetSelect>
            </div>
          </div>

          <div className='border-t border-[#f0f1f3] lg:border-t-0'>
            <div className='px-5 py-4'>
              <BottomSheetSelect
                title={t('profile.occupationLabel')}
                value={profile?.occupationType ?? ''}
                onChange={(next) => void handleSelectOccupation(next)}
                options={occupationOptions}
                disabled={savingOccupation}
              >
                {({ open, displayLabel, selected }) => (
                  <button
                    type='button'
                    onClick={open}
                    disabled={savingOccupation}
                    className='flex w-full items-center gap-3 text-left touch-manipulation disabled:opacity-50'
                  >
                    <div className='min-w-0 flex-1'>
                      <p className='text-[12px] font-medium text-[var(--muted)]'>
                        {t('profile.occupationLabel')}
                      </p>
                      <p className='mt-1 truncate text-[15px] font-medium tracking-tight text-[var(--foreground)]'>
                        {selected ? (
                          displayLabel
                        ) : (
                          <span className='font-normal text-[var(--muted)]'>
                            {t('profile.notSet')}
                          </span>
                        )}
                      </p>
                    </div>
                    <span className='shrink-0 text-[12px] font-medium text-[var(--muted)]'>
                      {savingOccupation
                        ? t('profile.saving')
                        : selected
                          ? t('profile.edit')
                          : t('profile.set')}
                    </span>
                    <ChevronIcon />
                  </button>
                )}
              </BottomSheetSelect>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}

/** Language setting row. */
export function MyPageLanguageSection({ page }: { page: MyPageState }) {
  const {
    t,
    locale,
    tLanguage,
    setLanguageOpen,
    savingLanguage,
  } = page
  return (
    <>
      <section>
        <h3 className='mb-3 px-0.5 text-[13px] font-semibold tracking-tight text-[var(--foreground)]'>
          {tLanguage('settingLabel')}
        </h3>
        <div className='overflow-hidden rounded-[1.25rem] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)] ring-1 ring-black/[0.04]'>
          <button
            type='button'
            onClick={() => setLanguageOpen(true)}
            disabled={savingLanguage}
            className='flex w-full items-center gap-3 px-5 py-4 text-left touch-manipulation disabled:opacity-50'
          >
            <div className='min-w-0 flex-1'>
              <p className='text-[12px] font-medium text-[var(--muted)]'>
                {tLanguage('settingHint')}
              </p>
              <p lang={locale} className='mt-1 truncate text-[15px] font-medium tracking-tight text-[var(--foreground)]'>
                {LOCALE_NATIVE_NAMES[locale]}
              </p>
            </div>
            <span className='shrink-0 text-[12px] font-medium text-[var(--muted)]'>
              {savingLanguage ? t('profile.saving') : t('profile.edit')}
            </span>
            <ChevronIcon />
          </button>
        </div>
      </section>
    </>
  )
}

/** Nickname edit sheet. */
export function MyPageNicknameSheet({ page }: { page: MyPageState }) {
  const {
    t,
    editingNickname,
    setEditingNickname,
    nicknameDraft,
    setNicknameDraft,
    savingNickname,
    handleSaveNickname,
    nicknameDraftAvailability,
    isNicknameBlocked,
    nickname,
  } = page
  return (
    <>
      <BottomSheet
        open={editingNickname}
        onClose={() => {
          if (savingNickname) return
          setEditingNickname(false)
          setNicknameDraft(nickname ?? '')
        }}
        title={t('nicknameSheet.title')}
        maxHeightClassName='max-h-[min(50dvh,420px)]'
      >
        <div className='space-y-4 px-3 pb-2 pt-1'>
          <input
            type='text'
            value={nicknameDraft}
            maxLength={MAX_NICKNAME_LEN}
            onChange={(e) => setNicknameDraft(sanitizeNicknameInput(e.target.value))}
            placeholder={t('profile.nicknamePlaceholder')}
            inputMode='text'
            autoCapitalize='off'
            autoCorrect='off'
            spellCheck={false}
            className='h-11 w-full rounded-xl bg-[#f4f5f7] px-3.5 text-sm text-[var(--foreground)] outline-none ring-1 ring-transparent transition placeholder:text-[var(--muted)] focus:bg-white focus:ring-[var(--brand)]/30'
            autoFocus
          />
          <p className='text-[12px] leading-relaxed text-[var(--muted)]'>
            {t('nickname.ruleHint')}
          </p>
          <NicknameAvailabilityHint
            availability={nicknameDraftAvailability}
            className='-mt-2'
          />
          <div className='flex items-center justify-between gap-2'>
            <span className='text-[11px] tabular-nums text-[var(--muted)]'>
              {nicknameDraft.trim().length}/{MAX_NICKNAME_LEN}
              <span className='ml-1.5'>
                · {t('nicknameSheet.minLength', { min: MIN_NICKNAME_LEN })}
              </span>
            </span>
            <div className='flex gap-2'>
              <button
                type='button'
                onClick={() => {
                  setEditingNickname(false)
                  setNicknameDraft(nickname ?? '')
                }}
                disabled={savingNickname}
                className='h-9 rounded-full px-3.5 text-[13px] font-medium text-[var(--muted-foreground)] touch-manipulation'
              >
                {t('actions.cancel')}
              </button>
              <button
                type='button'
                onClick={() => void handleSaveNickname()}
                disabled={
                  savingNickname ||
                  !isValidNickname(nicknameDraft) ||
                  isNicknameBlocked(nicknameDraftAvailability.status)
                }
                className='h-9 rounded-full bg-[var(--foreground)] px-4 text-[13px] font-semibold text-white touch-manipulation disabled:opacity-40'
              >
                {savingNickname ? t('profile.saving') : t('actions.save')}
              </button>
            </div>
          </div>
        </div>
      </BottomSheet>
    </>
  )
}

/** Language picker sheet. */
export function MyPageLanguageSheet({ page }: { page: MyPageState }) {
  const {
    locale,
    tLanguage,
    languageOpen,
    setLanguageOpen,
    savingLanguage,
    handleSelectLanguage,
  } = page
  return (
    <>
      <BottomSheet
        open={languageOpen}
        onClose={() => {
          if (savingLanguage) return
          setLanguageOpen(false)
        }}
        title={tLanguage('sheetTitle')}
      >
        <div className='space-y-3 px-3 pb-3 pt-1'>
          <p className='text-[13px] leading-relaxed text-[var(--muted-foreground)]'>
            {tLanguage('settingHint')}
          </p>
          <LanguagePicker
            value={locale}
            onChange={(next) => void handleSelectLanguage(next)}
            disabled={savingLanguage}
          />
        </div>
      </BottomSheet>
    </>
  )
}

/** Complete-your-profile sheet. */
export function MyPageProfileSetupSheet({ page }: { page: MyPageState }) {
  const {
    t,
    genderOptions,
    occupationOptions,
    router,
    tLanguage,
    setupLocale,
    setSetupLocale,
    completeProfileOpen,
    setCompleteProfileOpen,
    savingProfileSetup,
    profileDraft,
    setProfileDraft,
    afterSetupHref,
    handleSaveProfileSetup,
    profileNicknameAvailability,
    canSaveProfileSetup,
  } = page
  return (
    <>
      <BottomSheet
        open={completeProfileOpen}
        onClose={() => {
          if (savingProfileSetup) return
          setCompleteProfileOpen(false)
        }}
        title={t('setupSheet.title')}
        maxHeightClassName='max-h-[min(88dvh,720px)]'
      >
        <div className='space-y-5 px-3 pb-2 pt-1'>
          <p className='text-[13px] leading-relaxed text-[var(--muted-foreground)]'>
            {t('setupSheet.description')}
          </p>

          <div className='space-y-2'>
            <span className='text-[12px] font-medium text-[var(--muted)]'>
              {tLanguage('setupLabel')}
            </span>
            <LanguagePicker value={setupLocale} onChange={setSetupLocale} />
            <p className='text-[11px] leading-relaxed text-[var(--muted)]'>{tLanguage('setupHint')}</p>
          </div>

          <div className='grid gap-3 sm:grid-cols-2'>
            <label className='block space-y-2'>
              <span className='text-[12px] font-medium text-[var(--muted)]'>
                {t('setupSheet.firstNameLabel')}
              </span>
              <input
                type='text'
                value={profileDraft.firstName}
                onChange={(e) =>
                  setProfileDraft((prev) => ({
                    ...prev,
                    firstName: e.target.value,
                  }))
                }
                placeholder='Simon'
                className='h-11 w-full rounded-xl bg-[#f4f5f7] px-3.5 text-sm text-[var(--foreground)] outline-none ring-1 ring-transparent transition placeholder:text-[var(--muted)] focus:bg-white focus:ring-[var(--brand)]/30'
              />
            </label>

            <label className='block space-y-2'>
              <span className='text-[12px] font-medium text-[var(--muted)]'>
                {t('setupSheet.lastNameLabel')}
              </span>
              <input
                type='text'
                value={profileDraft.lastName}
                onChange={(e) =>
                  setProfileDraft((prev) => ({
                    ...prev,
                    lastName: e.target.value,
                  }))
                }
                placeholder='Lee'
                className='h-11 w-full rounded-xl bg-[#f4f5f7] px-3.5 text-sm text-[var(--foreground)] outline-none ring-1 ring-transparent transition placeholder:text-[var(--muted)] focus:bg-white focus:ring-[var(--brand)]/30'
              />
            </label>
          </div>

          <label className='block space-y-2'>
            <div className='flex items-baseline justify-between gap-2'>
              <span className='text-[12px] font-medium text-[var(--muted)]'>
                {t('setupSheet.nicknameLabel')}
              </span>
              <span className='shrink-0 text-[11px] tabular-nums text-[var(--muted)]'>
                {profileDraft.nickname.trim().length}/{MAX_NICKNAME_LEN}
              </span>
            </div>
            <input
              type='text'
              value={profileDraft.nickname}
              maxLength={MAX_NICKNAME_LEN}
              onChange={(e) =>
                setProfileDraft((prev) => ({
                  ...prev,
                  nickname: sanitizeNicknameInput(e.target.value),
                }))
              }
              placeholder={t('profile.nicknamePlaceholder')}
              inputMode='text'
              autoCapitalize='off'
              autoCorrect='off'
              spellCheck={false}
              className='h-11 w-full rounded-xl bg-[#f4f5f7] px-3.5 text-sm text-[var(--foreground)] outline-none ring-1 ring-transparent transition placeholder:text-[var(--muted)] focus:bg-white focus:ring-[var(--brand)]/30'
            />
            <p className='text-[12px] leading-relaxed text-[var(--muted)]'>
              {t('nickname.ruleHint')}
            </p>
            <NicknameAvailabilityHint availability={profileNicknameAvailability} />
          </label>

          <div className='space-y-2'>
            <span className='text-[12px] font-medium text-[var(--muted)]'>
              {t('profile.genderLabel')}
            </span>
            <ProfileOptionChips
              options={genderOptions}
              value={profileDraft.gender}
              onChange={(next) =>
                setProfileDraft((prev) => ({ ...prev, gender: next }))
              }
            />
          </div>

          <div className='space-y-2'>
            <span className='text-[12px] font-medium text-[var(--muted)]'>
              {t('profile.occupationLabel')}
            </span>
            <ProfileOptionChips
              options={occupationOptions}
              value={profileDraft.occupationType}
              onChange={(next) =>
                setProfileDraft((prev) => ({ ...prev, occupationType: next }))
              }
            />
          </div>

          <div className='space-y-2'>
            <span className='text-[12px] font-medium text-[var(--muted)]'>
              MBTI
            </span>
            <MbtiPicker
              value={profileDraft.mbti}
              onChange={(next) =>
                setProfileDraft((prev) => ({ ...prev, mbti: next }))
              }
            />
          </div>

          <div className='flex items-center justify-end gap-2 pt-1'>
            <button
              type='button'
              onClick={() => {
                setCompleteProfileOpen(false)
                if (afterSetupHref) router.push(afterSetupHref)
              }}
              disabled={savingProfileSetup}
              className='h-9 rounded-full px-3.5 text-[13px] font-medium text-[var(--muted-foreground)] touch-manipulation'
            >
              {t('setupSheet.later')}
            </button>
            <button
              type='button'
              onClick={() => void handleSaveProfileSetup()}
              disabled={savingProfileSetup || !canSaveProfileSetup}
              className='h-9 rounded-full bg-[var(--foreground)] px-4 text-[13px] font-semibold text-white touch-manipulation disabled:opacity-40'
            >
              {savingProfileSetup ? t('profile.saving') : t('setupSheet.save')}
            </button>
          </div>
        </div>
      </BottomSheet>
    </>
  )
}
