import Image from 'next/image'
import Link from 'next/link'

/** Text with **keywords** marked by a soft brand highlight. */
function Hl({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*)/).map((part, i) =>
        part.startsWith('**') ? (
          <mark key={i} className="bg-[linear-gradient(transparent_58%,rgb(var(--brand-rgb)/0.22)_58%)] bg-transparent font-medium text-[var(--foreground)]">
            {part.slice(2, -2)}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  )
}

const EXPANSION = [
  {
    n: 1,
    region: 'New York',
    states: 'NY · NJ · CT · RI',
    status: 'In progress',
    image: '/img/cities/nyc.jpg',
    alt: 'New York City',
    description:
      'Where Misaeng started. Housing with New York–licensed agents is live, and local content is expanding into New Jersey, Connecticut and Rhode Island.',
  },
  {
    n: 1,
    region: 'Boston',
    states: 'MA · NH · ME',
    status: 'In progress',
    image: '/img/cities/boston.jpg',
    alt: 'Old State House in downtown Boston',
    position: 'object-[center_70%]',
    description: 'Boston and its campuses next, then up through New Hampshire and Maine.',
  },
  {
    n: 1,
    region: 'Washington DC',
    states: 'DC · VA · MD',
    status: 'In progress',
    image: '/img/cities/dc.jpg',
    alt: 'U.S. Capitol at dusk, Washington DC',
    position: 'object-top translate-y-[12%] [mask-image:linear-gradient(to_bottom,transparent,black_14%)]',
    shiftDown: true,
    description: 'Then the DC area, bringing housing and city content to students in DC, Virginia and Maryland.',
  },
  {
    n: 2,
    region: 'The Southeast',
    states: 'NC · SC · GA · FL',
    status: 'Next',
    image: '/img/cities/miami-ocean-drive.jpg',
    alt: 'Breakwater Hotel on Ocean Drive, Miami Beach',
    position: 'object-[72%_center]',
    description: 'Then down the coast to North Carolina, South Carolina, Georgia and Florida.',
    // Phones show the Southeast as three city cards (owner 12-22)
    cities: [
      { region: 'Charlotte', states: 'NC · SC', image: '/img/cities/charlotte-tryon.jpg', alt: '550 South Tryon and Bank of America Stadium, Charlotte' },
      { region: 'Atlanta', states: 'GA', image: '/img/cities/atlanta-capitol.jpg', alt: 'Georgia State Capitol, Atlanta' },
      { region: 'Miami', states: 'FL', image: '/img/cities/miami-ocean-drive.jpg', alt: 'Breakwater Hotel on Ocean Drive, Miami Beach', position: 'object-[72%_center]' },
    ],
  },
] as const

/** 3-year plan (owner 12-21: Roadmap = company direction). Plans only — no numeric targets until the owner gives them. */
const PLAN = [
  {
    year: '2027',
    title: 'Build the East Coast base',
    image: '/img/roadmap/plan-2027.jpg',
    alt: 'Brick university buildings around a green lawn',
    items: [
      ['Grow wide', 'New York region established; **Boston, Massachusetts, New Hampshire and Maine** launched, with campus partnerships at more universities'],
      ['Grow deep', '**Smarter job matching** and alerts, and Premium visa and salary data for every member who wants it'],
      ['Business', 'Grow **Premium subscriptions** and the licensed-agent network'],
    ],
  },
  {
    year: '2028',
    title: 'Grow with employers',
    image: '/img/roadmap/plan-2028.jpg',
    alt: 'Diverse team working together around a laptop',
    items: [
      ['Grow wide', '**Washington DC, Virginia and Maryland** launched, reaching more students and young professionals'],
      ['Grow deep', 'Deeper career tools: **more verified mentors** and interview prep'],
      ['Business', 'Partnerships with **employers hiring international talent**'],
    ],
  },
  {
    year: '2029',
    title: 'Every campus on the East Coast',
    image: '/img/roadmap/plan-2029.jpg',
    alt: 'Graduates in caps at a commencement ceremony',
    items: [
      ['Grow wide', '**North Carolina, South Carolina, Georgia and Florida** launched: every campus on the East Coast'],
      ['Grow deep', 'One app from **first semester to full-time offer and visa**'],
      ['Business', 'The **go-to platform** for international students across the U.S.'],
    ],
  },
] as const

