import { NextResponse } from 'next/server'

import { getRequestT } from '@lib/i18n/server'
import { parseAppLocale } from '@lib/i18n/locales'
import { deletePushDevice, PushStoreError, savePushDevice } from '@lib/push/store.server'
import { resolveAuthenticatedUser } from '../../../agent-auth/lib/authHelpers'
import { recordAccountDevice } from '@lib/community/reviewSpaceLock.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const TOKEN_PATTERN = /^[0-9a-f]{64,200}$/i
/** FCM registration tokens: base64url-ish with ':' (about 150–200 chars). */
const FCM_TOKEN_PATTERN = /^[A-Za-z0-9_:\-]{100,400}$/

function storeError(error: unknown) {
  const setup = error instanceof PushStoreError && error.setupRequired
  return NextResponse.json({ error: setup ? error.message : 'Push registration failed.' }, { status: setup ? 503 : 500 })
}

/**
 * POST { token, environment: 'sandbox' | 'production', locale, platform?: 'ios' | 'android', notificationsEnabled?,
 * permissionStatus? } — the signed-in user's device token: an APNs token (iOS, default) or an FCM registration token
 * (Android). Since 2026-12-10 the apps also send the OS notification permission (at launch / foreground, at most every
 * 12 h unless it changed): permissionStatus 'authorized' | 'denied' | 'provisional' | 'not_determined' and
 * notificationsEnabled (authorized / provisional). Stored as push_devices.notifications_enabled + permission_checked_at
 * (supabase/push_permission.sql; ignored until it runs).
 */
export async function POST(request: Request) {
  const t = await getRequestT(request, 'api')
  const user = await resolveAuthenticatedUser()
  if (!user?.uid) return NextResponse.json({ error: t('common.loginRequired') }, { status: 401 })

  const body = ((await request.json().catch(() => null)) || {}) as Record<string, unknown>
  const token = String(body.token || '').trim()
  const platform = body.platform === 'android' ? 'android' : 'ios'
  const valid = platform === 'android' ? FCM_TOKEN_PATTERN.test(token) : TOKEN_PATTERN.test(token)
  if (!valid) return NextResponse.json({ error: 'Invalid device token.' }, { status: 400 })
  try {
    await savePushDevice({
      token,
      userId: user.uid,
      platform,
      environment: body.environment === 'sandbox' ? 'sandbox' : 'production',
      // The app language as sent (zh-Hans / zh-Hant / ja too); notify.server.ts writes those in English
      locale: parseAppLocale(String(body.locale || '')) ?? 'ko',
      notificationsEnabled: notificationsEnabledFrom(body),
    })
    // Same phone, several accounts (owner 12-15, supabase/account_devices.sql): the push token marks this install
    recordAccountDevice(user.uid, `p:${token}`, platform)
    return NextResponse.json({ ok: true })
  } catch (error) {
    return storeError(error)
  }
}

const ENABLED_STATUSES = new Set(['authorized', 'provisional', 'ephemeral'])
const KNOWN_STATUSES = new Set([...ENABLED_STATUSES, 'denied', 'not_determined'])

/** The reported permission as a boolean; undefined when the app sent nothing (older versions keep the stored value). */
function notificationsEnabledFrom(body: Record<string, unknown>): boolean | undefined {
  if (typeof body.notificationsEnabled === 'boolean') return body.notificationsEnabled
  const status = typeof body.permissionStatus === 'string' ? body.permissionStatus.trim().toLowerCase() : ''
  return KNOWN_STATUSES.has(status) ? ENABLED_STATUSES.has(status) : undefined
}

/** DELETE { token } — on logout, so the next person on this phone does not get these notifications. */
export async function DELETE(request: Request) {
  const body = ((await request.json().catch(() => null)) || {}) as Record<string, unknown>
  const token = String(body.token || '').trim()
  if (!TOKEN_PATTERN.test(token) && !FCM_TOKEN_PATTERN.test(token)) return NextResponse.json({ ok: true })
  const user = await resolveAuthenticatedUser()
  try {
    // Signed out already (token expired): the device token alone is enough to remove it.
    await deletePushDevice(token, user?.uid)
    return NextResponse.json({ ok: true })
  } catch (error) {
    return storeError(error)
  }
}
