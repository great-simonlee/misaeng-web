import Image from 'next/image'
import Link from 'next/link'

/* ─── Single source of truth: roadmap data (update here for future edits) ─── */
const ROADMAP = {
  launchCity: { city: 'New York City', year: 'Live now' },
  nextMarkets: ['NJ · CT · RI', 'MA · NH · ME', 'DC · VA · MD', 'NC · SC · GA · FL'],
  trustSystem:
    'school email verification, workplace verification, New York–licensed agents for housing, and reporting, blocking and clear safety rules.',
  cityPhases: [
    {
      year: '2026',
      label: 'Live today',
      title: 'One app for life in the U.S.',
      description:
        'Community, careers, visa, housing and Premium are live on iOS and Android in 7 languages. Housing and city content start in New York, expanding into New Jersey, Connecticut and Rhode Island.',
      microLine: 'Arrive. Settle in. Get hired.',
    },
    {
      year: 'Phase 2',
      label: 'Next',
      title: 'Boston · Massachusetts · New Hampshire · Maine',
      description:
        'Next, we bring local housing and city content to Boston and northern New England, with the same verified approach we use in New York.',
    },
    {
      year: 'Phase 3',
      label: 'In progress',
      title: 'Washington DC · Virginia · Maryland',
      description:
        'We are now expanding into the Washington DC area, bringing local housing and city content to students in DC, Virginia and Maryland.',
    },
    {
      year: 'Phase 4',
      label: 'Planned',
      title: 'North Carolina · South Carolina · Georgia · Florida',
      description:
        'Then we continue down the East Coast to the Southeast, with partnerships with more universities along the way.',
    },
  ],
  cityTimeline: [
    { year: 'Phase 1', cities: ['New York', 'New Jersey', 'Connecticut', 'Rhode Island'] },
    { year: 'Phase 2', cities: ['Boston', 'Massachusetts', 'New Hampshire', 'Maine'] },
    { year: 'Phase 3', cities: ['Washington DC', 'Virginia', 'Maryland'] },
    { year: 'Phase 4', cities: ['North Carolina', 'South Carolina', 'Georgia', 'Florida'] },
  ],
  productMilestones: [
    {
      label: 'Community',
      time: 'Live',
      details: '7 communities: feed, Q&A, boards, daily question.',
    },
    {
      label: 'Careers',
      time: 'Live',
      details: 'Daily postings, internship tracker, reviews, coffee chats.',
    },
    {
      label: 'Visa',
      time: 'Live',
      details: 'USCIS news, Visa Bulletin, H-1B and PERM sponsor data.',
    },
    {
      label: 'Housing & life',
      time: 'Live',
      details: 'New York housing, marketplace, food reviews.',
    },
    {
      label: 'East Coast expansion',
      time: 'Next',
      details: 'New England, the DC area, then the Southeast.',
    },
  ],
  kpis: [
    { label: 'App languages', value: '7', sub: 'English, Korean, Vietnamese, Chinese (Simplified & Traditional), Japanese, Thai', targetLabel: 'Live now' },
    { label: 'Communities', value: '7', sub: 'Korean, Vietnamese, Chinese, Taiwanese, Japanese, Thai, Global', targetLabel: 'Live now' },
    { label: 'Job postings', value: 'Daily', sub: 'From company career sites and job boards', targetLabel: 'Live now' },
    { label: 'Visa news', value: 'Weekdays', sub: 'USCIS digests + monthly Visa Bulletin', targetLabel: 'Live now' },
    { label: 'Housing', value: 'New York', sub: 'NJ · CT · RI expanding', targetLabel: 'Boston · DC area next' },
    { label: 'Platforms', value: 'iOS · Android', sub: 'Live on both stores', targetLabel: 'Live now' },
  ],
  growthPillars: [
    {
      title: 'Trusted information',
      subheadline: 'Official sources and first-hand answers.',
      description:
        'Postings come from company career sites and job boards. Sponsorship history comes from U.S. Department of Labor data. Rentals go through New York–licensed agents.',
      microLine: 'Accuracy before scale.',
      icon: 'building',
    },
    {
      title: 'Community',
      subheadline: 'Your language, your people.',
      description:
        'Seven communities, seven languages. School email and workplace verification keep members real, and points reward the answers that help most.',
      icon: 'users',
    },
    {
      title: 'Career intelligence',
      subheadline: 'Postings, alerts, and sponsor data.',
      description:
        'Postings summarized in your language, a daily new-postings alert, internship opening reminders, and each company\'s H-1B and PERM history help you apply smarter.',
      icon: 'sparkles',
    },
    {
      title: 'Life in the U.S.',
      subheadline: 'Housing, marketplace, and local tips.',
      description:
        'Licensed-agent rentals in New York City, roommates and sublets, a used-goods marketplace, restaurant reviews, and local tips help you settle in faster.',
      icon: 'handshake',
    },
  ],
  growthLoop:
    'Verified Members → Helpful Answers → Better Decisions → Stronger Community',
  buildingInPublic: [
    {
      label: 'Live',
      value: 'Careers',
      details: 'Daily postings, internship tracker, reviews, coffee chats',
    },
    {
      label: 'Live',
      value: 'Visa',
      details: 'USCIS news, Visa Bulletin, sponsorship history',
    },
    {
      label: 'Live',
      value: 'Housing',
      details: 'New York, licensed agents, roommates',
    },
    {
      label: 'Next',
      value: 'East Coast',
      details: 'Boston · DC area (in progress) · the Southeast',
    },
  ],
} as const

