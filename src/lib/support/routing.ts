/**
 * Community housing assignees + staff roles (owner 2026-12-17). Pure helpers (no I/O) so they are unit tested
 * (routing.test.mjs); the settings rows are read in settings.server.ts.
 *
 *   housing.space_assignees  { [space]: staffEmail }  e.g. { vi: 'mimi@misaeng.com' }: a Misaeng member of that
 *                            community gets that staff member on a new housing lead (over the returning-user rule),
 *                            and if she has not replied after the first threshold it goes straight to the final contact.
 *   staff.roles              { [staffEmail]: { title, licensedAgent } }: the title the app shows under the assignee's
 *                            name and the licensed agent (staff email) who supervises her.
 */

export type SpaceAssignees = Record<string, string>
export type StaffRole = { title: string; licensedAgent: string }
export type StaffRoles = Record<string, StaffRole>

const normalize = (email: unknown) => String(email ?? '').trim().toLowerCase()

/** `housing.space_assignees` cleaned: lower-case emails, empty values dropped. Anything else → {}. */
export function parseSpaceAssignees(value: unknown): SpaceAssignees {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const out: SpaceAssignees = {}
  for (const [space, email] of Object.entries(value as Record<string, unknown>)) {
    const e = normalize(email)
    if (space && e.includes('@')) out[space.trim().toLowerCase()] = e
  }
  return out
}

/** `staff.roles` cleaned: lower-case keys, trimmed title, lower-case licensedAgent. Anything else → {}. */
export function parseStaffRoles(value: unknown): StaffRoles {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const out: StaffRoles = {}
  for (const [email, role] of Object.entries(value as Record<string, unknown>)) {
    const key = normalize(email)
    if (!key.includes('@') || !role || typeof role !== 'object') continue
    const r = role as Record<string, unknown>
    const title = String(r.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 60)
    const licensedAgent = normalize(r.licensedAgent)
    if (title || licensedAgent) out[key] = { title, licensedAgent }
  }
  return out
}

/** The community owner for a member's space, or null (no space / nobody set). */
export function spaceAssigneeFor(settings: { 'housing.space_assignees'?: unknown }, space: string | null | undefined): string | null {
  if (!space) return null
  return parseSpaceAssignees(settings['housing.space_assignees'])[space] ?? null
}

/** Is this staff member a community owner (any space)? */
export function isSpaceAssignee(settings: { 'housing.space_assignees'?: unknown }, email: string | null | undefined): boolean {
  const e = normalize(email)
  return Boolean(e) && Object.values(parseSpaceAssignees(settings['housing.space_assignees'])).includes(e)
}

/**
 * What the tick does with one unanswered housing lead:
 *   'final_2h'  second threshold passed → the final contact (level 2)
 *   'space_1h'  first threshold passed and the assignee is a community owner → straight to the final contact (level 2)
 *   'next_1h'   first threshold passed → next in rotation (level 1)
 *   null        nothing yet
 */
export function escalationStep(input: {
  level: number
  firstDue: boolean
  secondDue: boolean
  communityAssignee: boolean
}): 'final_2h' | 'space_1h' | 'next_1h' | null {
  if (input.level >= 2) return null
  if (input.secondDue) return 'final_2h'
  if (input.level === 0 && input.firstDue) return input.communityAssignee ? 'space_1h' : 'next_1h'
  return null
}

// MARK: - Staff card (user-facing conversation JSON)

/** The assignee as members see her: name, title, photo and the licensed agent who supervises her. */
export type StaffCard = {
  name: string | null
  title: string | null
  avatar: string | null
  licensedAgent: {
    name: string
    licenseType: string
    brokerage: string | null
    phone: string | null
    email: string | null
  } | null
}

/** "Mimi · Misaeng": the name staff messages carry (ERP staffDisplayName: first name · brand). */
export function staffSenderName(displayName: string | null | undefined, email: string, brand: string | null | undefined) {
  const label = brand === 'ellieo' ? 'Ellieo' : 'Misaeng'
  const base = String(displayName || '').trim() || email.split('@')[0] || ''
  const first = base.split(/\s+/)[0] || label
  return `${first.charAt(0).toUpperCase()}${first.slice(1)} · ${label}`
}

/**
 * One assignee's card. `agent` = the supervising agent's approved license (by business or sign-in email), null when
 * staff.roles names nobody or that agent has no approved license; `licenseLabel` turns its type into the NY wording.
 */
export function buildStaffCard(input: {
  name: string | null
  avatar: string | null
  role: StaffRole | null
  agent: { displayName: string | null; licenseType: string | null; brokerage: string | null; phone: string | null; email: string | null } | null
  licenseLabel: (type: string | null) => string
}): StaffCard {
  const { role, agent } = input
  return {
    name: input.name,
    title: role?.title || null,
    avatar: input.avatar,
    licensedAgent:
      role && role.licensedAgent && agent?.displayName
        ? {
            name: agent.displayName,
            licenseType: input.licenseLabel(agent.licenseType),
            brokerage: agent.brokerage,
            phone: agent.phone,
            email: agent.email,
          }
        : null,
  }
}
