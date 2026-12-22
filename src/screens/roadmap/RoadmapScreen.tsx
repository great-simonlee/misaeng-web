import Link from 'next/link'
import { AppStoreBadge, GooglePlayBadge } from '@components/StoreBadges'
import { MISAENG_APP_STORE_URL, MISAENG_PLAY_STORE_URL } from '@widgets/nyc/MisaengStoreButtons'

/**
 * 로드맵 페이지 (misaeng.com/roadmap) — 2026-12-21 리디자인
 * - Hero → 동부 확장 지도(타일맵) + 4단계 카드 → 지금 되는 것 → 제품 계획 → CTA
 * - 확장 순서(오너 확정): 뉴욕 → NJ·CT·RI / 보스턴·NH·ME / DC·VA·MD / NC·SC·GA·FL
 * - 날짜·연도 없이 상태만 표기 (오너 지정 4개 지역 외 다른 도시 언급 금지).
 */

type Status = 'live' | 'in-progress' | 'next' | 'planned'

type Phase = {
  n: 1 | 2 | 3 | 4
  region: string
  states: readonly string[]
  status: Status
  statusLabel: string
  body: string
}

const PHASES: readonly Phase[] = [
  {
    n: 1,
    region: 'New York & neighboring states',
    states: ['New York', 'New Jersey', 'Connecticut', 'Rhode Island'],
    status: 'live',
    statusLabel: 'Live in New York',
    body: 'Where Misaeng started. Housing with New York–licensed agents is live today, and local content is expanding into New Jersey, Connecticut and Rhode Island.',
  },
  {
    n: 2,
    region: 'Boston & northern New England',
    states: ['Massachusetts', 'New Hampshire', 'Maine'],
    status: 'next',
    statusLabel: 'Next',
    body: 'Boston’s campuses, then up the coast through New Hampshire and Maine.',
  },
  {
    n: 3,
    region: 'Washington DC area',
    states: ['Washington DC', 'Virginia', 'Maryland'],
    status: 'in-progress',
    statusLabel: 'In progress',
    body: 'Local housing, roommates and city content for the capital region are being built now.',
  },
  {
    n: 4,
    region: 'The Southeast',
    states: ['North Carolina', 'South Carolina', 'Georgia', 'Florida'],
    status: 'planned',
    statusLabel: 'Planned',
    body: 'From the Research Triangle down to Florida — the same verified approach, one city at a time.',
  },
]

/* ─── Tile map: [code, col, row, phase | 0 (shape only)] ─── */
const TILES: readonly [string, number, number, 0 | 1 | 2 | 3 | 4][] = [
  ['ME', 4, 0, 2],
  ['VT', 3, 1, 0],
  ['NH', 4, 1, 2],
  ['NY', 2, 2, 1],
  ['MA', 3, 2, 2],
  ['PA', 1, 3, 0],
  ['NJ', 2, 3, 1],
  ['CT', 3, 3, 1],
  ['RI', 4, 3, 1],
  ['WV', 0, 4, 0],
  ['VA', 1, 4, 3],
  ['MD', 2, 4, 3],
  ['DE', 3, 4, 0],
  ['TN', 0, 5, 0],
  ['NC', 1, 5, 4],
  ['DC', 2, 5, 3],
  ['GA', 0, 6, 4],
  ['SC', 1, 6, 4],
  ['FL', 1, 7, 4],
]

/** 단계별 타일 색 (브랜드 농도로 순서 표현) */
const PHASE_TILE: Record<0 | 1 | 2 | 3 | 4, string> = {
  1: 'bg-brand text-white shadow-[0_10px_24px_-10px_rgb(var(--brand-rgb)/0.7)]',
  2: 'bg-brand/60 text-white',
  3: 'bg-brand/35 text-[var(--foreground)] ring-2 ring-brand ring-offset-2 ring-offset-[var(--surface-elevated)]',
  4: 'border border-brand/40 bg-brand/10 text-brand',
  0: 'border border-[var(--border)] bg-[var(--surface)] text-[var(--muted-foreground)] opacity-60',
}