/** How Misaeng grows: wide = the same app for more students and schools; deep = a better app for each member. */
const GROWTH = [
  {
    key: 'wide',
    label: 'Grow wide',
    title: 'From New York campuses to the whole East Coast',
    body: 'Today Misaeng serves students in **New York** in 7 language communities. We take the same app to more regions, campuses and people.',
    points: [
      ['Regions', 'New York → Boston and New England → the DC area → the Southeast'],
      ['Campuses', 'Partnerships with international student offices and student clubs at every new campus'],
      ['Communities', 'Korean, Vietnamese, Chinese, Taiwanese, Japanese, Thai and Global communities in every region, and new languages as students arrive'],
      ['People', 'From students to young professionals, and the parents who support them'],
    ],
  },
  {
    key: 'deep',
    label: 'Grow deep',
    title: 'From information to real outcomes',
    body: 'Today members get **job postings, visa news and community answers**. Next, Misaeng helps each member get the offer, the visa and the home.',
    points: [
      ['Jobs', 'From daily postings in 7 languages to matches by school, major and visa status'],
      ['Visa', 'From USCIS news and DOL data to company-by-company H-1B, green-card and salary insights'],
      ['People', 'From coffee chats to more verified mentors at more companies, and interview prep'],
      ['Housing', 'From New York licensed-agent rentals to the same verified housing in every new region'],
    ],
  },
] as const

/**
 * Target KPIs per year. DRAFT numbers (12-21) — confirm with the owner before deploying.
 * Edit here only; the table below reads this.
 */
const KPI_YEARS = ['2027', '2028', '2029'] as const
const KPIS = [
  { label: 'Revenue', unit: 'Target', values: ['$250K', '$750K', '$1.8M'] },
  { label: 'Revenue growth', unit: 'Year over year', values: ['—', '3x', '2.4x'] },
  { label: 'Members', unit: 'Total sign-ups', values: ['5K', '15K', '40K'] },
  { label: 'Premium subscribers', unit: 'Paying', values: ['150', '600', '2K'] },
  { label: 'Partner campuses', unit: 'Universities & student orgs', values: ['5', '15', '30'] },
  { label: 'Regions', unit: 'Live', values: ['2', '3', '4'] },
] as const

/** The phase Misaeng is in now (highlighted card). */
const CURRENT_PHASE = 1

const STATUS_STYLE: Record<(typeof EXPANSION)[number]['status'], string> = {
  'In progress': 'inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-2.5 py-1 text-xs font-bold text-white',
  Next: 'inline-flex items-center gap-1.5 rounded-full border border-white/70 bg-black/30 px-2.5 py-1 text-xs font-bold text-white backdrop-blur-sm',
}

type PhaseCardData = {
  n: number
  region: string
  states: string
  status: (typeof EXPANSION)[number]['status']
  image?: string
  alt?: string
  position?: string
  shiftDown?: boolean
}

