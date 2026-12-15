import { NextResponse } from 'next/server'

import { confirmAgentEmail, sendAgentEmailCode, updateAgentPhone, updateAgentPreferredName } from '@lib/agents/agentContact.server'

import { errorResponse, jsonBody, loginRequired, notMisaeng, signedInUid } from '@lib/agents/http.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * The approved agent edits the contact on their profile (owner 2026-12-10).
 *   { action: 'phone', phone }              → saved at once → { application }
 *   { action: 'sendEmailCode', email }      → 6-digit code to the new email → { sent: true }
 *   { action: 'confirmEmail', email, code } → code checked, email saved → { application }
 *   { action: 'preferredName', name }       → the name the agent goes by ("" clears it), saved at once → { application }
 *                                             (listings show "Seunghoon (Simon) Lee"; owner 2026-12-15)
 * 403 NOT_AGENT unless approved and unexpired; 403 EMAIL_LOCKED for in-house agents (the ERP changes it);
 * 400 CONTACT_PHONE_INVALID / CONTACT_EMAIL_INVALID / SAME_EMAIL / CODE_INVALID / CODE_EXPIRED; 429 CODE_COOLDOWN /
 * CODE_RATE_LIMITED / CODE_TOO_MANY_ATTEMPTS; 400 PREFERRED_NAME_INVALID; 503 SETUP_REQUIRED (preferred name SQL not run). Messages are "한국어 / English".
 */
export async function POST(request: Request) {
  const blocked = notMisaeng()
  if (blocked) return blocked
  try {
    const uid = await signedInUid()
    if (!uid) return loginRequired()
    const body = await jsonBody(request)
    switch (body.action) {
      case 'phone':
        return NextResponse.json(await updateAgentPhone(uid, body.phone))
      case 'sendEmailCode':
        return NextResponse.json(await sendAgentEmailCode(uid, body.email))
      case 'confirmEmail':
        return NextResponse.json(await confirmAgentEmail(uid, body.email, body.code))
      case 'preferredName':
        return NextResponse.json(await updateAgentPreferredName(uid, body.name))
      default:
        return NextResponse.json({ error: 'Unknown action.', code: 'INVALID' }, { status: 400 })
    }
  } catch (error) {
    return errorResponse(error, 'agent contact')
  }
}
