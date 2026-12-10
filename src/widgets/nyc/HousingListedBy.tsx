'use client'

import { useState } from 'react'

import { MISAENG_DESIGN } from '@lib/brand/design'
import { useT } from '@lib/i18n/client'
import type { HousingListedBy as ListedBy, HousingListing } from '@/types/nyc'

import { HousingReportListing } from './HousingReportListing'

/** NY DOS Fair Housing Notice + Housing & Anti-Discrimination Disclosure (brokers must show them; ERP can change). */
export const FAIR_HOUSING_NOTICE_URL = 'https://dos.ny.gov/system/files/documents/2025/03/nys-housing-and-anti-discrimination-notice_02.2025.pdf'
export const HOUSING_DISCLOSURE_URL =
  'https://dos.ny.gov/system/files/documents/2026/03/dos-2156-nys-housing-and-anti-discrimination-disclosure-form_11.2025.pdf'

/**
 * "Listed by" block on a housing listing (NY 19 NYCRR 175.25 advertising disclosure, owner 11-26): brokerage, agent
 * name, license type words, contact, tenant fee (NYC FARE Act) and the Fair Housing links. Misaeng's own listings get
 * the brokerage from settings on the server (src/lib/agents/brokerage.server.ts); licensed agents' listings carry their
 * approved license.
 */
export function HousingListedBy({ listing, className }: { listing: HousingListing; className?: string }) {
  const by = listing.listedBy
  if (!by?.brokerage) return null
  // Misaeng's redesign (owner 11-28); Ellieo keeps the classic block.
  return MISAENG_DESIGN ? (
    <LicensedAgentCard listing={listing} by={by} className={className} />
  ) : (
    <ClassicListedBy listing={listing} by={by} className={className} />
  )
}

/** Initials for the photo fallback: "Jane Kim" → "JK", "Fact Real Estate" → "FR". */
function initialsOf(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean)
  return (words.length > 1 ? `${words[0][0]}${words[words.length - 1][0]}` : (words[0] ?? '').slice(0, 2)).toUpperCase()
}

function AgentPhoto({ url, name }: { url: string | null; name: string }) {
  const [failed, setFailed] = useState(false)
  if (url && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt=''
        width={48}
        height={48}
        loading='lazy'
        onError={() => setFailed(true)}
        className='h-12 w-12 shrink-0 rounded-full object-cover ring-1 ring-black/[0.06]'
      />
    )
  }
  return (
    <span
      aria-hidden
      className='flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#f1f2f4] text-sm font-semibold text-[var(--muted-foreground)]'
    >
      {initialsOf(name)}
    </span>
  )
}

/** US numbers as "(305) 458-8075" (a leading 1 dropped); anything else as stored. */
export function formatAgentPhone(phone: string) {
  const digits = phone.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '')
  return digits.length === 10 ? `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}` : phone
}

/**
 * Misaeng: "라이센스 에이전트" (owner 2026-12-09, second pass: compact) — photo, name with a small verified mark and the
 * license words and the brokerage, then phone · email as one quiet line of small text (all three stay visible:
 * NY 19 NYCRR 175.25; phone / email plain text, no call / mail links) and the Fair Housing links in fine print. No "no tenant
 * fee" line: the 중개비 무료 badge already says it; a fee the tenant pays (NYC FARE Act) is still shown.
 */
