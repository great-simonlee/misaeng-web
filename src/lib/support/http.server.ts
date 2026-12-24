import { NextResponse } from 'next/server'

import type { Translate } from '@lib/i18n/translate'

import { SupportStoreError } from './rest.server'
import type { StaffCard } from './routing'
import { SupportError } from './service.server'
import {
  APPROVAL_OPTIONS,
  BUDGET_OPTIONS,
  INCOME_OPTIONS,
  ROOM_KIND_OPTIONS,
  ROOM_OPTIONS,
  type ConversationRow,
  type HousingProfile,
  type MessageRow,
} from './types'

export const PRIVATE_HEADERS = {
  'Cache-Control': 'private, no-store, max-age=0, must-revalidate',
  'X-Content-Type-Options': 'nosniff',
} as const

export const supportJson = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: PRIVATE_HEADERS })

/** `t` = api namespace translator. */
export function supportErrorResponse(t: Translate, error: unknown) {
  if (error instanceof SupportError) return supportJson({ error: t(error.key), code: error.code }, error.status)
  if (error instanceof SupportStoreError && error.setupRequired) {
    return supportJson({ error: t('support.notConfigured'), code: 'SUPPORT_NOT_CONFIGURED' }, 503)
  }
  console.error('Support API error:', error)
  return supportJson({ error: t('support.failed'), code: 'SUPPORT_ERROR' }, 500)
}

/**
 * What a user sees of a conversation (no staff emails). `staffCards` (staffCardsFor) adds `staff`: the current
 * assignee's name, title, photo and supervising licensed agent (owner 2026-12-17); null without an assignee.
 */
export function toUserConversation(row: ConversationRow, staffCards?: Map<string, StaffCard>) {
  const assignee = String(row.assignee_email || '').trim().toLowerCase()
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    title: row.title,
    listingId: row.listing_id,
    listing: row.listing_snapshot,
    /** The user's own first-inquiry details (shown in the app's listing info sheet). */
    housing: row.housing_snapshot,
    lastMessageAt: row.last_message_at,
    lastMessagePreview: row.last_message_preview,
    lastSender: row.last_sender,
    unread: row.user_unread,
    staffLastReadAt: row.staff_last_read_at,
    createdAt: row.created_at,
    closedAt: row.closed_at,
    staff: assignee ? (staffCards?.get(assignee) ?? null) : null,
  }
}

/** What the member sees of a thread: `system` lines are staff-only notes (e.g. the waiting roommate info line). */
export function memberMessages<T extends Pick<MessageRow, 'sender_type'>>(messages: T[]): T[] {
  return messages.filter((m) => m.sender_type !== 'system')
}

export function toUserMessage(m: MessageRow, avatars?: Map<string, string>) {
  return {
    id: m.id,
    sender: m.sender_type,
    senderName: m.sender_type === 'user' ? null : m.sender_display,
    /** Staff member's photo (ERP agent photo); null for the user's own messages or when they have none. */
    senderAvatar: m.sender_type === 'staff' && m.sender_email ? (avatars?.get(m.sender_email.toLowerCase()) ?? null) : null,
    body: m.body,
    redactions: m.redactions,
    createdAt: m.created_at,
  }
}

const str = (value: unknown, max = 200) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
const oneOf = <T extends readonly string[]>(value: unknown, options: T) =>
  (options as readonly string[]).includes(String(value)) ? (String(value) as T[number]) : undefined

/** Range key for a typed amount (same ranges as the options). */
function budgetKey(amount: number): HousingProfile['budget'] {
  if (amount < 1500) return 'under_1500'
  if (amount < 2000) return '1500_2000'
  if (amount < 2500) return '2000_2500'
  if (amount < 3000) return '2500_3000'
  if (amount < 3500) return '3000_3500'
  if (amount < 4500) return '3500_4500'
  return 'over_4500'
}

function incomeKey(thousands: number): HousingProfile['income'] {
  if (thousands < 50) return 'under_50k'
  if (thousands < 75) return '50_75k'
  if (thousands < 100) return '75_100k'
  if (thousands < 150) return '100_150k'
  return 'over_150k'
}

/**
 * Cleans the housing form (spec §4.1, §15). Returns null when a required field is missing.
 * `required: false` (전문가 상담): keeps whatever valid details were given, nothing is required.
 */
export function parseHousingProfile(input: unknown, { required: checkRequired = true }: { required?: boolean } = {}): HousingProfile | null {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const occupation = raw.occupation === 'worker' || raw.occupation === 'student' ? raw.occupation : undefined
  const occupants = Math.round(Number(raw.occupants))
  const incomeRaw = Math.round(Number(raw.incomeK))
  const incomeK = Number.isFinite(incomeRaw) && incomeRaw > 0 && incomeRaw <= 10000 ? incomeRaw : undefined
  const amount = Math.round(Number(raw.budgetAmount))
  const budgetAmount = Number.isFinite(amount) && amount >= 100 && amount <= 100000 ? amount : undefined
  const profile: HousingProfile = {
    name: str(raw.name, 80),
    email: str(raw.email, 200),
    phone: str(raw.phone, 40),
    moveIn: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.moveIn)) ? String(raw.moveIn) : undefined,
    budget: oneOf(raw.budget, BUDGET_OPTIONS) ?? (budgetAmount ? budgetKey(budgetAmount) : undefined),
    budgetAmount,
    roomType: oneOf(raw.roomType, ROOM_OPTIONS),
    roomKind: raw.roomType === 'roommate_room' ? oneOf(raw.roomKind, ROOM_KIND_OPTIONS) : undefined,
    occupants: Number.isFinite(occupants) && occupants >= 1 && occupants <= 10 ? occupants : undefined,
    occupation,
    income: occupation === 'worker' ? (oneOf(raw.income, INCOME_OPTIONS) ?? (incomeK ? incomeKey(incomeK) : undefined)) : undefined,
    incomeK: occupation === 'worker' ? incomeK : undefined,
    school: occupation === 'student' ? str(raw.school, 120) : undefined,
    graduation: occupation === 'student' && /^\d{4}(-\d{2})?$/.test(String(raw.graduation)) ? String(raw.graduation) : undefined,
    approval: oneOf(raw.approval, APPROVAL_OPTIONS),
    approvalOther: raw.approval === 'other' ? str(raw.approvalOther, 200) : undefined,
    pets: raw.pets === 'yes' || raw.pets === 'no' ? raw.pets : null,
    petType: raw.pets === 'yes' && (raw.petType === 'dog' || raw.petType === 'cat' || raw.petType === 'other') ? raw.petType : undefined,
    petOther: raw.pets === 'yes' && raw.petType === 'other' ? str(raw.petOther, 60) : undefined,
  }
  if (!checkRequired) {
    if (profile.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(profile.email)) profile.email = ''
    return Object.fromEntries(Object.entries(profile).filter(([, v]) => v !== undefined && v !== '' && v !== null)) as HousingProfile
  }
  const required = [profile.name, profile.email, profile.phone, profile.moveIn, profile.budget, profile.roomType, profile.occupants, profile.occupation, profile.approval]
  if (required.some((v) => v === undefined || v === '')) return null
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(profile.email!)) return null
  if (profile.occupation === 'worker' && !profile.income) return null
  if (profile.occupation === 'student' && (!profile.school || !profile.graduation)) return null
  return profile
}
