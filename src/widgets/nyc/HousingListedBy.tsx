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
        width={56}
        height={56}
        loading='lazy'
        onError={() => setFailed(true)}
        className='h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-white shadow-sm'
      />
    )
  }
  return (
    <span
      aria-hidden
      className='flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[var(--brand-muted)] text-base font-semibold text-[var(--brand)] ring-2 ring-white'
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

function PhoneIcon() {
  return (
    <svg viewBox='0 0 24 24' aria-hidden className='size-4 shrink-0' fill='currentColor'>
      <path d='M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.6a1 1 0 0 1-.25 1z' />
    </svg>
  )
}

function MailIcon() {
  return (
    <svg viewBox='0 0 24 24' aria-hidden className='size-4 shrink-0' fill='none' stroke='currentColor' strokeWidth={2} strokeLinecap='round' strokeLinejoin='round'>
      <rect x='3' y='5' width='18' height='14' rx='2' />
      <path d='m3 7 9 6 9-6' />
    </svg>
  )
}

function BuildingIcon() {
  return (
    <svg viewBox='0 0 24 24' aria-hidden className='size-3.5 shrink-0' fill='none' stroke='currentColor' strokeWidth={2} strokeLinecap='round' strokeLinejoin='round'>
      <path d='M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h2a2 2 0 0 1 2 2v10M3 21h18M8 7h4M8 11h4M8 15h4' />
    </svg>
  )
}

/**
 * Misaeng: "라이센스 에이전트" (redesign, owner 2026-12-09) — photo, name, Licensed Agent badge and license words, the
 * brokerage, then phone and email as two tap buttons (all three stay visible: NY 19 NYCRR 175.25) and the Fair Housing
 * links in small print. No "no tenant fee" line: the listing's 중개비 무료 badge already says it; a fee the tenant pays
 * (NYC FARE Act) is still shown.
 */
function LicensedAgentCard({ listing, by, className }: { listing: HousingListing; by: ListedBy; className?: string }) {
  const t = useT('housing')
  const fee = listing.tenantFees?.brokerFee ?? 0
  const name = by.agentName || by.brokerage
  const contacts = [
    ...(by.phone ? [{ key: 'phone', label: formatAgentPhone(by.phone), aria: t('listedBy.phoneLabel'), href: `tel:${by.phone.replace(/[^\d+]/g, '')}`, icon: <PhoneIcon /> }] : []),
    ...(by.email ? [{ key: 'email', label: by.email, aria: t('listedBy.emailLabel'), href: `mailto:${by.email}`, icon: <MailIcon /> }] : []),
  ]
  return (
    <section className={className} aria-label={t('listedBy.agentTitle')}>
      <p className='text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]'>{t('listedBy.agentTitle')}</p>
      <div className='mt-2 overflow-hidden rounded-2xl border border-black/[0.06] bg-[var(--surface-elevated)] text-sm'>
        <div className='flex items-center gap-3.5 bg-gradient-to-br from-emerald-50/70 to-transparent px-4 pb-3.5 pt-4'>
          <AgentPhoto url={by.photoUrl ?? null} name={name} />
          <div className='min-w-0'>
            <span className='inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-100'>
              <svg viewBox='0 0 24 24' aria-hidden className='size-3' fill='currentColor'>
                <path d='M12 2 9.5 4.5 6 4l-.5 3.5L2 10l2.5 2.5L4 16l3.5.5L10 20l2-1 2 1 2.5-3.5L20 16l-.5-3.5L22 10l-3.5-2.5L18 4l-3.5.5zm-1.2 13.4-3.5-3.5 1.4-1.4 2.1 2.1 4.9-4.9 1.4 1.4z' />
              </svg>
              {t('listedBy.licensedAgent')}
            </span>
            <p className='mt-1 truncate text-[17px] font-bold tracking-tight text-[var(--foreground)]'>{name}</p>
            {by.agentName && by.licenseLabel ? (
              <p className='truncate text-xs text-[var(--muted-foreground)]'>{by.licenseLabel}</p>
            ) : null}
          </div>
        </div>

        <div className='space-y-3 px-4 pb-4 pt-1'>
          <p className='flex items-center gap-1.5 text-[13px] font-medium text-[var(--foreground)]'>
            <BuildingIcon />
            <span className='truncate'>{by.brokerage}</span>
          </p>
          {contacts.length ? (
            <div className='grid gap-2 sm:grid-cols-2'>
              {contacts.map((c) => (
                <a
                  key={c.key}
                  href={c.href}
                  aria-label={`${c.aria} ${c.label}`}
                  className='flex min-w-0 items-center gap-2 rounded-xl bg-[var(--brand-muted)] px-3 py-2.5 font-semibold text-[var(--brand)] transition hover:brightness-95'
                >
                  {c.icon}
                  <span className='truncate'>{c.label}</span>
                </a>
              ))}
            </div>
          ) : null}
          {by.officeAddress ? <p className='text-xs text-[var(--muted-foreground)]'>{by.officeAddress}</p> : null}
          {fee > 0 ? (
            <p className='text-[13px] text-[var(--foreground)]'>{t('listedBy.brokerFee', { amount: `$${fee.toLocaleString('en-US')}` })}</p>
          ) : null}
          <p className='flex flex-wrap gap-x-3 gap-y-1 border-t border-black/[0.05] pt-2.5 text-[11px] text-[var(--muted-foreground)]'>
            <a className='underline' href={FAIR_HOUSING_NOTICE_URL} target='_blank' rel='noreferrer'>
              {t('listedBy.fairHousing')}
            </a>
            <a className='underline' href={HOUSING_DISCLOSURE_URL} target='_blank' rel='noreferrer'>
              {t('listedBy.disclosure')}
            </a>
          </p>
          {by.source === 'agent' && listing.agentListing?.id ? <HousingReportListing agentListingId={listing.agentListing.id} /> : null}
        </div>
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
