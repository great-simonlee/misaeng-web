import Image from 'next/image'
import Link from 'next/link'

const EXPANSION = [
  {
    n: 1,
    region: 'New York',
    states: 'NY · NJ · CT · RI',
    status: 'Live',
    image: '/img/cities/nyc.jpg',
    alt: 'New York City',
    description:
      'Where Misaeng started. Housing with New York–licensed agents is live, and local content is expanding into New Jersey, Connecticut and Rhode Island.',
  },
  {
    n: 2,
    region: 'Boston',
    states: 'MA · NH · ME',
    status: 'Next',
    image: '/img/cities/boston.jpg',
    alt: 'Old State House in downtown Boston',
    description: 'Boston and its campuses next, then up through New Hampshire and Maine.',
  },
  {
    n: 3,
    region: 'Washington DC',
    states: 'DC · VA · MD',
    status: 'Planned',
    image: '/img/cities/dc.jpg',
    alt: 'U.S. Capitol at dusk, Washington DC',
    position: 'object-top translate-y-[12%] [mask-image:linear-gradient(to_bottom,transparent,black_14%)]',
    shiftDown: true,
    description: 'Then the DC area, bringing housing and city content to students in DC, Virginia and Maryland.',
  },
  {
    n: 4,
    region: 'The Southeast',
    states: 'NC · SC · GA · FL',
    status: 'Planned',
    image: '/img/cities/southeast.jpg',
    alt: 'Miami skyline across Biscayne Bay at sunset',
    description: 'Then down the coast to North Carolina, South Carolina, Georgia and Florida.',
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
      ['Expansion', 'New York region established; Boston, Massachusetts, New Hampshire and Maine launched'],
      ['Product', 'Campus partnerships with universities and student organizations'],
      ['Business', 'Grow Premium subscriptions and the licensed-agent network'],
    ],
  },
  {
    year: '2028',
    title: 'Grow with employers',
    image: '/img/roadmap/plan-2028.jpg',
    alt: 'Diverse team working together around a laptop',
    items: [
      ['Expansion', 'Washington DC, Virginia and Maryland launched'],
      ['Product', 'Deeper career tools: more verified mentors and interview prep'],
      ['Business', 'Partnerships with employers hiring international talent'],
    ],
  },
  {
    year: '2029',
    title: 'Every campus on the East Coast',
    image: '/img/roadmap/plan-2029.jpg',
    alt: 'Graduates in caps at a commencement ceremony',
    items: [
      ['Expansion', 'North Carolina, South Carolina, Georgia and Florida launched'],
      ['Product', 'One app from first semester to full-time offer and visa'],
      ['Business', 'The go-to platform for international students across the U.S.'],
    ],
  },
] as const

const REVENUE = [
  {
    title: 'Premium subscriptions',
    body: 'Visa sponsorship data, salary data and more alerts for members who want to go further. The core app stays free.',
    status: 'Live',
  },
  {
    title: 'Housing brokerage',
    body: 'Rentals through New York–licensed agents, and agents who list and promote their units on Misaeng.',
    status: 'Live',
  },
  {
    title: 'Partnerships',
    body: 'Universities, student organizations and employers that want to reach international students.',
    status: 'Next',
  },
] as const

/** The phase Misaeng is in now (highlighted card). */
const CURRENT_PHASE = 1

const STATUS_STYLE: Record<(typeof EXPANSION)[number]['status'], string> = {
  Live: 'inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-2.5 py-1 text-xs font-bold text-white',
  Next: 'inline-flex items-center gap-1.5 rounded-full border border-white/70 bg-black/30 px-2.5 py-1 text-xs font-bold text-white backdrop-blur-sm',
  Planned: 'inline-flex items-center gap-1.5 rounded-full border border-dashed border-white/70 bg-black/20 px-2.5 py-1 text-xs font-bold text-white',
}