function PhaseIcon({ icon }: { icon: string }) {
  const className = 'h-5 w-5 sm:h-6 sm:w-6'
  switch (icon) {
    case 'building':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
        </svg>
      )
    case 'users':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
        </svg>
      )
    case 'sparkles':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
        </svg>
      )
    case 'handshake':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
        </svg>
      )
    default:
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
        </svg>
      )
  }
}

export function RoadmapScreen() {
  return (
    <div className="min-h-screen min-w-0 overflow-x-hidden bg-[var(--background)]">
      {/* ─── Hero ─── */}
      <header className="bg-[var(--background)]">
        <div className="mx-auto max-w-7xl px-4 py-8 text-center sm:px-6 sm:py-8 sm:text-left lg:px-8 lg:py-10">
          <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[var(--muted)]">
            Roadmap
          </p>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-4xl lg:text-[2.75rem] lg:leading-[1.15]">
            Built for your whole journey.{' '}
            <br className="sm:hidden" />
            Growing with you.
          </h1>
          <p className="mt-2 text-sm font-medium text-brand sm:text-base">
            Careers, visas, housing and community{' '}
            <br className="sm:hidden" />
            in one app, in 7 languages.
            <br />
            Live in New York,{' '}
            <br className="sm:hidden" />
            growing along the East Coast.
          </p>
          <p className="mt-3 max-w-xl text-sm leading-[1.65] text-[var(--muted-foreground)] sm:mt-4 sm:text-base sm:leading-[1.7]">
            Jobs, visa and community features already work anywhere in the U.S. Local housing and city
            content grow one city at a time, with the same verified approach. Our trust system includes{' '}
            {ROADMAP.trustSystem}
          </p>
        </div>
      </header>

      {/* ─── Next markets card ─── */}
      <section
        className="mx-auto max-w-7xl px-4 pt-6 pb-12 sm:px-6 sm:pt-8 sm:pb-16 lg:px-8"
        aria-labelledby="nyc-first-heading"
      >
        <h2 id="nyc-first-heading" className="sr-only">
          Where Misaeng is live
        </h2>
        <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] shadow-lg md:grid md:grid-cols-[1.1fr_1fr]">
          <div className="relative aspect-[16/10] w-full min-h-[180px] sm:min-h-[200px] md:aspect-auto md:min-h-[280px]">
            <Image
              src="/img/banner_1.png"
              alt="New York City skyline, where Misaeng is based"
              fill
              className="object-cover object-center"
              sizes="(max-width: 768px) 100vw, 55vw"
              priority={false}
            />
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-black/20 md:to-transparent" />
            <span className="absolute bottom-3 left-3 rounded-full bg-brand px-2.5 py-1 text-xs font-semibold text-white shadow-md sm:bottom-4 sm:left-4 sm:px-3 sm:py-1.5">
              {ROADMAP.launchCity.city} · {ROADMAP.launchCity.year}
            </span>
          </div>
          <div className="flex min-w-0 flex-col justify-center p-4 sm:p-6 md:p-8">
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-brand">
              Next markets
            </p>
            <p className="mt-2 text-sm leading-relaxed text-[var(--muted-foreground)] sm:mt-3 sm:text-base">
              From New York to New Jersey, Connecticut and Rhode Island, then Boston and northern New England,
              the DC area (in progress) and the Southeast. Jobs, visa and community already work wherever you are.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {ROADMAP.nextMarkets.map((city) => (
                <span
                  key={city}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--foreground)] sm:px-3.5 sm:py-2 sm:text-sm"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-brand" aria-hidden />
                  {city}
                </span>
              ))}
            </div>
            <Link
              href="/mobile-app"
              className="mt-6 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 sm:w-auto"
            >
              Download Misaeng
            </Link>
          </div>
        </div>
      </section>

      {/* ─── From one city to many: phases + city bar + product milestones ─── */}
      <section
        className="relative overflow-hidden border-t border-[var(--border)] bg-[var(--surface)] py-14 sm:py-20 lg:py-24"
        aria-labelledby="phases-heading"
      >
        <div
          className="absolute inset-0 bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-[size:3rem_3rem] opacity-30"
          aria-hidden
        />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center sm:text-left">
            <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-brand">
              Future growth
            </p>
            <h2 id="phases-heading" className="mt-2 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl lg:text-4xl">
              What&apos;s live, and what&apos;s next
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--muted-foreground)] sm:text-base">
              The core app is live across the U.S. today. Next, we plan to bring local housing to more cities, partner with more universities, and build deeper career tools. Future items are plans, not promises.
            </p>
          </div>

          {/* Phase timeline: 2026 live, then plans ─── */}
          <div className="mt-10 text-center sm:mt-14 sm:text-left lg:mt-16">
            <div className="flex flex-col gap-0 lg:grid lg:grid-cols-4 lg:gap-8">
              {ROADMAP.cityPhases.map((phase) => (
                <div
                  key={phase.year}
                  className="relative flex flex-col gap-4 pb-12 last:pb-0 sm:gap-6 lg:flex-col lg:gap-4 lg:pb-0"
                >
                  <div className="relative z-10 flex shrink-0 items-center justify-center gap-4 sm:justify-start lg:flex-col lg:items-start lg:gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-brand bg-[var(--background)] text-brand lg:h-16 lg:w-16 lg:border-[3px]">
                      <span className="text-xs font-bold sm:text-sm lg:text-base">{phase.year}</span>
                    </div>
                    <div className="min-w-0 flex-none sm:flex-1 lg:flex-none">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--muted)]">
                        {phase.label}
                      </p>
                      <h3 className="mt-0.5 text-lg font-bold tracking-tight text-[var(--foreground)] sm:text-xl lg:text-2xl">
                        {phase.title}
                      </h3>
                    </div>
                  </div>
                  <p className="mt-0 text-sm leading-[1.65] text-[var(--muted-foreground)] sm:mt-0 lg:mt-2">
                    {phase.description}
                  </p>
                  {'microLine' in phase && phase.microLine && (
                    <p className="mt-2 text-xs font-semibold text-brand">
                      {phase.microLine}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* City expansion + Product milestones: two rows ─── */}
          <div className="mt-14 flex flex-col gap-8 sm:mt-16 lg:gap-10">
            {/* Row 1: City expansion timeline (모바일에서 숨김) */}
            <div className="hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-6 sm:block sm:p-8">
              <p className="text-center text-xs font-semibold uppercase tracking-wider text-[var(--muted)] sm:text-left">
                City expansion timeline
              </p>
              <p className="mt-1 text-center text-sm text-[var(--muted-foreground)] sm:text-left">
                Local housing and city content, one city at a time. Jobs, visa and community work everywhere.
              </p>
              <div className="mt-6 flex flex-col gap-3 sm:mt-8">
                {ROADMAP.cityTimeline.map((row) => {
                  const cities = row.cities
                  const placeholders = 5 - cities.length
                  return (
                    <div
                      key={row.year}
                      className="flex flex-col items-center gap-2 sm:flex-row sm:items-center sm:gap-3 sm:items-start"
                    >
                      <span className="w-full text-center text-xs font-medium text-[var(--foreground)] sm:w-20 sm:text-left sm:text-sm">
                        {row.year}
                      </span>
                      <div className="grid w-full grid-cols-5 gap-1 sm:flex-1">
                        {cities.map((city) => (
                          <span
                            key={city}
                            className="min-w-0 truncate rounded-lg bg-brand px-2 py-2 text-center text-xs font-semibold text-white sm:px-3 sm:text-sm"
                          >
                            {city}
                          </span>
                        ))}
                        {placeholders > 0 &&
                          Array.from({ length: placeholders }).map((_, i) => (
                            <span
                              key={`ph-${i}`}
                              className="rounded-lg bg-[var(--border)] px-2 py-2 text-center text-xs text-[var(--muted-foreground)] sm:px-3 sm:text-sm"
                            >
                              —
                            </span>
                          ))}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Row 2: Product milestones */}
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-6 sm:p-8">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                Product milestones
              </p>
              <p className="mt-1 text-sm text-[var(--muted-foreground)]">
                What&apos;s live today, and what we&apos;re building next.
              </p>
              <div className="mt-6 flex flex-col gap-2 overflow-x-auto sm:mt-8 sm:flex-row sm:flex-wrap sm:gap-3">
                {ROADMAP.productMilestones.map((m) => (
                  <div
                    key={m.label}
                    className="flex min-w-0 shrink-0 items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--background)] px-4 py-3 sm:flex-1 sm:min-w-[140px]"
                  >
                    <span className="text-xs font-bold tabular-nums text-brand sm:text-sm">
                      {m.time}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[var(--foreground)]">
                        {m.label}
                      </p>
                      <p className="truncate text-xs text-[var(--muted-foreground)]">{m.details}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Key metrics at a glance ─── */}
      <section
        className="border-t border-[var(--border)] bg-[var(--background)] pt-10 pb-6 sm:pt-14 sm:pb-8 lg:pt-16 lg:pb-10"
        aria-labelledby="key-numbers-heading"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center sm:text-left">
            <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-brand">
              By the numbers
            </p>
            <h2 id="key-numbers-heading" className="mt-1.5 text-xl font-bold tracking-tight text-[var(--foreground)] sm:text-2xl lg:text-3xl">
              Misaeng at a glance
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-xs leading-relaxed text-[var(--muted-foreground)] sm:mx-0 sm:text-sm">
              What you get in the app today.
              <br className="sm:hidden" />
              Updated as we grow.
            </p>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-2 sm:mt-8 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 lg:gap-5">
            {ROADMAP.kpis.map((item) => (
              <div
                key={item.label}
                className="relative min-w-0 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-3 text-center shadow-sm sm:p-5 sm:text-left"
              >
                <p className="hidden text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)] break-words sm:block">
                  {item.targetLabel}
                </p>
                <p className="mt-0 flex flex-wrap items-baseline justify-center gap-1 text-2xl font-bold tabular-nums tracking-tight text-[var(--foreground)] sm:mt-1.5 sm:justify-start sm:text-3xl lg:text-4xl">
                  {item.value}
                </p>
                <p className="mt-1 text-sm font-semibold text-[var(--foreground)] sm:mt-0.5 sm:text-xs">
                  {item.label}
                </p>
                <p className="mt-0.5 text-xs font-medium text-[var(--muted-foreground)] sm:text-[11px] sm:font-normal">
                  {item.sub}
                </p>
                <div className="absolute bottom-0 left-0 right-0 h-1 bg-[var(--border)]" aria-hidden>
                  <div className="h-full w-full rounded-r-full bg-brand" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── How we grow: 4 pillars (no top border, flows from Key metrics) ─── */}
      <section
        className="bg-[var(--background)] pb-10 pt-8 sm:pb-14 sm:pt-10 lg:pb-16 lg:pt-12"
        aria-labelledby="pillars-heading"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center sm:text-left">
            <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-brand">
              Four pillars
            </p>
            <h2 id="pillars-heading" className="mt-1.5 text-xl font-bold tracking-tight text-[var(--foreground)] sm:text-2xl lg:text-3xl">
              How we grow
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-xs leading-relaxed text-[var(--muted-foreground)] sm:mx-0 sm:text-sm">
              Every feature answers one question:
              <br className="sm:hidden" />
              does it help you build a life in the U.S.?
            </p>
            <p className="mt-2 text-sm font-semibold text-[var(--foreground)] sm:text-base">
              Trust is our foundation.
              <br className="sm:hidden" />
              Community is our engine.
            </p>
          </div>

          {/* Growth loop: hero strip ─── */}
          <div
            className="relative mt-6 overflow-hidden rounded-xl bg-[var(--foreground)] py-4 px-5 sm:mt-8 sm:py-5 sm:px-6"
            aria-hidden
          >
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_50%,rgb(var(--brand-rgb)/0.15),transparent_60%)]" />
            <p className="relative flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-center text-xs font-medium tracking-wide text-white sm:gap-x-2 sm:text-sm">
              {ROADMAP.growthLoop.split(/\s*→\s*/).map((part, i) => (
                <span key={i}>
                  {i > 0 && <span className="text-brand" aria-hidden> → </span>}
                  <span>{part}</span>
                </span>
              ))}
            </p>
          </div>

          {/* 4 pillars: 테이블형 레이아웃 (데스크톱 4열×3행 / 모바일 카드 스택) ─── */}
          <div className="mt-6 sm:mt-8">
            {/* 모바일: 필러별 카드 스택 */}
            <div className="flex flex-col gap-3 lg:hidden">
              {ROADMAP.growthPillars.map((pillar) => (
                <div
                  key={pillar.title}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-4"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand">
                      <PhaseIcon icon={pillar.icon} />
                    </div>
                    <h3 className="text-sm font-bold text-[var(--foreground)]">{pillar.title}</h3>
                  </div>
                  <p className="mt-1.5 text-xs font-medium text-[var(--foreground)]">
                    {pillar.subheadline}
                  </p>
                  <p className="mt-1 text-xs leading-[1.6] text-[var(--muted-foreground)]">
                    {pillar.description}
                  </p>
                  {'microLine' in pillar && pillar.microLine && (
                    <p className="mt-2 text-[11px] font-semibold text-brand">{pillar.microLine}</p>
                  )}
                </div>
              ))}
            </div>

            {/* 데스크톱: 4열 × 3행 테이블 */}
            <div className="hidden overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] lg:block">
              <div className="grid grid-cols-4">
                {/* Row 1: 헤더 (아이콘 + 제목) */}
                {ROADMAP.growthPillars.map((pillar, i) => (
                  <div
                    key={`${pillar.title}-head`}
                    className={`flex flex-col items-center border-b border-[var(--border)] bg-[var(--surface)] px-4 py-4 text-center ${i < 3 ? 'border-r border-[var(--border)]' : ''}`}
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand/10 text-brand">
                      <PhaseIcon icon={pillar.icon} />
                    </div>
                    <h3 className="mt-2 text-sm font-bold tracking-tight text-[var(--foreground)]">
                      {pillar.title}
                    </h3>
                  </div>
                ))}
                {/* Row 2: 서브헤드라인 */}
                {ROADMAP.growthPillars.map((pillar, i) => (
                  <div
                    key={`${pillar.title}-sub`}
                    className={`border-b border-[var(--border)] px-4 py-3 ${i < 3 ? 'border-r border-[var(--border)]' : ''}`}
                  >
                    <p className="text-xs font-medium text-[var(--foreground)]">
                      {pillar.subheadline}
                    </p>
                  </div>
                ))}
                {/* Row 3: 본문 */}
                {ROADMAP.growthPillars.map((pillar, i) => (
                  <div
                    key={`${pillar.title}-body`}
                    className={`px-4 py-3.5 ${i < 3 ? 'border-r border-[var(--border)]' : ''}`}
                  >
                    <p className="text-xs leading-[1.6] text-[var(--muted-foreground)]">
                      {pillar.description}
                    </p>
                    {'microLine' in pillar && pillar.microLine && (
                      <p className="mt-2 text-[11px] font-semibold text-brand">
                        {pillar.microLine}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Building in public: product milestone tracker ─── */}
      <section
        className="relative overflow-hidden border-t border-[var(--border)] bg-[var(--foreground)] py-14 sm:py-20"
        aria-labelledby="milestones-heading"
      >
        <div
          className="absolute inset-0 bg-[radial-gradient(ellipse_70%_60%_at_50%_50%,rgb(var(--brand-rgb)/0.12),transparent_60%)]"
          aria-hidden
        />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2
            id="milestones-heading"
            className="text-center text-2xl font-bold tracking-tight text-white sm:text-3xl lg:text-4xl"
          >
            Building in public
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-center text-sm text-white/70 sm:text-base">
            What&apos;s shipped, and what&apos;s next.
            <br className="sm:hidden" />
            Execution over promises.
          </p>
          <div className="mt-10 grid grid-cols-1 gap-4 sm:mt-14 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
            {ROADMAP.buildingInPublic.map((m) => (
              <div
                key={m.value}
                className="rounded-2xl border border-white/10 bg-white/5 p-6 text-center backdrop-blur-sm sm:p-8 sm:text-left"
              >
                <p className="text-[10px] font-semibold uppercase tracking-wider text-white/60">
                  {m.label}
                </p>
                <p className="mt-2 text-2xl font-bold tabular-nums tracking-tight text-white sm:text-3xl lg:text-4xl">
                  {m.value}
                </p>
                <p className="mt-2 text-sm text-white/80">{m.details}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Final CTA ─── */}
      <section
        className="border-t border-[var(--border)] bg-[var(--surface)] py-14 sm:py-20"
        aria-labelledby="roadmap-cta-heading"
      >
        <div className="mx-auto max-w-3xl px-4 text-left sm:px-6 sm:text-center lg:px-8">
          <h2
            id="roadmap-cta-heading"
            className="text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl"
          >
            Get Misaeng on your phone
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[var(--muted-foreground)] sm:text-base">
            Internship alerts, visa updates, housing and a community that speaks your language —
            free on iOS and Android.
          </p>
          <div className="mt-8 flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-center">
            <Link
              href="/mobile-app"
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-brand px-8 py-3 text-sm font-semibold text-white shadow-lg shadow-brand/25 transition hover:bg-brand-hover hover:shadow-brand/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 sm:w-auto"
            >
              Download Misaeng
              <span aria-hidden>→</span>
            </Link>
            <Link
              href="/contact"
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] px-8 py-3 text-sm font-semibold text-[var(--foreground)] transition hover:bg-[var(--surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 sm:w-auto"
            >
              Partner Inquiry
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