function PhaseCard({ phase, className }: { phase: PhaseCardData; className: string }) {
  return (
    <li
      className={`${className} flex-col overflow-hidden rounded-2xl border bg-[var(--surface-elevated)] shadow-lg ${
        phase.n === CURRENT_PHASE ? 'border-brand/60 ring-2 ring-brand/20' : 'border-[var(--border)]'
      }`}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden sm:aspect-[5/4.4]">
        {phase.shiftDown && phase.image && (
          <Image src={phase.image} alt="" aria-hidden fill className="scale-125 object-cover object-top blur-2xl" sizes="25vw" />
        )}
        {phase.image ? (
          <Image
            src={phase.image}
            alt={phase.alt || phase.region}
            fill
            className={`object-cover ${phase.position || 'object-center'}`}
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
          />
        ) : (
          <div aria-hidden className="absolute inset-0 bg-[linear-gradient(160deg,#ffb35c_0%,#f64310_45%,#7c1d3a_100%)]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/10" aria-hidden />
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
          <span className="rounded-full bg-white/90 px-2.5 py-1 text-xs font-bold text-[var(--foreground)]">Phase {phase.n}</span>
          <span className={STATUS_STYLE[phase.status]}>
            {phase.status === 'In progress' && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" aria-hidden />}
            {phase.status}
          </span>
        </div>
        <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
          <h3 className="text-xl font-bold tracking-tight text-white">{phase.region}</h3>
          <p className="mt-1 text-sm font-semibold text-white/85">{phase.states}</p>
        </div>
      </div>
    </li>
  )
}

export function RoadmapScreen() {
  return (
    <div className="min-h-screen min-w-0 overflow-x-hidden bg-[var(--background)]">
      {/* ─── East Coast expansion: one photo card per phase ─── */}
      <section
        className="relative overflow-hidden bg-[var(--background)] pt-8 pb-10 sm:pt-8 sm:pb-12 lg:pt-10 lg:pb-14"
        aria-labelledby="phases-heading"
      >
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center sm:text-left">
            <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[var(--muted)]">
              Roadmap
            </p>
            <h1 id="phases-heading" className="mt-3 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-4xl lg:text-[2.75rem] lg:leading-[1.15]">
              From New York, along the East Coast
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-[1.65] text-[var(--muted-foreground)] sm:mt-4 sm:text-base sm:leading-[1.7]">
              Jobs, visa and community already work anywhere in the U.S. Region by region, we add what only works locally: housing with licensed agents, roommates and city content.
            </p>
          </div>

          <ol className="mt-10 grid gap-5 sm:mt-12 sm:grid-cols-2 lg:grid-cols-4">
            {EXPANSION.map((phase) =>
              'cities' in phase ? (
                [
                  <PhaseCard key={phase.region} phase={phase} className="hidden sm:flex" />,
                  ...phase.cities.map((city) => (
                    <PhaseCard
                      key={city.region}
                      phase={{ n: phase.n, status: phase.status, ...city }}
                      className="flex sm:hidden"
                    />
                  )),
                ]
              ) : (
                <PhaseCard key={phase.region} phase={phase} className="flex" />
              )
            )}
          </ol>
        </div>
      </section>

      {/* ─── 3-year plan ─── */}
      {/* ─── Growth direction: wide and deep ─── */}
      <section
        className="border-t border-[var(--border)] bg-[var(--surface)] py-10 sm:py-12 lg:py-14"
        aria-labelledby="growth-heading"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center sm:text-left">
            <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[var(--muted)]">
              Growth direction
            </p>
            <h2 id="growth-heading" className="mt-3 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl lg:text-4xl">
              Growing wide and deep
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-[1.65] text-[var(--muted-foreground)] sm:mt-4 sm:text-base sm:leading-[1.7]">
              Misaeng grows in two directions: <Hl text="**wide**" />, the same service for more students and schools,
              and <Hl text="**deep**" />, a better service for every member.
            </p>
          </div>

          <div className="mt-8 grid gap-5 sm:mt-10 md:grid-cols-2">
            {GROWTH.map((g) => (
              <div
                key={g.key}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-6 shadow-lg sm:p-7"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand/10 text-brand" aria-hidden>
                    {g.key === 'wide' ? (
                      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3 12h18M3 12l4-4M3 12l4 4M21 12l-4-4M21 12l-4 4" />
                      </svg>
                    ) : (
                      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v18M12 21l-4-4M12 21l4-4M6 7h12M8 11h8" />
                      </svg>
                    )}
                  </span>
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-brand">{g.label}</p>
                    <h3 className="text-lg font-bold tracking-tight text-[var(--foreground)] sm:text-xl">{g.title}</h3>
                  </div>
                </div>
                <p className="mt-4 text-sm leading-relaxed text-[var(--muted-foreground)] sm:text-base">
                  <Hl text={g.body} />
                </p>
                <ul className="mt-5 space-y-3 border-t border-[var(--border)] pt-5">
                  {g.points.map(([label, text]) => (
                    <li key={label} className="flex items-start gap-3 text-sm leading-relaxed">
                      <span className="mt-0.5 w-24 shrink-0 text-xs font-semibold uppercase tracking-wider text-brand">
                        {label}
                      </span>
                      <span className="text-[var(--foreground)]">{text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

        </div>
      </section>

      {/* ─── 3-year plan ─── */}
      <section className="bg-[var(--background)] py-10 sm:py-12 lg:py-14" aria-labelledby="plan-heading">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center sm:text-left">
            <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[var(--muted)]">
              3-year plan
            </p>
            <h2 id="plan-heading" className="mt-3 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl lg:text-4xl">
              2027 to 2029
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-[1.65] text-[var(--muted-foreground)] sm:mt-4 sm:text-base sm:leading-[1.7]">
              What we plan to do each year. These are plans, and we will update them as we go.
            </p>
          </div>

          <ol className="mt-8 grid gap-5 sm:mt-10 lg:grid-cols-3 lg:grid-rows-[auto_auto_auto_auto] lg:gap-y-0">
            {PLAN.map((year) => (
              <li
                key={year.year}
                className="mb-5 flex flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] shadow-lg lg:row-span-4 lg:mb-0 lg:grid lg:grid-rows-subgrid"
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden">
                  <Image
                    src={year.image}
                    alt={year.alt}
                    fill
                    className="object-cover object-center"
                    sizes="(max-width: 1024px) 100vw, 33vw"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/10" aria-hidden />
                  <div className="absolute inset-x-0 bottom-0 p-5">
                    <p className="text-4xl font-bold tracking-tight text-white">{year.year}</p>
                    <h3 className="mt-1 text-lg font-semibold text-white/90">{year.title}</h3>
                  </div>
                </div>
                {year.items.map(([label, text], i) => (
                  <div key={label} className={`mx-5 py-4 ${i > 0 ? 'border-t border-[var(--border)]' : ''}`}>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-brand">{label}</p>
                    <p className="mt-1 text-sm leading-relaxed text-[var(--muted-foreground)]">
                      <Hl text={text} />
                    </p>
                  </div>
                ))}
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ─── Target KPIs ─── */}
      <section
        className="border-t border-[var(--border)] bg-[var(--surface)] py-10 sm:py-12 lg:py-14"
        aria-labelledby="kpi-heading"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center sm:text-left">
            <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[var(--muted)]">
              Target KPIs
            </p>
            <h2 id="kpi-heading" className="mt-3 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl lg:text-4xl">
              Our goals, year by year
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-[1.65] text-[var(--muted-foreground)] sm:mt-4 sm:text-base sm:leading-[1.7]">
              Targets, not results. We will update them as we grow.
            </p>
          </div>

          {/* Revenue headline cards */}
          <ol className="mt-8 grid gap-5 sm:mt-10 sm:grid-cols-3">
            {KPI_YEARS.map((year, i) => (
              <li
                key={year}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-6 shadow-lg"
              >
                <p className="text-sm font-semibold text-[var(--muted-foreground)]">{year} revenue target</p>
                <p className="mt-2 text-4xl font-bold tracking-tight text-[var(--foreground)] sm:text-5xl">
                  {KPIS[0].values[i]}
                </p>
                <p className="mt-2 text-sm font-semibold text-brand">
                  {KPIS[1].values[i] === '—' ? 'Base year' : `${KPIS[1].values[i]} year over year`}
                </p>
              </li>
            ))}
          </ol>

          {/* Full KPI table */}
          <div className="mt-5 overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] shadow-lg">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border)]">
                  <th scope="col" className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--muted)]">
                    KPI
                  </th>
                  {KPI_YEARS.map((year) => (
                    <th key={year} scope="col" className="px-5 py-4 text-right text-base font-bold text-[var(--foreground)]">
                      {year}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {KPIS.slice(2).map((kpi) => (
                  <tr key={kpi.label}>
                    <th scope="row" className="px-5 py-4 font-normal">
                      <span className="block font-semibold text-[var(--foreground)]">{kpi.label}</span>
                      <span className="block text-xs text-[var(--muted-foreground)]">{kpi.unit}</span>
                    </th>
                    {kpi.values.map((v, i) => (
                      <td key={i} className="px-5 py-4 text-right text-base font-semibold tabular-nums text-[var(--foreground)]">
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* ─── Closing: photo banner ─── */}
      <section className="bg-[var(--surface)] pb-10 sm:pb-12 lg:pb-14" aria-labelledby="roadmap-cta-heading">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {/* Photo options (owner 12-21): A = /img/roadmap/cta-option-a.jpg (four grads, columned building), B = cta-option-b.jpg (domed building), C = cta-option-c2.jpg (three grads, candid) */}
          <div className="relative overflow-hidden rounded-2xl bg-[#1a1410] shadow-lg">
            {/* Photo on the right half; on phones it fills the banner behind the text */}
            <div className="absolute inset-y-0 right-0 w-full sm:w-[58%]">
              <Image
                src="/img/roadmap/cta-option-c2.jpg"
                alt="Three graduates laughing together with their diplomas on campus"
                fill
                className="object-cover object-[center_35%]"
                sizes="(max-width: 640px) 100vw, 60vw"
              />
              <div
                className="absolute inset-0 bg-black/55 sm:bg-transparent sm:bg-gradient-to-r sm:from-[#1a1410] sm:via-transparent sm:to-transparent"
                aria-hidden
              />
            </div>
            <div className="relative max-w-md px-6 py-12 sm:px-10 sm:py-16 lg:max-w-lg">
              <h2 id="roadmap-cta-heading" className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Start your U.S. journey with Misaeng
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-white/85 sm:text-base">
                Internship alerts, visa updates, housing and a community that speaks your language—free on iOS and
                Android.
              </p>
              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <Link
                  href="/mobile-app"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-brand px-7 py-3 text-sm font-semibold text-white shadow-lg shadow-brand/25 transition hover:bg-brand-hover"
                >
                  Download Misaeng
                  <span aria-hidden>→</span>
                </Link>
                <Link
                  href="/contact"
                  className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-white/40 bg-white/10 px-7 py-3 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/20"
                >
                  Partner Inquiry
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