/** 범례·카드 번호에 쓰는 작은 색 견본 */
const PHASE_SWATCH: Record<1 | 2 | 3 | 4, string> = {
  1: 'bg-brand',
  2: 'bg-brand/60',
  3: 'bg-brand/35 ring-2 ring-brand ring-offset-1 ring-offset-[var(--surface-elevated)]',
  4: 'border border-brand/40 bg-brand/10',
}

function StatusBadge({ status, label }: { status: Status; label: string }) {
  const base = 'inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold'
  switch (status) {
    case 'live':
      return (
        <span className={`${base} bg-emerald-500/10 text-emerald-600 dark:text-emerald-400`}>
          <span className='relative flex h-1.5 w-1.5' aria-hidden>
            <span className='absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-60' />
            <span className='relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500' />
          </span>
          {label}
        </span>
      )
    case 'in-progress':
      return (
        <span className={`${base} bg-brand text-white`}>
          <span className='h-1.5 w-1.5 animate-pulse rounded-full bg-white' aria-hidden />
          {label}
        </span>
      )
    case 'next':
      return <span className={`${base} border border-brand/50 text-brand`}>{label}</span>
    default:
      return (
        <span className={`${base} border border-dashed border-[var(--border)] text-[var(--muted-foreground)]`}>
          {label}
        </span>
      )
  }
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <span className='inline-block text-[10px] font-semibold uppercase tracking-[0.28em] text-brand'>{children}</span>
  )
}

const MAP_LABEL =
  'Misaeng East Coast expansion map. Phase 1: New York, live, expanding to New Jersey, Connecticut and Rhode Island. ' +
  'Phase 2, next: Massachusetts (Boston), New Hampshire and Maine. ' +
  'Phase 3, in progress: Washington DC, Virginia and Maryland. ' +
  'Phase 4, planned: North Carolina, South Carolina, Georgia and Florida.'

