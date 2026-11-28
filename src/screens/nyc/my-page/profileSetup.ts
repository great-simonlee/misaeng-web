import { getVerifiedSchool, resolveSchoolFromEmail } from '@lib/constants/schools'
import type { NycUserProfile } from '@/types/nyc'

export type ProfileSetupDraft = {
  nickname: string
  firstName: string
  lastName: string
  mbti: string
  gender: string
  occupationType: string
}

export function getVerifiedAffiliationLabel(profile: NycUserProfile | null) {
  const company = profile?.workplaceCompanyName?.trim()
  if (profile?.workplaceStatus === 'approved' && company) return company

  if (!profile?.schoolEmailVerified) return null

  const storedName = profile.verifiedSchoolName?.trim()
  if (storedName) return storedName

  const school = getVerifiedSchool(profile.verifiedSchoolId)
  if (school) return school.fullName

  if (profile.schoolEmail) {
    return resolveSchoolFromEmail(profile.schoolEmail)?.fullName ?? null
  }

  return null
}

export function splitDisplayName(name: string | null | undefined) {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  return {
    firstName: parts[0] ?? '',
    lastName: parts.slice(1).join(' '),
  }
}

export function isProfileSetupComplete(profile: {
  nickname: string | null
  firstName: string | null
  mbti: string | null
  gender: string | null
  occupationType: string | null
} | null) {
  if (!profile) return false
  return Boolean(
    profile.nickname?.trim() &&
      profile.firstName?.trim() &&
      profile.mbti?.trim() &&
      profile.gender?.trim() &&
      profile.occupationType?.trim(),
  )
}
