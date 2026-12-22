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

const PRODUCT = [
  {
    tag: 'Careers & visa',
    status: 'Live',
    title: 'Jobs and visa, in your language',
    subtitle: 'Postings · Tracker · Sponsor data',
    image: '/img/roadmap/careers.jpg',
    alt: 'Student working on a laptop',
    description:
      'Daily internship and job postings summarized in your language, an internship program tracker, USCIS news and H-1B and green-card sponsorship history by company.',
  },
  {
    tag: 'Community',
    status: 'Live',
    title: '7 communities',
    subtitle: 'Korean · Vietnamese · Chinese · Taiwanese · Japanese · Thai · Global',
    image: '/img/roadmap/community.jpg',
    alt: 'Group of students sitting together outdoors',
    description:
      'Ask anything in your own language, tap to translate, and hear from verified students and professionals who have been there.',
  },
  {
    tag: 'Campuses',
    status: 'Next',
    title: 'Campus partnerships',
    subtitle: 'Universities · Student organizations',
    image: '/img/roadmap/campus.jpg',
    alt: 'University building with a clock tower',
    description:
      'Working with universities and student organizations so students find Misaeng in their first week on campus, not their last semester.',
  },
  {
    tag: 'Careers',
    status: 'Planned',
    title: 'Deeper career tools',
    subtitle: 'Mentors · Interview prep · Offers',
    image: '/img/roadmap/coffee.jpg',
    alt: 'Two people talking over coffee',
    description:
      'More verified mentors and more help at every step, from your first internship to a full-time offer and a long-term future in the U.S.',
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

      {/* ─── Product roadmap: same photo cards ─── */}
      <section
        className="border-t border-[var(--border)] bg-[var(--surface)] py-14 sm:py-20 lg:py-24"
        aria-labelledby="product-heading"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center sm:text-left">
            <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[var(--muted)]">
              The app
            </p>
            <h2 id="product-heading" className="mt-3 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl lg:text-4xl">
              What&apos;s live, and what we&apos;re building next
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-[1.65] text-[var(--muted-foreground)] sm:mt-4 sm:text-base sm:leading-[1.7]">
              Careers, visa and community already work for students anywhere in the U.S., in 7 languages.
            </p>
          </div>

          <ul className="mt-10 grid gap-5 sm:mt-12 sm:grid-cols-2 lg:grid-cols-4">
            {PRODUCT.map((item) => (
              <li
                key={item.title}
                className="flex flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] shadow-lg"
              >
                <div className="relative aspect-[4/5] w-full overflow-hidden">
                  <Image
                    src={item.image}
                    alt={item.alt}
                    fill
                    className="object-cover object-center"
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/10" aria-hidden />
                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
                    <span className="rounded-full bg-white/90 px-2.5 py-1 text-xs font-bold text-[var(--foreground)]">
                      {item.tag}
                    </span>
                    <span className={STATUS_STYLE[item.status]}>
                      {item.status === 'Live' && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" aria-hidden />}
                      {item.status}
                    </span>
                  </div>
                  <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
                    <h3 className="text-xl font-bold tracking-tight text-white">{item.title}</h3>
                    <p className="mt-1 text-sm font-semibold text-white/85">{item.subtitle}</p>
                  </div>
                </div>
                <p className="flex-1 p-4 text-sm leading-relaxed text-[var(--muted-foreground)] sm:p-5">
                  {item.description}
                </p>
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
