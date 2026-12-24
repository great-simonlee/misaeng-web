import { canActAsMember, isParentAccount } from '@lib/community/schoolGate'
import { accountSuspendedResponse, getSupabaseProfile } from '@lib/supabase/profile.server'
import { parseHousingProfile, supportErrorResponse, supportJson, toUserConversation } from '@lib/support/http.server'
import { staffCardsFor } from '@lib/support/staffCard.server'
import {
  listUserConversations,
  saveHousingProfile,
  startHousingConversation,
  startInquiry,
} from '@lib/support/service.server'

import { resolveAuthenticatedUser } from '../../agent-auth/lib/authHelpers'
import { isVerificationGateOn, requireVerifiedMember } from '@lib/verification/memberGate.server'
import { getRequestT } from '@lib/i18n/server'
import { webChatRefusal } from '@lib/auth/appOnly.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** GET ?kind=housing|inquiry → { items } (inquiry = 문의 + 건의). */
export async function GET(request: Request) {
  const t = await getRequestT(request, 'api')
  try {
    const user = await resolveAuthenticatedUser()
    if (!user?.uid) return supportJson({ error: t('common.loginRequired') }, 401)
    const kind = new URL(request.url).searchParams.get('kind')
    const kinds = kind === 'housing' ? (['housing'] as const) : kind === 'inquiry' ? (['question', 'suggestion'] as const) : (['housing', 'question', 'suggestion'] as const)
    const rows = await listUserConversations(user.uid, [...kinds])
    const cards = await staffCardsFor(rows)
    return supportJson({ items: rows.map((row) => toUserConversation(row, cards)) })
  } catch (error) {
    return supportErrorResponse(t, error)
  }
}

type StartBody = {
  kind?: string
  listingId?: string | null
  message?: string
  title?: string
  profile?: unknown
  /** housing: "일주일 동안 묻지 않기" */
  skipConfirm?: boolean
  city?: string | null
  /** housing: 전문가 상담 (Housing tab, owner 12-14) — no listing, only a few basics (move-in, budget, room), details optional */
  consult?: boolean
  /** housing: "이 룸메이트와 함께 살고 싶어요" (owner 2026-12-23) — the waiting roommate's opaque id from the listing */
  roommateId?: string | null
}

/**
 * POST { kind: 'housing', listingId, message, profile, skipConfirm?, roommateId? } → 201 { conversation } (200 when an open chat about
 * the same listing continued) · POST { kind: 'housing', consult: true, message, profile } → 201 (전문가 상담 from the
 * Housing tab: no listing, partial profile allowed, the saved profile is left alone; staff push says "Expert consult") · POST { kind: 'question' | 'suggestion', title, message } → 201 { conversation }.
 * Housing needs school or work email verification (spec §3.2); 문의/건의 only needs a login.
 * Misaeng housing chat is app only (owner 12-14): a web cookie session gets 403 APP_ONLY. 문의/건의 stay on the web.
 */
/** Opaque waiting-roommate id (ERP hash): short, letters / digits / `_` / `-` only; anything else is ignored. */
function parseRoommateRef(value: unknown): string | null {
  const raw = typeof value === 'string' ? value.trim() : ''
  return /^[A-Za-z0-9_-]{1,80}$/.test(raw) ? raw : null
}

export async function POST(request: Request) {
  const t = await getRequestT(request, 'api')
  try {
    const user = await resolveAuthenticatedUser()
    if (!user?.uid) return supportJson({ error: t('common.loginRequired') }, 401)
    const suspended = await accountSuspendedResponse(user.uid, t)
    if (suspended) return suspended
    const body = ((await request.json().catch(() => null)) ?? {}) as StartBody
    const email = user.email && !user.email.endsWith('@ellieo.user') ? user.email : null
    const startUser = { uid: user.uid, email, displayName: user.displayName }

    if (body.kind === 'housing') {
      // 하우징 채팅은 앱에서만 (owner 12-14): 웹 쿠키 세션은 403 APP_ONLY
      const webOnly = await webChatRefusal(t)
      if (webOnly) return webOnly
      const profileRecord = await getSupabaseProfile(user.uid)
      // 인증 게이트 (owner 12-11): on → the one verified-member rule (parent with a child link, licensed agent count)
      const gate = await requireVerifiedMember(user, t, { profile: profileRecord })
      if (gate) return gate
      // Parents (학부모 accounts) may ask about housing for their child without school/workplace verification;
      // 직장인 accounts without workplace verification too (owner 12-24, canActAsMember)
      if (
        !(await isVerificationGateOn()) &&
        !canActAsMember(profileRecord ?? undefined) &&
        !isParentAccount(profileRecord ?? undefined)
      ) {
        return supportJson({ error: t('support.verifyRequired'), code: 'VERIFICATION_REQUIRED' }, 403)
      }
      // 전문가 상담 (owner 12-14): no listing; the short form's basics are optional
      const consult = body.consult === true
      const profile = parseHousingProfile(body.profile, { required: !consult })
      if (!profile) {
        if (process.env.NODE_ENV === 'development') console.warn('[support] invalid housing profile', JSON.stringify(body.profile))
        return supportJson({ error: t('support.profileInvalid'), code: 'PROFILE_INVALID' }, 400)
      }
      const listingId = consult ? null : typeof body.listingId === 'string' && body.listingId.trim() ? body.listingId.trim().slice(0, 200) : null
      const result = await startHousingConversation({
        user: { ...startUser, email: email ?? profile.email ?? null },
        listingId,
        message: String(body.message ?? ''),
        profile,
        city: body.city,
        consult,
        roommateId: consult ? null : parseRoommateRef(body.roommateId),
      })
      // A consult's partial basics never overwrite the full app housing profile
      if (!consult) await saveHousingProfile(user.uid, profile, body.skipConfirm ? 7 : 0)
      return supportJson(
        { conversation: toUserConversation(result.conversation, await staffCardsFor([result.conversation])) },
        result.created ? 201 : 200,
      )
    }

    if (body.kind === 'question' || body.kind === 'suggestion') {
      const conversation = await startInquiry({
        user: startUser,
        kind: body.kind,
        title: String(body.title ?? ''),
        message: String(body.message ?? ''),
      })
      return supportJson({ conversation: toUserConversation(conversation, await staffCardsFor([conversation])) }, 201)
    }
    return supportJson({ error: t('common.badRequest') }, 400)
  } catch (error) {
    return supportErrorResponse(t, error)
  }
}