function EastCoastMap() {
  return (
    <div className='rounded-3xl border border-[var(--border)] bg-[var(--surface-elevated)] p-5 shadow-[0_30px_60px_-28px_rgba(15,23,42,0.35)] sm:p-7'>
      <div className='flex items-center justify-between gap-3'>
        <p className='text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]'>East Coast</p>
        <span className='text-[10px] font-medium uppercase tracking-wider text-[var(--muted-foreground)]'>
          Local housing &amp; city content
        </span>
      </div>

      <div
        role='img'
        aria-label={MAP_LABEL}
        className='mx-auto mt-5 grid w-full max-w-[300px] grid-cols-5 gap-1.5 sm:max-w-[340px] sm:gap-2'
      >
        {TILES.map(([code, col, row, phase]) => (
          <div
            key={code}
            aria-hidden
            style={{ gridColumn: col + 1, gridRow: row + 1 }}
            className={`relative flex aspect-square items-center justify-center rounded-xl text-[11px] font-bold tracking-wide sm:rounded-2xl sm:text-xs ${PHASE_TILE[phase]}`}
          >
            {code}
            {code === 'NY' && (
              <span className='absolute -top-1 -right-1 flex h-3 w-3'>
                <span className='absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70' />
                <span className='relative inline-flex h-3 w-3 rounded-full border-2 border-[var(--surface-elevated)] bg-emerald-500' />
              </span>
            )}
          </div>
        ))}
      </div>

      <ul className='mt-6 grid grid-cols-2 gap-x-3 gap-y-2.5 border-t border-[var(--border)] pt-4 text-xs text-[var(--muted-foreground)]'>
        {PHASES.map((p) => (
          <li key={p.n} className='flex items-center gap-2'>
            <span className={`h-3.5 w-3.5 shrink-0 rounded-[5px] ${PHASE_SWATCH[p.n]}`} aria-hidden />
            <span>
              <span className='font-semibold text-[var(--foreground)]'>{p.n}</span> · {p.status === 'live' ? 'Live' : p.statusLabel}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function PhaseCard({ phase }: { phase: Phase }) {
  const highlight = phase.status === 'live' || phase.status === 'in-progress'
  return (
    <li
      className={`relative rounded-2xl border bg-[var(--surface-elevated)] p-5 transition hover:-translate-y-0.5 hover:shadow-[0_16px_40px_-20px_rgba(15,23,42,0.3)] ${
        highlight ? 'border-brand/40' : 'border-[var(--border)]'
      }`}
    >
      <div className='flex items-center justify-between gap-3'>
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold tabular-nums ${
            phase.n === 1
              ? 'bg-brand text-white'
              : phase.n === 2
                ? 'bg-brand/60 text-white'
                : phase.n === 3
                  ? 'bg-brand/35 text-[var(--foreground)]'
                  : 'border border-brand/40 bg-brand/10 text-brand'
          }`}
          aria-hidden
        >
          {String(phase.n).padStart(2, '0')}
        </span>
        <StatusBadge status={phase.status} label={phase.statusLabel} />
      </div>
      <h3 className='mt-4 text-base font-bold leading-snug text-[var(--foreground)] sm:text-lg'>
        <span className='sr-only'>Phase {phase.n}: </span>
        {phase.region}
      </h3>
      <p className='mt-2 text-sm leading-relaxed text-[var(--muted-foreground)]'>{phase.body}</p>
      <ul className='mt-3 flex flex-wrap gap-1.5' aria-label='States'>
        {phase.states.map((s, i) => (
          <li
            key={s}
            className={
              phase.n === 1 && i === 0
                ? 'rounded-full bg-[var(--foreground)] px-2.5 py-1 text-[11px] font-semibold text-[var(--background)]'
                : 'rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--foreground)]'
            }
          >
            {s}
          </li>
        ))}
        {phase.n === 1 && (
          <li className='px-1 py-1 text-[11px] font-medium text-[var(--muted-foreground)]'>NJ · CT · RI expanding</li>
        )}
      </ul>
    </li>
  )
}

/* ─── 지금 앱에서 되는 것 ─── */
const LIVE_FEATURES = [
  {
    title: 'Community in 7 languages',
    body: 'Seven communities — Korean, Vietnamese, Chinese, Taiwanese, Japanese, Thai and Global — with tap-to-translate.',
    where: 'Nationwide',
  },
  {
    title: 'Daily job postings & alerts',
    body: 'Internship, new-grad and experienced roles collected every day and summarized in your language.',
    where: 'Nationwide',
  },
  {
    title: 'Internship tracker',
    body: 'Follow a program and get a reminder before applications open.',
    where: 'Nationwide',
  },
  {
    title: 'Visa news & Visa Bulletin',
    body: 'USCIS news digests and the monthly Visa Bulletin, explained in plain language.',
    where: 'Nationwide',
  },
  {
    title: 'Sponsorship data',
    body: 'H-1B, PERM and prevailing-wage history by company from U.S. Department of Labor data.',
    where: 'Premium',
  },
  {
    title: 'Coffee chats',
    body: 'Talk with verified members already working at the company you want.',
    where: 'Nationwide',
  },
  {
    title: 'Housing with licensed agents',
    body: 'Tour and lease with New York–licensed agents.',
    where: 'New York',
  },
  {
    title: 'Roommates & sublets',
    body: 'Find a roommate or a short-term sublet from people in your community.',
    where: 'Local',
  },
  {
    title: 'Marketplace',
    body: 'Buy and sell furniture and everyday things with neighbors.',
    where: 'Local',
  },
] as const

const LANGUAGES = ['English', '한국어', 'Tiếng Việt', '简体中文', '繁體中文', '日本語', 'ไทย'] as const

const PLANS = [
  {
    title: 'More campuses',
    body: 'University partnerships, so international students find Misaeng in their first week on campus — not their last semester.',
  },
  {
    title: 'Deeper career tools',
    body: 'More help on the way from a first internship to a full-time offer and a long-term future in the U.S.',
  },
  {
    title: 'Every city on the map',
    body: 'Local housing, roommates and city content for each region above, in the order shown.',
  },
] as const

export function RoadmapScreen() {
  return (
    <div className='min-h-screen min-w-0 overflow-x-hidden bg-[var(--background)]'>
      {/* ─── Hero ─── */}
      <header className='relative overflow-hidden bg-[var(--background)]'>
        <div
          aria-hidden
          className='pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_70%_at_80%_0%,rgb(var(--brand-rgb)/0.12),transparent_70%)]'
        />
        <div className='relative mx-auto max-w-7xl px-4 pt-12 pb-10 sm:px-6 sm:pt-16 sm:pb-14 lg:px-8 lg:pt-20'>
          <div className='max-w-3xl'>
            <Eyebrow>Roadmap</Eyebrow>
            <h1 className='mt-3 text-3xl font-bold tracking-tight text-[var(--foreground)] sm:mt-4 sm:text-5xl lg:text-[3.5rem] lg:leading-[1.08]'>
              Built in New York.
              <br />
              <span className='text-brand'>Growing along the East Coast.</span>
            </h1>
            <p className='mt-4 max-w-2xl text-base leading-relaxed text-[var(--muted-foreground)] sm:mt-5 sm:text-lg'>
              Jobs, visa info and the community already work anywhere in the U.S. City by city, we add what only
              works locally: housing, roommates and city content.
            </p>
          </div>

          <dl className='mt-8 grid max-w-3xl grid-cols-2 gap-3 sm:mt-10 sm:grid-cols-4'>
            {[
              ['Nationwide', 'Jobs · visa · community'],
              ['New York', 'Housing live'],
              ['7', 'App languages'],
              ['iOS · Android', 'Free on both'],
            ].map(([value, label]) => (
              <div key={label} className='rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] px-4 py-3'>
                <dt className='text-[11px] font-medium text-[var(--muted-foreground)]'>{label}</dt>
                <dd className='mt-0.5 text-base font-bold tracking-tight text-[var(--foreground)] sm:text-lg'>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </header>

      {/* ─── Expansion ─── */}
      <section
        id='expansion'
        className='border-t border-[var(--border)] bg-[var(--surface)] py-14 sm:py-20 md:py-24'
        aria-labelledby='expansion-heading'
      >
        <div className='mx-auto max-w-7xl px-4 sm:px-6 lg:px-8'>
          <div className='max-w-3xl'>
            <Eyebrow>U.S. expansion</Eyebrow>
            <h2
              id='expansion-heading'
              className='mt-3 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:mt-4 sm:text-4xl md:text-[2.75rem] md:leading-[1.15]'
            >
              New York first.
              <br />
              <span className='text-brand'>Then up and down the coast.</span>
            </h2>
            <p className='mt-3 text-sm leading-relaxed text-[var(--muted-foreground)] sm:mt-4 sm:text-lg'>
              Four regions, in this order. Each one gets the same trust system we use in New York: verified members,
              licensed agents for housing, and clear rules with reporting and blocking.
            </p>
          </div>

          <div className='mt-10 grid items-start gap-6 sm:mt-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10'>
            <div className='lg:sticky lg:top-24'>
              <EastCoastMap />
            </div>
            <ol className='grid gap-4 sm:grid-cols-2' aria-label='Expansion phases'>
              {PHASES.map((p) => (
                <PhaseCard key={p.n} phase={p} />
              ))}
              <li className='rounded-2xl border border-dashed border-brand/40 bg-brand/[0.05] p-5 sm:col-span-2'>
                <p className='text-sm font-bold text-[var(--foreground)]'>Not on the map yet? You can still use Misaeng.</p>
                <p className='mt-1.5 text-sm leading-relaxed text-[var(--muted-foreground)]'>
                  Job postings and alerts, the internship tracker, visa news and the community work in every state.
                  The map shows where local housing, roommates and city content are coming.
                </p>
              </li>
            </ol>
          </div>
        </div>
      </section>

      {/* ─── Live today ─── */}
      <section
        id='live'
        className='border-t border-[var(--border)] bg-[var(--background)] py-14 sm:py-20 md:py-24'
        aria-labelledby='live-heading'
      >
        <div className='mx-auto max-w-7xl px-4 sm:px-6 lg:px-8'>
          <div className='grid gap-6 lg:grid-cols-12 lg:gap-16'>
            <div className='lg:col-span-4'>
              <Eyebrow>Live today</Eyebrow>
              <h2
                id='live-heading'
                className='mt-3 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:mt-4 sm:text-4xl md:leading-[1.15]'
              >
                Already in the app.
              </h2>
              <p className='mt-3 text-sm leading-relaxed text-[var(--muted-foreground)] sm:mt-4 sm:text-lg'>
                One app for community, careers, visa and housing — free on iOS and Android.
              </p>
              <div className='mt-5 flex flex-wrap gap-1.5'>
                {LANGUAGES.map((lang) => (
                  <span
                    key={lang}
                    className='rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--foreground)]'
                  >
                    {lang}
                  </span>
                ))}
              </div>
            </div>
            <ul className='grid gap-3 sm:grid-cols-2 lg:col-span-8 xl:grid-cols-3'>
              {LIVE_FEATURES.map((f) => (
                <li
                  key={f.title}
                  className='rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-4 transition hover:border-brand/40'
                >
                  <div className='flex items-start justify-between gap-2'>
                    <h3 className='flex items-center gap-2 text-sm font-bold text-[var(--foreground)] sm:text-base'>
                      <span className='flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand/15 text-[11px] font-bold text-brand' aria-hidden>
                        ✓
                      </span>
                      {f.title}
                    </h3>
                  </div>
                  <p className='mt-1.5 text-sm leading-relaxed text-[var(--muted-foreground)]'>{f.body}</p>
                  <p
                    className={`mt-3 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                      f.where === 'Premium'
                        ? 'bg-brand/10 text-brand'
                        : 'bg-[var(--surface)] text-[var(--muted-foreground)]'
                    }`}
                  >
                    {f.where}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ─── Product plans ─── */}
      <section
        id='next'
        className='border-t border-[var(--border)] bg-[var(--surface)] py-14 sm:py-20'
        aria-labelledby='next-heading'
      >
        <div className='mx-auto max-w-7xl px-4 sm:px-6 lg:px-8'>
          <div className='max-w-3xl'>
            <Eyebrow>What&apos;s next</Eyebrow>
            <h2
              id='next-heading'
              className='mt-3 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:mt-4 sm:text-4xl md:leading-[1.15]'
            >
              Where the product goes from here.
            </h2>
            <p className='mt-3 text-sm leading-relaxed text-[var(--muted-foreground)] sm:mt-4 sm:text-lg'>
              These are plans, not launches. We&apos;ll mark them live when they ship.
            </p>
          </div>
          <ul className='mt-8 grid gap-4 sm:mt-10 md:grid-cols-3'>
            {PLANS.map((p) => (
              <li
                key={p.title}
                className='rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-elevated)] p-5 sm:p-6'
              >
                <span className='inline-flex rounded-full border border-dashed border-[var(--border)] px-2.5 py-1 text-[11px] font-semibold text-[var(--muted-foreground)]'>
                  Planned
                </span>
                <h3 className='mt-3 text-lg font-bold text-[var(--foreground)]'>{p.title}</h3>
                <p className='mt-1.5 text-sm leading-relaxed text-[var(--muted-foreground)]'>{p.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ─── Final CTA ─── */}
      <section
        className='relative overflow-hidden bg-[var(--foreground)] py-14 sm:py-20'
        aria-labelledby='roadmap-cta-heading'
      >
        <div
          aria-hidden
          className='absolute inset-0 bg-[radial-gradient(ellipse_70%_90%_at_50%_120%,rgb(var(--brand-rgb)/0.35),transparent)]'
        />
        <div className='relative mx-auto max-w-3xl px-4 text-center sm:px-6'>
          <h2 id='roadmap-cta-heading' className='text-2xl font-bold tracking-tight text-white sm:text-4xl'>
            Come along for the ride.
          </h2>
          <p className='mt-3 text-sm text-white/80 sm:text-lg'>
            Get Misaeng free on iOS and Android — or partner with us to bring it to your campus or city.
          </p>
          <div className='mt-7 flex flex-wrap items-center justify-center gap-3'>
            <AppStoreBadge href={MISAENG_APP_STORE_URL} label='Download Misaeng on the App Store' />
            <GooglePlayBadge href={MISAENG_PLAY_STORE_URL} label='Get Misaeng on Google Play' />
          </div>
          <Link
            href='/contact'
            className='mt-5 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-white/25 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10'
          >
            Partner Inquiry <span aria-hidden>→</span>
          </Link>
        </div>
      </section>
    </div>
  )
}