function LicensedAgentCard({ listing, by, className }: { listing: HousingListing; by: ListedBy; className?: string }) {
  const t = useT('housing')
  const fee = listing.tenantFees?.brokerFee ?? 0
  const name = by.agentName || by.brokerage
  // Plain text: tapping never calls or mails (owner 2026-12-09); still visible for NY 19 NYCRR 175.25
  const parts: { key: string; node: React.ReactNode }[] = [
    ...(by.phone ? [{ key: 'phone', node: formatAgentPhone(by.phone) }] : []),
    ...(by.email ? [{ key: 'email', node: by.email }] : []),
  ]
  return (
    <section className={className} aria-label={t('listedBy.agentTitle')}>
      <p className='text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]'>{t('listedBy.agentTitle')}</p>
      <div className='mt-2 rounded-2xl border border-black/[0.06] bg-[var(--surface-elevated)] px-4 py-3.5 text-sm'>
        <div className='flex items-center gap-3'>
          <AgentPhoto url={by.photoUrl ?? null} name={name} />
          <div className='min-w-0'>
            <p className='flex items-center gap-1 font-semibold text-[var(--foreground)]'>
              <span className='truncate text-[15px]'>{name}</span>
              <svg viewBox='0 0 24 24' role='img' aria-label={t('listedBy.licensedAgent')} className='size-4 shrink-0 text-emerald-600' fill='currentColor'>
                <path d='M12 2 9.5 4.5 6 4l-.5 3.5L2 10l2.5 2.5L4 16l3.5.5L10 20l2-1 2 1 2.5-3.5L20 16l-.5-3.5L22 10l-3.5-2.5L18 4l-3.5.5zm-1.2 13.4-3.5-3.5 1.4-1.4 2.1 2.1 4.9-4.9 1.4 1.4z' />
              </svg>
            </p>
            {by.agentName && by.licenseLabel ? <p className='truncate text-xs text-[var(--muted-foreground)]'>{by.licenseLabel}</p> : null}
            {by.agentName ? <p className='truncate text-xs text-[var(--muted-foreground)]'>{by.brokerage}</p> : null}
          </div>
        </div>
        {parts.length ? (
        <p className='mt-2.5 truncate text-[13px] text-[var(--muted-foreground)]'>
          {parts.map((part, i) => (
            <span key={part.key}>
              {i > 0 ? <span aria-hidden className='px-1.5 text-black/20'>·</span> : null}
              <span>{part.node}</span>
            </span>
          ))}
        </p>
        ) : null}
        {by.officeAddress ? <p className='mt-0.5 text-xs text-[var(--muted-foreground)]'>{by.officeAddress}</p> : null}
        {fee > 0 ? (
          <p className='mt-1.5 text-[13px] text-[var(--foreground)]'>{t('listedBy.brokerFee', { amount: `$${fee.toLocaleString('en-US')}` })}</p>
        ) : null}
        {/* One notice per line (owner 2026-12-10) */}
        <div className='mt-3 flex flex-col gap-0.5 border-t border-black/[0.05] pt-2 text-[11px] text-[var(--muted-foreground)]'>
          <a className='w-fit hover:underline' href={FAIR_HOUSING_NOTICE_URL} target='_blank' rel='noreferrer'>
            {t('listedBy.fairHousing')}
          </a>
          <a className='w-fit hover:underline' href={HOUSING_DISCLOSURE_URL} target='_blank' rel='noreferrer'>
            {t('listedBy.disclosure')}
          </a>
        </div>
        {by.source === 'agent' && listing.agentListing?.id ? <HousingReportListing agentListingId={listing.agentListing.id} /> : null}
      </div>
    </section>
  )
}

/** Ellieo (classic look, unchanged). */
function ClassicListedBy({ listing, by, className }: { listing: HousingListing; by: ListedBy; className?: string }) {
  const t = useT('housing')
  const fee = listing.tenantFees?.brokerFee ?? 0
  return (
    <section className={className} aria-label={t('listedBy.title')}>
      <div className='rounded-2xl border border-black/[0.06] bg-[#fafbfc] px-4 py-3 text-sm'>
        <p className='text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]'>{t('listedBy.title')}</p>
        <p className='mt-1 font-semibold text-[var(--foreground)]'>
          {by.brokerage}
          {by.source === 'agent' ? (
            <span className='ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700'>
              {t('listedBy.licensedAgent')}
            </span>
          ) : null}
        </p>
        {by.agentName ? (
          <p className='mt-0.5 text-[var(--foreground)]'>
            {by.agentName}
            {by.licenseLabel ? <span className='text-[var(--muted-foreground)]'> · {by.licenseLabel}</span> : null}
          </p>
        ) : null}
        {by.phone || by.email ? (
          <p className='mt-0.5 text-[var(--muted-foreground)]'>
            {[by.phone, by.email].filter(Boolean).join(' · ')}
          </p>
        ) : null}
        {by.officeAddress ? <p className='mt-0.5 text-xs text-[var(--muted-foreground)]'>{by.officeAddress}</p> : null}
        <p className='mt-2 text-[var(--foreground)]'>
          {fee > 0 ? t('listedBy.brokerFee', { amount: `$${fee.toLocaleString('en-US')}` }) : t('listedBy.noFee')}
        </p>
        <p className='mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs'>
          <a className='underline' href={FAIR_HOUSING_NOTICE_URL} target='_blank' rel='noreferrer'>
            {t('listedBy.fairHousing')}
          </a>
          <a className='underline' href={HOUSING_DISCLOSURE_URL} target='_blank' rel='noreferrer'>
            {t('listedBy.disclosure')}
          </a>
        </p>
      </div>
    </section>
  )
}
