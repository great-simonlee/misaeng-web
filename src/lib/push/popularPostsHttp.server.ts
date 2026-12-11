import { NextResponse } from 'next/server'

import { isInternalAuthorized, UNAUTHORIZED_INTERNAL } from '@lib/points/http.server'
import { SUPER_ADMIN_EMAIL } from '@lib/support/staffPush.server'
import { PopularPushError } from './popularPosts.server'

/**
 * /api/internal/feed-picks/* (ERP → Feed picks): server-to-server `x-internal-secret` like the other internal routes,
 * plus the ERP admin's email in `x-admin-email`. Sending is Super Admin only.
 */
export function feedPicksAuth(request: Request, { superAdmin = false } = {}): { email: string } | NextResponse {
  if (!isInternalAuthorized(request)) return UNAUTHORIZED_INTERNAL()
  const email = request.headers.get('x-admin-email')?.trim().toLowerCase() || ''
  if (superAdmin && email !== SUPER_ADMIN_EMAIL) {
    return NextResponse.json({ error: 'Only the Super Admin can send popular-post pushes.', code: 'FORBIDDEN' }, { status: 403 })
  }
  return { email }
}

export function feedPicksError(error: unknown) {
  if (error instanceof PopularPushError) {
    return NextResponse.json({ error: error.message, ...(error.code ? { code: error.code } : {}) }, { status: error.status })
  }
  console.error('Feed picks error:', error)
  return NextResponse.json({ error: (error as Error)?.message || 'Feed picks request failed.' }, { status: 500 })
}
