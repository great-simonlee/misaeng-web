import { EmailCodeError, issueEmailCode, verifyEmailCode } from '@lib/auth/emailCodes.server'
import { codeEmail, EmailSendError, isEmailConfigured, sendEmail } from '@lib/email/send.server'

import { normalizePreferredName } from './agentDisplayName'
import {
  activeLicense,
  AgentLicenseError,
  contactOf,
  editAgentLicense,
  isInHouseAgent,
  normalizeAgentEmail,
  normalizeAgentPhone,
} from './agentLicense.server'

/*
 * The agent edits the contact on their own profile (owner 2026-12-10): the phone at once, the email only after a
 * 6-digit code sent to the new address (lib/auth/emailCodes: 10 minutes, 5 tries, 60 s between codes, 6 an hour).
 * Same rules and audit log as the ERP's edit (editAgentLicense, editor = the member's uid). Listings read the license
 * row on every request, so the change shows on them at once.
 *
 * In-house agents can't change the email here: Misaeng's own (ERP) listings name their agent by this email, so a new
 * one would cut them off from those listings — the ERP changes it.
 */

const CODE_FOOTER = '인증번호는 10분 동안 쓸 수 있어요. 직접 요청하지 않았다면 이 메일은 무시해 주세요. — 미생 Misaeng'

async function ownLicense(uid: string) {
  const license = await activeLicense(uid)
  if (!license) throw new AgentLicenseError('인증된 라이센스 에이전트만 바꿀 수 있어요. / Only verified Licensed Agents can do this.', 'NOT_AGENT', 403)
  return license
}

/** New phone → the saved application (toMember). */
export async function updateAgentPhone(uid: string, phone: unknown) {
  const license = await ownLicense(uid)
  if (!normalizeAgentPhone(String(phone ?? ''))) {
    throw new AgentLicenseError('전화번호를 10자리 이상 입력해 주세요. / Enter a phone number with at least 10 digits.', 'CONTACT_PHONE_INVALID')
  }
  const { application } = await editAgentLicense({ id: license.id, contactPhone: String(phone), editor: uid })
  return { application }
}

/**
 * The name the agent goes by (owner 2026-12-15): "Simon" → listings show "Seunghoon (Simon) Lee"; empty clears it.
 * Saved at once → the saved application (toMember). 503 SETUP_REQUIRED before supabase/agent_preferred_name.sql.
 */
export async function updateAgentPreferredName(uid: string, name: unknown) {
  const license = await ownLicense(uid)
  const preferred = normalizePreferredName(name)
  if (!preferred.ok) {
    throw new AgentLicenseError(
      "영어 이름은 30자 이내 영문으로 입력해 주세요 (공백 . - ' 가능). / Preferred name: up to 30 English letters (spaces . - ' allowed).",
      preferred.code,
    )
  }
  const { application } = await editAgentLicense({ id: license.id, preferredName: preferred.value ?? '', editor: uid })
  return { application }
}

async function checkNewEmail(uid: string, email: unknown) {
  const license = await ownLicense(uid)
  if (await isInHouseAgent(uid)) {
    throw new AgentLicenseError(
      '사내 에이전트 이메일은 회사 매물과 연결돼 있어 미생 팀이 바꿔요. / In-house agents: Misaeng staff change this email (it links your company listings).',
      'EMAIL_LOCKED',
      403,
    )
  }
  const next = normalizeAgentEmail(String(email ?? ''))
  if (!next) throw new AgentLicenseError('올바른 이메일을 입력해 주세요. / Enter a valid email (name@company.com).', 'CONTACT_EMAIL_INVALID')
  if (next === normalizeAgentEmail(contactOf(license).email)) {
    throw new AgentLicenseError('지금 쓰는 이메일과 같아요. / That is already your email.', 'SAME_EMAIL')
  }
  return { license, email: next }
}

function codeError(error: unknown): never {
  if (error instanceof EmailCodeError) {
    const map = {
      cooldown: ['잠시 후 다시 보내 주세요. / Wait a minute before sending another code.', 429],
      rate_limited: ['요청이 너무 많아요. 나중에 다시 해 주세요. / Too many codes. Try again later.', 429],
      invalid: ['인증번호가 맞지 않아요. / That code is not right.', 400],
      expired: ['인증번호가 만료됐어요. 다시 받아 주세요. / The code expired. Send a new one.', 400],
      too_many_attempts: ['시도가 너무 많아요. 새 인증번호를 받아 주세요. / Too many tries. Send a new code.', 429],
    } as const
    const [message, status] = map[error.reason]
    throw new AgentLicenseError(message, `CODE_${error.reason.toUpperCase()}`, status)
  }
  throw error
}

/** Sends a code to the new email → { sent: true }. */
export async function sendAgentEmailCode(uid: string, email: unknown) {
  const { email: next } = await checkNewEmail(uid, email)
  if (!isEmailConfigured()) throw new AgentLicenseError('지금은 메일을 보낼 수 없어요. / Email is not available right now.', 'EMAIL_UNAVAILABLE', 503)
  try {
    const code = await issueEmailCode('agent_email', uid, next)
    const { html, text } = codeEmail({
      title: '에이전트 이메일 변경 인증번호',
      lines: ['미생 에이전트 프로필의 이메일을 이 주소로 바꾸려고 해요. 아래 인증번호를 앱에 입력해 주세요.'],
      code,
      footer: CODE_FOOTER,
    })
    await sendEmail({ to: next, subject: '[미생] 에이전트 이메일 변경 인증번호', html, text })
  } catch (error) {
    if (error instanceof EmailSendError) {
      console.error('Agent email code:', error)
      throw new AgentLicenseError('메일을 보내지 못했어요. 다시 해 주세요. / Could not send the email. Try again.', 'EMAIL_UNAVAILABLE', 502)
    }
    codeError(error)
  }
  return { sent: true }
}

/** Checks the code, then saves the new email → the saved application (toMember). */
export async function confirmAgentEmail(uid: string, email: unknown, code: unknown) {
  const { license, email: next } = await checkNewEmail(uid, email)
  const digits = String(code ?? '').replace(/\D/g, '')
  if (digits.length !== 6) throw new AgentLicenseError('6자리 인증번호를 입력해 주세요. / Enter the 6-digit code.', 'CODE_INVALID')
  try {
    await verifyEmailCode('agent_email', uid, next, digits)
  } catch (error) {
    codeError(error)
  }
  const { application } = await editAgentLicense({ id: license.id, contactEmail: next, editor: uid })
  return { application }
}
