import { normalizeMbti, type MbtiType } from '@lib/constants/mbti'
import { getSupabaseProfile, upsertSupabaseProfile } from '@lib/supabase/profile.server'

/*
 * 룸메이트 · 서블렛 글의 MBTI (owner 2026-12-23): the composer pre-fills the member's profile MBTI and lets them
 * confirm / change / clear it. The post keeps its own copy (`roommateMbti`, inside the post JSON — no DB column), and a
 * change made in the composer is written back to the profile MBTI (the same field sign-up and My › MBTI write).
 */

/** The post's MBTI from a request body: one of the 16 types, else null ("선택 안 함"). */
export function parseRoommateMbti(value: unknown): MbtiType | null {
  return typeof value === 'string' ? normalizeMbti(value) : null
}

/**
 * Writes the composer's MBTI to the member's profile when it differs (best effort: a failure never fails the post).
 * Same side effect as PATCH /api/agent-auth/profile: the first time the required profile fields are all filled,
 * the profile points bonus.
 */
export async function syncProfileMbtiFromRoommatePost(uid: string, mbti: MbtiType | null): Promise<void> {
  try {
    const before = await getSupabaseProfile(uid)
    const current = before?.mbti ? normalizeMbti(before.mbti) : null
    if (current === mbti) return
    const profile = await upsertSupabaseProfile(uid, { mbti })
    const points = await import('@lib/points/facade.server')
    if (await points.isPointsLedgerActive().catch(() => false)) {
      const { isProfileCompleteForPoints } = await import('@lib/points/account.server')
      if (!isProfileCompleteForPoints(before) && isProfileCompleteForPoints(profile)) {
        await points.onProfileCompleted(uid)
      }
    }
  } catch (error) {
    console.error('Roommate post → profile MBTI sync error:', error)
  }
}