export function RoadmapScreen() {
  return (
    <div className="min-h-screen min-w-0 overflow-x-hidden bg-[var(--background)]">
      {/* ─── East Coast expansion: one photo card per phase ─── */}
      <section
        className="relative overflow-hidden bg-[var(--background)] pt-8 pb-14 sm:pt-8 sm:pb-20 lg:pt-10 lg:pb-24"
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
              Jobs, visa and community already work anywhere in the U.S. Region by region, we add what only works
              locally: housing with licensed agents, roommates and city content.
            </p>
          </div>

          <ol className="mt-10 grid gap-5 sm:mt-12 sm:grid-cols-2 lg:grid-cols-4">
            {EXPANSION.map((phase) => (
              <li
                key={phase.n}
                className={`flex flex-col overflow-hidden rounded-2xl border bg-[var(--surface-elevated)] shadow-lg ${
                  phase.n === CURRENT_PHASE ? 'border-brand/60 ring-2 ring-brand/20' : 'border-[var(--border)]'
                }`}
              >
                <div className="relative aspect-[4/5] w-full overflow-hidden">
                  {'shiftDown' in phase && phase.image && (
                    <Image
                      src={phase.image}
                      alt=""
                      aria-hidden
                      fill
                      className="scale-125 object-cover object-top blur-2xl"
                      sizes="25vw"
                    />
                  )}
                  {phase.image ? (
                    <Image
                      src={phase.image}
                      alt={phase.alt}
                      fill
                      className={`object-cover ${'position' in phase ? phase.position : 'object-center'}`}
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                    />
                  ) : (
                    <div
                      aria-hidden
                      className="absolute inset-0 bg-[linear-gradient(160deg,#ffb35c_0%,#f64310_45%,#7c1d3a_100%)]"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/10" aria-hidden />
                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
                    <span className="rounded-full bg-white/90 px-2.5 py-1 text-xs font-bold text-[var(--foreground)]">
                      Phase {phase.n}
                    </span>
                    <span className={STATUS_STYLE[phase.status]}>
                      {phase.status === 'Live' && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" aria-hidden />}
                      {phase.status}
                    </span>
                  </div>
                  <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
                    <h3 className="text-xl font-bold tracking-tight text-white">{phase.region}</h3>
                    <p className="mt-1 text-sm font-semibold text-white/85">{phase.states}</p>
                  </div>
                </div>
                <p className="flex-1 p-4 text-sm leading-relaxed text-[var(--muted-foreground)] sm:p-5">
                  {phase.description}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ─── 3-year plan ─── */}
      <section
        className="border-t border-[var(--border)] bg-[var(--surface)] py-14 sm:py-20 lg:py-24"
        aria-labelledby="plan-heading"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center sm:text-left">
            <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[var(--muted)]">
              3-year plan
            </p>
            <h2 id="plan-heading" className="mt-3 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl lg:text-4xl">
              2027 to 2029
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-[1.65] text-[var(--muted-foreground)] sm:mt-4 sm:text-base sm:leading-[1.7]">
              Where we are taking Misaeng over the next three years. These are plans, and we will update them as we
              go.
            </p>
          </div>

          <ol className="mt-10 grid gap-5 sm:mt-12 lg:grid-cols-3">
            {PLAN.map((year) => (
              <li
                key={year.year}
                className="flex flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] shadow-lg"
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
                <dl className="flex-1 divide-y divide-[var(--border)] px-5">
                  {year.items.map(([label, text]) => (
                    <div key={label} className="py-4">
                      <dt className="text-[10px] font-semibold uppercase tracking-[0.2em] text-brand">{label}</dt>
                      <dd className="mt-1 text-sm leading-relaxed text-[var(--foreground)]">{text}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ─── Business model ─── */}
      <section className="bg-[var(--background)] pt-14 sm:pt-20" aria-labelledby="revenue-heading">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center sm:text-left">
            <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[var(--muted)]">
              Business model
            </p>
            <h2 id="revenue-heading" className="mt-3 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl lg:text-4xl">
              How Misaeng grows as a business
            </h2>
          </div>
          <ul className="mt-8 grid gap-5 sm:grid-cols-3">
            {REVENUE.map((r) => (
              <li
                key={r.title}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-6 shadow-lg"
              >
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-lg font-bold tracking-tight text-[var(--foreground)]">{r.title}</h3>
                  <span
                    className={
                      r.status === 'Live'
                        ? 'inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-2.5 py-1 text-xs font-bold text-white'
                        : 'inline-flex items-center rounded-full border border-[var(--border)] px-2.5 py-1 text-xs font-bold text-[var(--muted-foreground)]'
                    }
                  >
                    {r.status}
                  </span>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-[var(--muted-foreground)]">{r.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ─── Closing: photo banner ─── */}
      <section className="bg-[var(--background)] py-14 sm:py-20" aria-labelledby="roadmap-cta-heading">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-2xl shadow-lg">
            <Image
              src="/img/main_banner_1.png"
              alt="Brooklyn Bridge, New York City at sunset"
              fill
              className="object-cover object-center"
              sizes="(max-width: 1280px) 100vw, 1280px"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/55 to-black/20" aria-hidden />
            <div className="relative max-w-xl px-6 py-12 sm:px-10 sm:py-16">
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
