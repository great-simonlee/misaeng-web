'use client'

import { useState } from 'react'

import { MISAENG_DESIGN } from '@lib/brand/design'
import { useT } from '@lib/i18n/client'
import type { HousingListedBy as ListedBy, HousingListing } from '@/types/nyc'

import { HousingReportListing } from './HousingReportListing'

/** NY DOS Fair Housing Notice + Housing & Anti-Discrimination Disclosure (brokers must show them; ERP can change). */
export const FAIR_HOUSING_NOTICE_URL = 'https://dos.ny.gov/system/files/documents/2024/03/fair-housing-notice.pdf'
export const HOUSING_DISCLOSURE_URL =
  'https://dos.ny.gov/system/files/documents/2024/03/nys-housing-and-anti-discrimination-disclosure-form.pdf'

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
      className='flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--brand-muted)] text-sm font-semibold text-[var(--brand)]'
    >
      {initialsOf(name)}
    </span>
  )
}

/**
 * Misaeng: "라이센스 에이전트" — photo + name + badge + license words, then brokerage, phone and email (all three
 * visible: NY 19 NYCRR 175.25), the tenant fee line, and the Fair Housing links in small print.
 */
function LicensedAgentCard({ listing, by, className }: { listing: HousingListing; by: ListedBy; className?: string }) {
  const t = useT('housing')
  const fee = listing.tenantFees?.brokerFee ?? 0
  const name = by.agentName || by.brokerage
  const rows: { label: string; value: string; href?: string }[] = [
    { label: t('listedBy.brokerageLabel'), value: by.brokerage },
    ...(by.phone ? [{ label: t('listedBy.phoneLabel'), value: by.phone, href: `tel:${by.phone.replace(/[^\d+]/g, '')}` }] : []),
    ...(by.email ? [{ label: t('listedBy.emailLabel'), value: by.email, href: `mailto:${by.email}` }] : []),
  ]
  return (
    <section className={className} aria-label={t('listedBy.agentTitle')}>
      <p className='text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]'>{t('listedBy.agentTitle')}</p>
      <div className='mt-2 rounded-2xl border border-black/[0.06] bg-[var(--surface-elevated)] p-4 text-sm'>
        <div className='flex items-center gap-3'>
          <AgentPhoto url={by.photoUrl ?? null} name={name} />
          <div className='min-w-0'>
            <p className='flex flex-wrap items-center gap-x-2 gap-y-0.5 font-semibold text-[var(--foreground)]'>
              <span className='truncate'>{name}</span>
              {by.source === 'agent' ? (
                <span className='rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700'>
                  {t('listedBy.licensedAgent')}
                </span>
              ) : null}
            </p>
            {by.agentName && by.licenseLabel ? (
              <p className='mt-0.5 text-xs text-[var(--muted-foreground)]'>{by.licenseLabel}</p>
            ) : null}
          </div>
        </div>

        <dl className='mt-3 space-y-1.5 border-t border-black/[0.05] pt-3'>
          {rows.map((row) => (
            <div key={row.label} className='flex gap-3'>
              <dt className='w-20 shrink-0 text-[var(--muted-foreground)]'>{row.label}</dt>
              <dd className='min-w-0 break-words text-[var(--foreground)]'>
                {row.href ? (
                  <a href={row.href} className='hover:underline'>
                    {row.value}
                  </a>
                ) : (
                  row.value
                )}
              </dd>
            </div>
          ))}
        </dl>
        {by.officeAddress ? <p className='mt-1.5 text-xs text-[var(--muted-foreground)]'>{by.officeAddress}</p> : null}

        <p className='mt-3 text-[var(--foreground)]'>
          {fee > 0 ? t('listedBy.brokerFee', { amount: `$${fee.toLocaleString('en-US')}` }) : t('listedBy.noFee')}
        </p>
        <p className='mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[var(--muted-foreground)]'>
          <a className='underline' href={FAIR_HOUSING_NOTICE_URL} target='_blank' rel='noreferrer'>
            {t('listedBy.fairHousing')}
          </a>
          <a className='underline' href={HOUSING_DISCLOSURE_URL} target='_blank' rel='noreferrer'>
            {t('listedBy.disclosure')}
          </a>
        </p>
        {by.source === 'agent' && listing.agentListing?.id ? (
          <div className='mt-2 border-t border-black/[0.05] pt-2'>
            <HousingReportListing agentListingId={listing.agentListing.id} />
          </div>
        ) : null}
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
