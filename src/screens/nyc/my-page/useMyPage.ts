import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { useAuth } from '@hooks/useAuth'
import { useCity, useCityPath } from '@hooks/useCity'
import { useNicknameAvailability } from '@hooks/useNicknameAvailability'
import { cityLoginPath } from '@lib/constants/cities'
import { PROFILE_GENDER_VALUES, PROFILE_OCCUPATION_VALUES, isValidNickname } from '@lib/constants/profile'
import { useLocale, useSwitchLocale, useT } from '@lib/i18n/client'
import { type Locale } from '@lib/i18n/locales'
import { savePreferredLocale } from '@lib/i18n/preference.client'
import { getErrorMessage, useToast } from '@hooks/useToast'
import {
  type ProfileSetupDraft,
  getVerifiedAffiliationLabel,
  splitDisplayName,
  isProfileSetupComplete,
} from './profileSetup'

/** State, effects and handlers of the My page (moved out of MyPageScreen). */
export function useMyPage() {
  const {
    user,
    loading,
    sessionLoading,
    logout,
    isMisaengUser,
    avatarURL,
    displayName,
    avatarName,
    nickname,
    profile,
    uploadAvatar,
    saveNickname,
    saveMbti,
    saveProfileSetup,
    saveGender,
    saveOccupationType,
  } = useAuth()
  const t = useT('me')
  const { success, error: toastError } = useToast()
  const city = useCity()
  const genderOptions = PROFILE_GENDER_VALUES.map((value) => ({
    value,
    label: t(`profile.gender.${value}`),
  }))
  const occupationOptions = PROFILE_OCCUPATION_VALUES.map((value) => ({
    value,
    label: t(`profile.occupation.${value}`),
  }))
  const href = useCityPath()
  const router = useRouter()
  const pathname = usePathname()
  const locale = useLocale()
  const switchLocale = useSwitchLocale()
  const tLanguage = useT('common.language')
  const [languageOpen, setLanguageOpen] = useState(false)
  const [savingLanguage, setSavingLanguage] = useState(false)
  const [setupLocale, setSetupLocale] = useState<Locale>(locale)
  const searchParams = useSearchParams()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [editingNickname, setEditingNickname] = useState(false)
  const [nicknameDraft, setNicknameDraft] = useState('')
  const [savingNickname, setSavingNickname] = useState(false)
  const [savingMbti, setSavingMbti] = useState(false)
  const [savingGender, setSavingGender] = useState(false)
  const [savingOccupation, setSavingOccupation] = useState(false)
  const [completeProfileOpen, setCompleteProfileOpen] = useState(false)
  const [schoolVerifyOpen, setSchoolVerifyOpen] = useState(false)
  const [workplaceVerifyOpen, setWorkplaceVerifyOpen] = useState(false)
  const [identityVerifyOpen, setIdentityVerifyOpen] = useState(false)
  const [workplaceDocsVerifyOpen, setWorkplaceDocsVerifyOpen] = useState(false)
  // 학교 인증 직후 한 줄 (부모님 초대 30P · 퀴즈 10P)
  const [justVerified, setJustVerified] = useState(false)
  const [savingProfileSetup, setSavingProfileSetup] = useState(false)
  const [profileDraft, setProfileDraft] = useState<ProfileSetupDraft>({
    nickname: '',
    firstName: '',
    lastName: '',
    mbti: '',
    gender: '',
    occupationType: '',
  })

  const profileComplete = isProfileSetupComplete(profile)
  const workplaceStatus = profile?.workplaceStatus ?? 'none'
  const identityVerified =
    Boolean(profile?.schoolEmailVerified) || workplaceStatus === 'approved'
  const showWorkplacePendingCta =
    profileComplete && workplaceStatus === 'pending'
  const showIdentityVerifyCta =
    profileComplete && !identityVerified && !showWorkplacePendingCta && profile?.accountType !== 'parent'
  const affiliationLabel = getVerifiedAffiliationLabel(profile)
  const isParent = profile?.accountType === 'parent'
  // 학교 인증 직후, 또는 직장 승인 3일 안: 부모님 초대·퀴즈 한 줄
  const recentlyApproved =
    workplaceStatus === 'approved' &&
    typeof profile?.workplaceReviewedAt === 'number' &&
    profile.workplaceReviewedAt > Date.now() - 3 * 24 * 60 * 60 * 1000
  const showAfterVerifyLine = !isParent && (justVerified || recentlyApproved)
  // 프로필 카드: 실제로 끝낸 인증만 칩으로 (미생만)
  const instagramPending =
    profile?.instagram?.status === 'pending' && !profile.instagram.expired
  const verifiedChips = [
    profile?.schoolEmailVerified ? ('school' as const) : null,
    workplaceStatus === 'approved' ? ('workplace' as const) : null,
    profile?.instagramVerified && !instagramPending ? ('instagram' as const) : null,
  ].filter((chip) => chip !== null)

  useEffect(() => {
    if (loading || sessionLoading) return
    if (!user) {
      router.replace(cityLoginPath(city, href('/me')))
    }
  }, [user, loading, sessionLoading, router, city, href])

  useEffect(() => {
    const verify = searchParams.get('verify')
    // 학부모 계정은 학교·직장 인증을 하지 않는다
    if (profile?.accountType === 'parent') return
    if (verify === 'workplaceDocs') {
      if (profile?.workplaceStatus === 'approved') return
      setWorkplaceDocsVerifyOpen(true)
      return
    }
    if (verify === 'workplace') {
      if (profile?.workplaceStatus === 'approved') return
      setWorkplaceVerifyOpen(true)
      return
    }
    if (verify === 'school') {
      if (profile?.schoolEmailVerified) return
      setSchoolVerifyOpen(true)
      return
    }
    if (verify !== 'identity') return
    if (
      profile?.schoolEmailVerified ||
      profile?.workplaceStatus === 'approved'
    ) {
      return
    }
    setIdentityVerifyOpen(true)
  }, [
    searchParams,
    profile?.schoolEmailVerified,
    profile?.workplaceStatus,
    profile?.accountType,
  ])

  // 가입 직후 (?setup=1): 프로필이 비어 있으면 설정 시트를 한 번 연다
  const setupPrompted = useRef(false)
  const afterSetupHref = searchParams.get('setup') === '1' ? searchParams.get('next') : null
  useEffect(() => {
    if (setupPrompted.current || searchParams.get('setup') !== '1' || !profile) return
    setupPrompted.current = true
    if (!isProfileSetupComplete(profile)) openCompleteProfile()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 가입 직후 한 번만
  }, [searchParams, profile])

  useEffect(() => {
    if (!editingNickname) {
      setNicknameDraft(nickname ?? '')
    }
  }, [nickname, editingNickname])

  async function handleLogout() {
    await logout()
    success(t('toasts.loggedOut'))
    router.push(href())
  }

  /** 회원 탈퇴 (DELETE /api/app/me — 웹은 쿠키 세션). 글은 "탈퇴한 회원"으로 남고 룸메이트 글·인증 파일은 지워진다 */
  async function handleDeleteAccount() {
    if (!window.confirm(t('deleteAccount.confirm'))) return
    try {
      const res = await fetch('/api/app/me', {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      })
      const data = (await res.json().catch(() => null)) as { error?: string } | null
      if (!res.ok) throw new Error(data?.error || t('deleteAccount.failed'))
      await logout()
      success(t('deleteAccount.done'))
      router.push(href())
    } catch (err) {
      toastError(getErrorMessage(err, t('deleteAccount.failed')))
    }
  }

  async function handlePhotoChange(file: File | undefined) {
    if (!file) return
    setUploading(true)
    try {
      await uploadAvatar(file)
      success(t('toasts.photoSaved'))
    } catch (err) {
      toastError(getErrorMessage(err, t('toasts.photoFailed')))
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  async function handleSaveNickname() {
    setSavingNickname(true)
    try {
      await saveNickname(nicknameDraft)
      setEditingNickname(false)
      success(t('toasts.nicknameSaved'))
    } catch (err) {
      toastError(getErrorMessage(err, t('toasts.nicknameFailed')))
    } finally {
      setSavingNickname(false)
    }
  }

  async function handleSelectMbti(next: string) {
    if ((profile?.mbti ?? '') === next) return
    setSavingMbti(true)
    try {
      await saveMbti(next || null)
      success(next ? t('toasts.mbtiSaved') : t('toasts.mbtiCleared'))
    } catch (err) {
      toastError(getErrorMessage(err, t('toasts.mbtiFailed')))
    } finally {
      setSavingMbti(false)
    }
  }

  async function handleSelectGender(next: string) {
    if ((profile?.gender ?? '') === next) return
    setSavingGender(true)
    try {
      await saveGender(next)
      success(t('toasts.genderSaved'))
    } catch (err) {
      toastError(getErrorMessage(err, t('toasts.genderFailed')))
    } finally {
      setSavingGender(false)
    }
  }

  async function handleSelectOccupation(next: string) {
    if ((profile?.occupationType ?? '') === next) return
    setSavingOccupation(true)
    try {
      await saveOccupationType(next)
      success(t('toasts.occupationSaved'))
    } catch (err) {
      toastError(getErrorMessage(err, t('toasts.occupationFailed')))
    } finally {
      setSavingOccupation(false)
    }
  }

  function openCompleteProfile() {
    const fromDisplay = splitDisplayName(
      profile?.displayName ?? user?.displayName ?? displayName,
    )

    setProfileDraft({
      nickname: nickname ?? '',
      firstName: profile?.firstName?.trim() || fromDisplay.firstName,
      lastName: profile?.lastName?.trim() || fromDisplay.lastName,
      mbti: profile?.mbti ?? '',
      gender: profile?.gender ?? '',
      occupationType: profile?.occupationType ?? '',
    })
    setSetupLocale(profile?.preferredLocale ?? locale)
    setCompleteProfileOpen(true)
  }

  /** 마이페이지 언어 설정: 프로필에 저장하고 같은 페이지를 그 언어로 연다 */
  async function handleSelectLanguage(next: Locale) {
    setSavingLanguage(true)
    try {
      if (!(await savePreferredLocale(next))) throw new Error(tLanguage('saveFailed'))
      setLanguageOpen(false)
      const target = switchLocale(next, pathname)
      if (target) router.push(target)
    } catch (err) {
      toastError(getErrorMessage(err, tLanguage('saveFailed')))
    } finally {
      setSavingLanguage(false)
    }
  }

  async function handleSaveProfileSetup() {
    setSavingProfileSetup(true)
    try {
      await saveProfileSetup({
        nickname: profileDraft.nickname.trim(),
        firstName: profileDraft.firstName.trim(),
        lastName: profileDraft.lastName.trim(),
        mbti: profileDraft.mbti.trim().toUpperCase() || null,
        gender: profileDraft.gender,
        occupationType: profileDraft.occupationType,
        preferredLocale: setupLocale,
      })
      setCompleteProfileOpen(false)
      success(t('toasts.profileSaved'))
      // 가입 직후면 원래 가려던 페이지로, 아니면 이 페이지를 고른 언어로 연다
      const target = switchLocale(setupLocale, afterSetupHref || pathname)
      if (target) router.push(target)
      else if (afterSetupHref) router.push(afterSetupHref)
    } catch (err) {
      toastError(getErrorMessage(err, t('toasts.profileFailed')))
    } finally {
      setSavingProfileSetup(false)
    }
  }

  const nicknameDraftAvailability = useNicknameAvailability(nicknameDraft, {
    currentNickname: nickname,
    enabled: editingNickname && isValidNickname(nicknameDraft),
  })
  const profileNicknameAvailability = useNicknameAvailability(
    profileDraft.nickname,
    {
      currentNickname: nickname,
      enabled: completeProfileOpen && isValidNickname(profileDraft.nickname),
    },
  )
  const isNicknameBlocked = (status: string) =>
    status === 'checking' || status === 'taken'

  const canSaveProfileSetup =
    isValidNickname(profileDraft.nickname) &&
    !isNicknameBlocked(profileNicknameAvailability.status) &&
    profileDraft.firstName.trim().length >= 1 &&
    Boolean(profileDraft.gender) &&
    Boolean(profileDraft.occupationType) &&
    Boolean(profileDraft.mbti.trim())

  return {
    t,
    success,
    toastError,
    city,
    genderOptions,
    occupationOptions,
    href,
    router,
    pathname,
    locale,
    switchLocale,
    tLanguage,
    languageOpen,
    setLanguageOpen,
    savingLanguage,
    setSavingLanguage,
    setupLocale,
    setSetupLocale,
    searchParams,
    fileInputRef,
    uploading,
    setUploading,
    editingNickname,
    setEditingNickname,
    nicknameDraft,
    setNicknameDraft,
    savingNickname,
    setSavingNickname,
    savingMbti,
    setSavingMbti,
    savingGender,
    setSavingGender,
    savingOccupation,
    setSavingOccupation,
    completeProfileOpen,
    setCompleteProfileOpen,
    schoolVerifyOpen,
    setSchoolVerifyOpen,
    workplaceVerifyOpen,
    setWorkplaceVerifyOpen,
    identityVerifyOpen,
    setIdentityVerifyOpen,
    workplaceDocsVerifyOpen,
    setWorkplaceDocsVerifyOpen,
    justVerified,
    setJustVerified,
    savingProfileSetup,
    setSavingProfileSetup,
    profileDraft,
    setProfileDraft,
    profileComplete,
    workplaceStatus,
    identityVerified,
    showWorkplacePendingCta,
    showIdentityVerifyCta,
    affiliationLabel,
    isParent,
    recentlyApproved,
    showAfterVerifyLine,
    instagramPending,
    verifiedChips,
    setupPrompted,
    afterSetupHref,
    handleLogout,
    handleDeleteAccount,
    handlePhotoChange,
    handleSaveNickname,
    handleSelectMbti,
    handleSelectGender,
    handleSelectOccupation,
    openCompleteProfile,
    handleSelectLanguage,
    handleSaveProfileSetup,
    nicknameDraftAvailability,
    profileNicknameAvailability,
    isNicknameBlocked,
    canSaveProfileSetup,
    user,
    loading,
    sessionLoading,
    logout,
    isMisaengUser,
    avatarURL,
    displayName,
    avatarName,
    nickname,
    profile,
    uploadAvatar,
    saveNickname,
    saveMbti,
    saveProfileSetup,
    saveGender,
    saveOccupationType,
  }
}

export type MyPageState = ReturnType<typeof useMyPage>
