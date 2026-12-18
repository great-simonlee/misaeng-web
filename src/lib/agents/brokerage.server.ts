import { TtlCache } from '@lib/supabase/listCache.server'
import { getSupabaseServiceClient } from '@lib/supabase/server'
import type { HousingListedBy, HousingListing } from '@/types/nyc'

import { licenseTypeLabel, type AgentProfileByEmail } from './agentLicense.server'

/**
 * Misaeng's own (ERP) listings are advertised by its brokerage, so every one shows who lists it (NY 19 NYCRR 175.25):
 * brokerage name, the responsible agent's name and license type (picked per listing in the ERP), and contact. The
 * brokerage, responsible broker and office come from misaeng_settings 'brokerage' (ERP → Misaeng → Agent settings);
 * owner 2026-11-26: the brokerage is Fact Real Estate. Agent listings carry their own block (listings.server.ts).
 */
export type BrokerageSettings = {
  name: string
  /** Words shown after the brokerage ("Licensed Real Estate Broker"). */
  licenseType: string
  responsibleBroker: string
  officePhone: string
  officeEmail: string
  officeAddress: string
  fairHousingNoticeUrl: string
  housingDisclosureUrl: string
}

export const DEFAULT_BROKERAGE: BrokerageSettings = {
  name: 'Fact Real Estate',
  licenseType: 'Licensed Real Estate Broker',
  responsibleBroker: '',
  officePhone: '',
  officeEmail: '',
  officeAddress: '',
  fairHousingNoticeUrl: 'https://dos.ny.gov/system/files/documents/2025/03/nys-housing-and-anti-discrimination-notice_02.2025.pdf',
  housingDisclosureUrl:
    'https://dos.ny.gov/system/files/documents/2026/03/dos-2156-nys-housing-and-anti-discrimination-disclosure-form_11.2025.pdf',
}

let cached: { at: number; value: BrokerageSettings } | null = null

/** misaeng_settings 'brokerage' merged over the defaults; 60 s cache; never throws (no table → defaults). */
export async function getBrokerageSettings(): Promise<BrokerageSettings> {
  if (cached && Date.now() - cached.at < 60_000) return cached.value
  let value = DEFAULT_BROKERAGE
  try {
    const { data } = await getSupabaseServiceClient()
      .from('misaeng_settings')
      .select('value')
      .eq('key', 'brokerage')
      .maybeSingle<{ value: Partial<BrokerageSettings> | null }>()
    if (data?.value && typeof data.value === 'object') {
      const merged = { ...DEFAULT_BROKERAGE }
      for (const key of Object.keys(DEFAULT_BROKERAGE) as (keyof BrokerageSettings)[]) {
        const next = data.value[key]
        if (typeof next === 'string' && next.trim()) merged[key] = next.trim()
      }
      value = merged
    }
  } catch {
    value = DEFAULT_BROKERAGE
  }
  cached = { at: Date.now(), value }
  return value
}

export async function saveBrokerageSettings(input: Partial<BrokerageSettings>, by: string) {
  const current = await getBrokerageSettings()
  const next = { ...current }
  for (const key of Object.keys(DEFAULT_BROKERAGE) as (keyof BrokerageSettings)[]) {
    const value = input[key]
    if (typeof value === 'string') next[key] = value.trim().slice(0, key.endsWith('Url') ? 300 : 120)
  }
  if (!next.name) next.name = DEFAULT_BROKERAGE.name
  const { error } = await getSupabaseServiceClient()
    .from('misaeng_settings')
    .upsert({ key: 'brokerage', value: next, updated_at: new Date().toISOString(), updated_by: by.slice(0, 200) } as never)
  if (error) throw new Error(error.message)
  cached = { at: Date.now(), value: next }
  return next
}

/**
 * The disclosure for one of Misaeng's own listings: the ERP's per-listing agent (listedBy.agentName / licenseType /
 * phone / email, published with the listing) under the brokerage from settings. Without an ERP agent the responsible
 * broker is named. Agent listings (source 'agent') are returned as they are.
 */
export function misaengDisclosure(listing: HousingListing, brokerage: BrokerageSettings, profiles: AgentProfiles = new Map()): HousingListedBy {
  const erp = listing.listedBy
  if (erp?.source === 'agent') return erp
  // The agent's Misaeng profile (by their email): photo (owner 2026-12-09) and current business phone (owner 2026-12-15).
  // A listing posted without an ERP agent is looked up by its contact email (owner 2026-12-17: showed "Fact Real Estate")
  const lookupEmail = listingAgentEmail(listing)
  const profile = lookupEmail ? profiles.get(lookupEmail) : undefined
  // The license's display name ("Seunghoon (Simon) Lee", owner 2026-12-15) over the name copied when it was published
  const agentName = profile?.displayName || erp?.agentName || brokerage.responsibleBroker || null
  const licenseType =
    erp?.agentName || profile?.displayName
      ? erp?.licenseType ?? profile?.licenseType ?? null
      : erp?.licenseType || (brokerage.responsibleBroker ? 'broker' : null)
  return {
    brokerage: brokerage.name,
    agentName,
    licenseType,
    licenseLabel: agentName ? erp?.licenseLabel || licenseTypeLabel(licenseType) : null,
    phone: profile?.phone || erp?.phone || brokerage.officePhone || null,
    // the license's business email (owner 12-15) over the ERP's staff email the listing names the agent by
    email: profile?.email || erp?.email || listing.contactEmail || brokerage.officeEmail || null,
    photoUrl: profile?.photoUrl || null,
    responsibleBroker: brokerage.responsibleBroker || null,
    officeAddress: brokerage.officeAddress || null,
    source: 'misaeng',
  }
}

export function withMisaengDisclosure<T extends HousingListing>(listings: T[], brokerage: BrokerageSettings, profiles: AgentProfiles = new Map()): T[] {
  return listings.map((listing) =>
    listing.listedBy?.source === 'agent'
      ? listing
      : { ...listing, listedBy: misaengDisclosure(listing, brokerage, profiles), tenantFees: listing.tenantFees ?? { brokerFee: 0 } },
  )
}

type AgentProfiles = Map<string, AgentProfileByEmail>

const photoCache = new TtlCache<AgentProfiles>(60_000, 50)

/** The email a Misaeng listing's agent is looked up by: the ERP agent's, else the listing's contact email. */
function listingAgentEmail(listing: HousingListing): string | null {
  const email = String(listing.listedBy?.email || listing.contactEmail || '').trim().toLowerCase()
  return email || null
}

/** Display name, profile photo + business phone of the agents named on these Misaeng listings (by email), cached a minute. Never throws. */
export async function agentPhotosForListings(listings: HousingListing[]): Promise<AgentProfiles> {
  const emails = [
    ...new Set(
      listings
        .filter((l) => l.listedBy?.source !== 'agent')
        .map(listingAgentEmail)
        .filter((email): email is string => Boolean(email)),
    ),
  ].sort()
  if (!emails.length) return new Map()
  const { agentProfilesByEmail } = await import('./agentLicense.server')
  return photoCache.get(emails.join(','), () => agentProfilesByEmail(emails)).catch(() => new Map())
}
