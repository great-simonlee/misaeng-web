import { TtlCache } from '@lib/supabase/listCache.server'
import type { AgentProfileByEmail } from '@lib/agents/agentLicense.server'
import { licenseTypeLabel } from '@lib/agents/licenseLabel'

import { buildSpaceContact, buildStaffCard, spaceAssigneeFor, staffSenderName, type SpaceContact, type StaffCard } from './routing'
import { staffRows } from './service.server'
import { getSupportSettings, normalizeEmail } from './settings.server'
import { staffAvatars } from './staffAvatars.server'
import type { ConversationRow, StaffRow } from './types'

const staffCache = new TtlCache<Map<string, StaffRow>>(60_000, 100)
const agentCache = new TtlCache<Map<string, AgentProfileByEmail>>(60_000, 50)

async function agentProfiles(emails: string[]) {
  if (!emails.length) return new Map<string, AgentProfileByEmail>()
  const { agentProfilesByEmail } = await import('@lib/agents/agentLicense.server')
  return agentCache.get(emails.join(','), () => agentProfilesByEmail(emails)).catch(() => new Map())
}

/**
 * Staff cards for the current assignees of these conversations (owner 2026-12-17), one read per distinct assignee
 * (support_staff, avatars, staff.roles, licensed agents), cached a minute. Key = assignee email. Never throws: a
 * failed lookup leaves that assignee out (the conversation then shows `staff: null`).
 */
export async function staffCardsFor(rows: Pick<ConversationRow, 'assignee_email' | 'brand'>[]): Promise<Map<string, StaffCard>> {
  const out = new Map<string, StaffCard>()
  const assignees = [...new Set(rows.map((r) => normalizeEmail(r.assignee_email)).filter(Boolean))].sort()
  if (!assignees.length) return out
  try {
    const [settings, staff, avatars] = await Promise.all([
      getSupportSettings(),
      staffCache.get(assignees.join(','), async () => new Map((await staffRows(assignees)).map((r) => [normalizeEmail(r.email), r]))),
      staffAvatars(),
    ])
    const roles = settings['staff.roles']
    const agentEmails = [...new Set(assignees.map((e) => roles[e]?.licensedAgent).filter((e): e is string => Boolean(e)))].sort()
    const agents = await agentProfiles(agentEmails)
    const brandOf = new Map(rows.map((r) => [normalizeEmail(r.assignee_email), r.brand]))
    for (const email of assignees) {
      const role = roles[email] ?? null
      const agent = role?.licensedAgent ? (agents.get(role.licensedAgent) ?? null) : null
      out.set(
        email,
        buildStaffCard({
          name: staffSenderName(staff.get(email)?.display_name, email, brandOf.get(email)),
          avatar: avatars.get(email) ?? null,
          role,
          agent,
          licenseLabel: licenseTypeLabel,
        }),
      )
    }
  } catch (error) {
    console.error('Support staff cards failed:', error)
  }
  return out
}

const contactCache = new TtlCache<SpaceContact | null>(60_000, 20)

/**
 * The community assignee a member of this space sees under the licensed agent on a listing (owner 2026-12-17),
 * cached a minute per space. Misaeng only (Ellieo's settings have no space assignees). Never throws: null.
 */
export async function spaceContactFor(space: string | null): Promise<SpaceContact | null> {
  if (!space) return null
  return contactCache
    .get(space, async () => {
      const settings = await getSupportSettings()
      const assignee = spaceAssigneeFor(settings, space)
      if (!assignee) return null
      const role = settings['staff.roles'][assignee] ?? null
      if (!role?.title || !role.licensedAgent) return null
      const [[staff], avatars, agents] = await Promise.all([staffRows([assignee]), staffAvatars(), agentProfiles([role.licensedAgent])])
      return buildSpaceContact({
        assignee,
        staff: staff ?? null,
        role,
        avatar: avatars.get(assignee) ?? null,
        agentBusinessEmail: agents.get(role.licensedAgent)?.email ?? null,
      })
    })
    .catch((error) => {
      console.error('Support space contact failed:', error)
      return null
    })
}
