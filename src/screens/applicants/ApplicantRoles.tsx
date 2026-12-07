'use client'

import { formatApplyBy, positionMeta, type JobPosition } from '@lib/careers/careers'
import { useT } from '@lib/i18n/client'

import { Alert, ghostButtonClass, primaryButtonClass } from './applicantsUi'

/** Step 0 of /applicants: open roles (cards) → one role's job description → "Apply for this role". */

export function RoleList({ positions, onOpen }: { positions: JobPosition[]; onOpen: (position: JobPosition) => void }) {
  const t = useT('applicants')
  return (
    <ul className="space-y-3">
      {positions.map((position) => (
        <li key={position.slug}>
          <button
            type="button"
            onClick={() => onOpen(position)}
            className="group w-full cursor-pointer rounded-xl border border-white/15 bg-white/5 p-4 text-left transition hover:border-brand/60 hover:bg-white/10 sm:p-5"
          >
            <p className="text-base font-semibold text-white sm:text-lg">{position.title}</p>
            <p className="mt-1 text-xs font-medium text-white/55">{positionMeta(position)}</p>
            {position.summary && <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-white/70">{position.summary}</p>}
            <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-brand">
              {t('role.view')}
              <span className="transition group-hover:translate-x-0.5" aria-hidden>
                →
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function Bullets({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null
  return (
    <section>
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-white/50">{title}</h3>
      <ul className="mt-2 list-outside list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-white/80">
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </section>
  )
}

export function RoleDetail({
  position,
  onApply,
  onBack,
}: {
  position: JobPosition
  onApply: () => void
  /** null = the only open role (no list to go back to) */
  onBack: (() => void) | null
}) {
  const t = useT('applicants')
  const facts = [
    position.duration ? { label: t('role.duration'), value: position.duration } : null,
    position.compensation ? { label: t('role.compensation'), value: position.compensation } : null,
    position.applyBy ? { label: t('role.applyBy'), value: formatApplyBy(position.applyBy) } : null,
  ].filter((fact): fact is { label: string; value: string } => Boolean(fact))
  const { sections } = position

  return (
    <article className="space-y-6">
      {onBack && (
        <button type="button" onClick={onBack} className="cursor-pointer text-sm text-white/60 underline hover:text-white">
          {t('role.back')}
        </button>
      )}
      <header>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-brand">{positionMeta(position)}</p>
        <h2 className="mt-1.5 text-xl font-bold text-white sm:text-2xl">{position.title}</h2>
        {position.summary && <p className="mt-2 text-sm leading-relaxed text-white/75">{position.summary}</p>}
      </header>
      {facts.length > 0 && (
        <dl className="grid gap-3 rounded-xl border border-white/15 bg-white/5 px-4 py-3 sm:grid-cols-3">
          {facts.map((fact) => (
            <div key={fact.label} className="min-w-0">
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-white/45">{fact.label}</dt>
              <dd className="mt-0.5 text-sm font-medium text-white">{fact.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {sections.roleOverview && (
        <section>
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-white/50">{t('role.overview')}</h3>
          <p className="mt-2 text-sm leading-relaxed text-white/80">{sections.roleOverview}</p>
        </section>
      )}
      <Bullets title={t('role.responsibilities')} items={sections.keyResponsibilities} />
      <Bullets title={t('role.requirements')} items={sections.requirements} />
      <Bullets title={t('role.preferred')} items={sections.preferred} />
      <Bullets title={t('role.careerPath')} items={sections.performanceCareerPath} />
      <button type="button" onClick={onApply} className={primaryButtonClass}>
        {t('role.apply')}
      </button>
    </article>
  )
}

/** "Applying for: <title>" with Change (before the email is verified) */
export function ApplyingForChip({ title, onChange }: { title: string; onChange?: () => void }) {
  const t = useT('applicants')
  return (
    <div className="mb-5 flex min-w-0 flex-wrap items-center gap-2 rounded-full border border-white/15 bg-white/5 py-1.5 pl-3.5 pr-1.5 text-sm">
      <span className="text-white/55">{t('role.applyingFor')}</span>
      <span className="min-w-0 flex-1 truncate font-semibold text-white">{title}</span>
      {onChange && (
        <button type="button" onClick={onChange} className={`${ghostButtonClass} !rounded-full !px-3 !py-1 text-xs`}>
          {t('role.change')}
        </button>
      )}
    </div>
  )
}

export function NoOpenRoles() {
  const t = useT('applicants')
  return (
    <div className="space-y-2 text-center">
      <h2 className="text-lg font-semibold text-white">{t('role.none')}</h2>
      <p className="text-sm text-white/65">{t('role.noneHint')}</p>
    </div>
  )
}

export function RoleClosedNotice({ title }: { title: string | null }) {
  const t = useT('applicants')
  return <Alert tone="info">{title ? t('role.closedNamed', { title }) : t('role.closed')}</Alert>
}
