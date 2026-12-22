import Image from 'next/image'

/**
 * Our Service 페이지 전용 앱 화면 목업 (2026-12-21)
 * - 실제 앱 화면을 닮은 HTML/CSS 예시 (스크린샷 아님, 예시 데이터)
 * - 모든 목업은 role='img' + aria-label, 우측 상단 "Example" 라벨
 */

/* ─── 공통 틀 ─── */

export function AppFrame({
  label,
  title,
  children,
  className = '',
}: {
  label: string
  title?: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <div
      role='img'
      aria-label={label}
      className={`relative mx-auto w-full max-w-md rounded-3xl border border-[var(--border)] bg-[var(--surface-elevated)] p-4 shadow-[0_30px_60px_-24px_rgba(15,23,42,0.35)] sm:p-5 ${className}`}
    >
      <div className='mb-3 flex items-center justify-between gap-2'>
        <div className='flex min-w-0 items-center gap-2'>
          <Image src='/img/app_icon.png' alt='' width={20} height={20} className='h-5 w-5 shrink-0 rounded-md' aria-hidden />
          {title && <span className='truncate text-xs font-semibold text-[var(--foreground)]'>{title}</span>}
        </div>
        <span className='shrink-0 text-[10px] font-medium uppercase tracking-wider text-[var(--muted-foreground)]'>Example</span>
      </div>
      {children}
    </div>
  )
}

function Pill({ children, active = false }: { children: React.ReactNode; active?: boolean }) {
  return (
    <span
      className={
        active
          ? 'shrink-0 rounded-full bg-[var(--foreground)] px-2.5 py-1 text-[11px] font-semibold text-[var(--background)]'
          : 'shrink-0 rounded-full border border-[var(--border)] px-2.5 py-1 text-[11px] font-medium text-[var(--muted-foreground)]'
      }
    >
      {children}
    </span>
  )
}

function Badge({ children, tone = 'brand' }: { children: React.ReactNode; tone?: 'brand' | 'green' | 'blue' | 'gray' }) {
  const tones = {
    brand: 'bg-brand/10 text-brand',
    green: 'bg-emerald-500/10 text-emerald-600',
    blue: 'bg-sky-500/10 text-sky-600',
    gray: 'bg-[var(--surface)] text-[var(--muted-foreground)]',
  }
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${tones[tone]}`}>
      {children}
    </span>
  )
}

function Avatar({ letter, tone = 'brand' }: { letter: string; tone?: 'brand' | 'blue' | 'green' }) {
  const tones = {
    brand: 'bg-brand/15 text-brand',
    blue: 'bg-sky-500/15 text-sky-600',
    green: 'bg-emerald-500/15 text-emerald-600',
  }
  return (
    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${tones[tone]}`} aria-hidden>
      {letter}
    </span>
  )
}

/* ─── Hero 콜라주: 홈 화면 + 떠 있는 알림/후기 카드 ─── */

export function HeroCollage() {
  const chips = ['Housing', 'Interviews & Jobs', 'OPT · Visa · Green card', 'Food', 'Roommates · Sublets', 'Market']
  return (
    <div className='relative mx-auto w-full max-w-md px-2 pt-10 pb-16 sm:px-6 sm:pt-12 sm:pb-20'>
      <AppFrame label='Example of the Misaeng app home screen with community boards, a question of the day and alerts' title='Misaeng · New York'>
        <p className='text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--muted-foreground)]'>Global community</p>
        <p className='mt-1 text-lg font-bold leading-snug text-[var(--foreground)]'>Life in the U.S., together</p>
        <div className='mt-3 flex flex-wrap gap-1.5'>
          {chips.map((c) => (
            <Pill key={c}>{c}</Pill>
          ))}
        </div>
        <div className='mt-3 overflow-hidden rounded-2xl bg-[var(--foreground)] p-3.5'>
          <p className='text-[10px] font-semibold uppercase tracking-wider text-brand'>Question of the day</p>
          <p className='mt-1 text-sm font-semibold leading-snug text-[var(--background)]'>What do you wish you knew before your first U.S. winter?</p>
          <p className='mt-2 text-[11px] text-[var(--background)]/70'>42 answers · +5P for helpful ones</p>
        </div>
        <div className='mt-3 grid grid-cols-3 gap-2 text-center'>
          {[
            ['Jobs', '+12 today'],
            ['Visa', 'News · Fri'],
            ['Housing', '9 new'],
          ].map(([a, b]) => (
            <div key={a} className='rounded-xl bg-[var(--surface)] px-2 py-2'>
              <p className='text-xs font-bold text-[var(--foreground)]'>{a}</p>
              <p className='text-[10px] text-[var(--muted-foreground)]'>{b}</p>
            </div>
          ))}
        </div>
      </AppFrame>

      {/* 떠 있는 푸시 알림 */}
      <div
        aria-hidden
        className='absolute top-0 right-0 left-6 rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)]/95 px-3 py-2.5 shadow-[0_20px_40px_-18px_rgba(15,23,42,0.45)] backdrop-blur sm:left-auto sm:-right-6 sm:-top-2 sm:w-72'
      >
        <div className='flex items-center gap-2'>
          <Image src='/img/app_icon.png' alt='' width={18} height={18} className='h-4.5 w-4.5 rounded' />
          <span className='text-[10px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]'>Misaeng · now</span>
        </div>
        <p className='mt-1 text-xs font-semibold text-[var(--foreground)]'>12 new internships this morning</p>
        <p className='text-[11px] text-[var(--muted-foreground)]'>Software, data and finance roles—summarized in your language</p>
      </div>

      {/* 떠 있는 후기 카드 */}
      <div
        aria-hidden
        className='absolute right-6 bottom-0 left-0 rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-2.5 shadow-[0_20px_40px_-18px_rgba(15,23,42,0.45)] sm:right-auto sm:-left-8 sm:w-80'
      >
        <div className='flex items-center justify-between gap-2'>
          <p className='truncate text-xs font-semibold text-[var(--foreground)]'>Data Science Intern · interview review</p>
          <Badge tone='green'>✓ Offer verified</Badge>
        </div>
        <p className='mt-1 text-[11px] text-[var(--muted-foreground)]'>3 rounds · SQL case + behavioral · Open to coffee chats</p>
      </div>
    </div>
  )
}

/* ─── 피드 & 커뮤니티 ─── */

export function FeedMock() {
  const spaces = ['Korean', 'Vietnamese', 'Chinese', 'Taiwanese', 'Japanese', 'Thai', 'Global']
  return (
    <AppFrame label='Example of the Misaeng feed with community tabs, a translated post and a points reward' title='Feed'>
      <div className='-mx-1 flex gap-1.5 overflow-hidden px-1'>
        {spaces.map((s, i) => (
          <Pill key={s} active={i === 2}>
            {s}
          </Pill>
        ))}
      </div>
      <div className='mt-3 rounded-2xl border border-[var(--border)] p-3'>
        <div className='flex items-center gap-2'>
          <Avatar letter='Y' />
          <p className='text-xs font-semibold text-[var(--foreground)]'>yuchen.w</p>
          <Badge tone='blue'>🎓 Verified student</Badge>
        </div>
        <p className='mt-2 text-sm leading-relaxed text-[var(--foreground)]'>第一次在纽约开银行账户，需要带什么证件？</p>
        <div className='mt-2 rounded-xl border-l-2 border-brand bg-brand/[0.05] px-2.5 py-1.5'>
          <p className='text-[10px] font-semibold text-brand'>Translated by Misaeng</p>
          <p className='text-xs leading-relaxed text-[var(--foreground)]'>Opening my first bank account in New York—what documents should I bring?</p>
        </div>
        <div className='mt-2 flex items-center justify-between text-[11px] text-[var(--muted-foreground)]'>
          <span>Show original</span>
          <span>💬 11</span>
        </div>
      </div>
      <div className='mt-2 rounded-2xl bg-[var(--surface)] p-3'>
        <div className='flex items-center justify-between gap-2'>
          <p className='text-xs font-semibold text-[var(--foreground)]'>Top answer · minh.t</p>
          <Badge>+10P helpful</Badge>
        </div>
        <p className='mt-1 text-xs leading-relaxed text-[var(--muted-foreground)]'>
          Passport, I-20 and your school ID. Some banks also ask for a lease or a letter from your school…
        </p>
      </div>
    </AppFrame>
  )
}

/* ─── 채용 공고 + 면접 후기 + 커피챗 ─── */

export function JobsMock() {
  const rows = [
    { title: 'Software Engineering Intern', meta: 'Summer 2027 · New York, NY', tag: 'New today', tone: 'green' as const },
    { title: 'Financial Analyst, New Grad', meta: 'Full-time · Jersey City, NJ', tag: 'New today', tone: 'green' as const },
    { title: 'UX Research Intern', meta: 'Summer 2027 · Remote (US)', tag: 'Closes in 5 days', tone: 'brand' as const },
  ]
  return (
    <AppFrame label='Example of daily job postings and a verified interview review with a coffee chat option in the Misaeng app' title='Jobs'>
      <div className='flex gap-1.5 overflow-hidden'>
        <Pill active>Postings</Pill>
        <Pill>Internships</Pill>
        <Pill>Companies</Pill>
        <Pill>Reviews</Pill>
      </div>
      <ul className='mt-3 space-y-2'>
        {rows.map((r) => (
          <li key={r.title} className='rounded-2xl border border-[var(--border)] px-3 py-2.5'>
            <div className='flex items-start justify-between gap-2'>
              <p className='text-sm font-semibold text-[var(--foreground)]'>{r.title}</p>
              <Badge tone={r.tone}>{r.tag}</Badge>
            </div>
            <p className='mt-0.5 text-xs text-[var(--muted-foreground)]'>{r.meta}</p>
          </li>
        ))}
      </ul>
      <div className='mt-3 rounded-2xl border-2 border-brand/40 bg-brand/[0.04] p-3'>
        <div className='flex items-center justify-between gap-2'>
          <p className='text-[11px] font-semibold text-brand'>Intern · interview review</p>
          <Badge tone='green'>✓ Offer verified</Badge>
        </div>
        <p className='mt-1 text-sm font-semibold text-[var(--foreground)]'>Consulting internship: case prep that worked</p>
        <div className='mt-2 flex items-center justify-between gap-2'>
          <Badge tone='blue'>🎓 Verified student</Badge>
          <span className='rounded-full bg-[var(--foreground)] px-2.5 py-1 text-[10px] font-semibold text-[var(--background)]'>☕ Request a coffee chat</span>
        </div>
      </div>
    </AppFrame>
  )
}

/* ─── 인턴십 프로그램 트래커 ─── */

export function ProgramsMock() {
  const programs = [
    { name: 'Summer Analyst Program', kind: 'Investment banking · Summer 2027', status: 'Open', est: 'Opened Jul 15', on: true },
    { name: 'Summer Associate', kind: 'Consulting · Summer 2027', status: 'Opening soon', est: 'Est. early Aug · based on last year', on: true },
    { name: 'Quant Research Internship', kind: 'Trading · Summer 2027', status: 'Closed', est: 'Last year: opened Jun 3', on: false },
  ]
  const tone = (s: string) =>
    s === 'Open'
      ? 'bg-emerald-500/10 text-emerald-600'
      : s === 'Closed'
        ? 'bg-[var(--surface)] text-[var(--muted-foreground)]'
        : 'bg-brand/10 text-brand'
  return (
    <AppFrame label='Example of the internship program tracker with open, opening-soon and closed programs and reminders' title='Internships'>
      <div className='flex items-center justify-between gap-2 rounded-2xl bg-[var(--surface)] px-3 py-2'>
        <p className='text-xs font-semibold text-[var(--foreground)]'>Following 3 programs</p>
        <span className='text-[11px] text-[var(--muted-foreground)]'>Summer 2027 ▾</span>
      </div>
      <ul className='mt-3 space-y-2'>
        {programs.map((p) => (
          <li key={p.name} className='rounded-2xl border border-[var(--border)] px-3 py-2.5'>
            <div className='flex items-start justify-between gap-2'>
              <div className='min-w-0'>
                <p className='text-sm font-semibold text-[var(--foreground)]'>{p.name}</p>
                <p className='mt-0.5 text-xs text-[var(--muted-foreground)]'>{p.kind}</p>
              </div>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${tone(p.status)}`}>{p.status}</span>
            </div>
            <div className='mt-2 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-2'>
              <span className='text-[11px] text-[var(--muted-foreground)]'>{p.est}</span>
              <span className={`text-[11px] font-semibold ${p.on ? 'text-brand' : 'text-[var(--muted-foreground)]'}`}>
                {p.on ? '🔔 Following' : '+ Follow'}
              </span>
            </div>
          </li>
        ))}
      </ul>
      <div className='mt-3 flex items-start gap-2 rounded-2xl bg-[var(--foreground)] px-3 py-2.5'>
        <span aria-hidden>⏰</span>
        <p className='text-[11px] leading-relaxed text-[var(--background)]'>
          <span className='font-semibold'>Reminder · 30 days before opening.</span> Prep checklist: résumé, cover letter, 2 referrals.
          <span className='ml-1 rounded-full bg-brand px-1.5 py-0.5 text-[9px] font-bold text-white'>Premium</span>
        </p>
      </div>
    </AppFrame>
  )
}

/* ─── 비자: 뉴스 + Visa Bulletin + 스폰서십 ─── */

export function VisaMock() {
  const bars = [44, 58, 63, 76]
  return (
    <AppFrame label='Example of visa news, Visa Bulletin dates and company sponsorship history in the Misaeng app' title='Visa'>
      <div className='rounded-2xl border border-[var(--border)] p-3'>
        <div className='flex items-center justify-between gap-2'>
          <Badge tone='blue'>USCIS · Visa news</Badge>
          <span className='text-[10px] text-[var(--muted-foreground)]'>Fri 5 PM digest</span>
        </div>
        <p className='mt-1.5 text-sm font-semibold leading-snug text-[var(--foreground)]'>What this week&apos;s OPT update means for you, in plain language</p>
        <p className='mt-1 text-[11px] text-[var(--muted-foreground)]'>Official source linked · Not legal advice</p>
      </div>
      <div className='mt-2 rounded-2xl border border-[var(--border)] p-3'>
        <p className='text-[11px] font-semibold text-[var(--foreground)]'>Visa Bulletin · Employment-based · Final Action</p>
        <div className='mt-2 grid grid-cols-3 gap-1.5 text-center'>
          {[
            ['EB-1', 'Current'],
            ['EB-2', 'Sample date'],
            ['EB-3', '▲ 2 mo'],
          ].map(([a, b]) => (
            <div key={a} className='rounded-lg bg-[var(--surface)] px-1 py-1.5'>
              <p className='text-xs font-bold text-[var(--foreground)]'>{a}</p>
              <p className='text-[10px] text-[var(--muted-foreground)]'>{b}</p>
            </div>
          ))}
        </div>
      </div>
      <div className='mt-2 rounded-2xl border border-[var(--border)] p-3'>
        <div className='flex items-center justify-between gap-2'>
          <p className='text-[11px] font-semibold text-[var(--foreground)]'>Sponsorship history · sample company</p>
          <Badge>Premium</Badge>
        </div>
        <div className='mt-2 flex items-end gap-2.5'>
          {bars.map((h, i) => (
            <div key={i} className='flex flex-1 flex-col items-center gap-1'>
              <div className='w-full rounded-t-md bg-gradient-to-t from-brand to-brand/60' style={{ height: `${Math.round(h * 0.75)}px` }} />
              <span className='text-[9px] text-[var(--muted-foreground)]'>FY{22 + i}</span>
            </div>
          ))}
        </div>
        <div className='mt-2 flex flex-wrap gap-1.5'>
          <Pill>H-1B (LCA)</Pill>
          <Pill>PERM</Pill>
          <Pill>Prevailing wage</Pill>
        </div>
      </div>
    </AppFrame>
  )
}

/* ─── 하우징 + 마켓 + 맛집 ─── */

export function HousingMock() {
  return (
    <AppFrame label='Example of a New York rental listing with gross and net rent, plus marketplace and food tiles in the Misaeng app' title='Housing'>
      <div className='flex items-end gap-4 border-b border-[var(--border)]'>
        <span className='border-b-2 border-brand pb-1.5 text-sm font-bold text-[var(--foreground)]'>Rent</span>
        <span className='pb-1.5 text-sm font-semibold text-[var(--muted-foreground)]'>Roommates · Sublets</span>
      </div>
      <div className='mt-3 overflow-hidden rounded-2xl border border-[var(--border)]'>
        {/* 사진 자리: CSS로 그린 창문 */}
        <div className='relative h-28 bg-gradient-to-br from-amber-100 via-orange-50 to-sky-100' aria-hidden>
          <div className='absolute top-4 left-1/2 grid h-14 w-28 -translate-x-1/2 grid-cols-3 gap-0.5 rounded-sm border-2 border-white/90 bg-sky-200/80 p-0.5'>
            <span className='bg-sky-300/70' />
            <span className='bg-sky-300/50' />
            <span className='bg-sky-300/70' />
          </div>
          <div className='absolute right-0 bottom-0 left-0 h-7 bg-gradient-to-t from-amber-300/50 to-transparent' />
          <div className='absolute top-2 left-2 flex gap-1'>
            <span className='rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-semibold text-slate-800'>No broker fee</span>
            <span className='rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-semibold text-slate-800'>1 month free</span>
          </div>
        </div>
        <div className='p-3'>
          <p className='text-sm font-bold text-[var(--foreground)]'>Long Island City, Queens</p>
          <p className='text-[11px] text-[var(--muted-foreground)]'>1 Bed · 1 Bath · 3 min to subway · Move in now</p>
          <div className='mt-2 space-y-1 rounded-xl bg-[var(--surface)] px-2.5 py-2 text-[11px]'>
            {[
              ['Whole unit', '$4,200', '$3,850'],
              ['Per room', '$2,100', '$1,925'],
            ].map(([k, g, n]) => (
              <div key={k} className='flex items-center justify-between gap-2'>
                <span className='text-[var(--foreground)]'>{k}</span>
                <span className='text-[var(--muted-foreground)]'>
                  Gross {g} · <span className='font-bold text-brand'>Net {n}</span>
                </span>
              </div>
            ))}
          </div>
          <p className='mt-2 text-[10px] text-[var(--muted-foreground)]'>Listed by a New York–licensed agent</p>
        </div>
      </div>
      <div className='mt-2 grid grid-cols-2 gap-2'>
        <div className='rounded-2xl border border-[var(--border)] p-2.5'>
          <p className='text-[10px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]'>Market</p>
          <p className='mt-0.5 text-xs font-semibold text-[var(--foreground)]'>Desk + chair</p>
          <p className='text-[11px] font-bold text-brand'>$40 · Pickup</p>
        </div>
        <div className='rounded-2xl border border-[var(--border)] p-2.5'>
          <p className='text-[10px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]'>Food</p>
          <p className='mt-0.5 text-xs font-semibold text-[var(--foreground)]'>Pho near campus</p>
          <p className='text-[11px] text-[var(--muted-foreground)]'>★ 4.8 · 23 reviews</p>
        </div>
      </div>
    </AppFrame>
  )
}

/* ─── 신뢰: 인증 배지 프로필 ─── */

export function TrustMock() {
  return (
    <AppFrame label='Example of a member profile with school email and workplace verification badges, and report and block options' title='Profile'>
      <div className='flex items-center gap-3'>
        <span className='flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand/15 text-base font-bold text-brand' aria-hidden>
          J
        </span>
        <div className='min-w-0'>
          <p className='text-sm font-bold text-[var(--foreground)]'>jiwoo.k</p>
          <p className='text-[11px] text-[var(--muted-foreground)]'>Korean community · Mentor</p>
        </div>
      </div>
      <div className='mt-3 space-y-1.5'>
        {[
          ['🎓', 'School email verified', '.edu address confirmed'],
          ['💼', 'Workplace verified', 'Software Engineer'],
          ['✓', 'Offer verified', 'Interview review'],
        ].map(([icon, a, b]) => (
          <div key={a} className='flex items-center gap-2.5 rounded-xl bg-[var(--surface)] px-3 py-2'>
            <span className='flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-[11px] text-emerald-600' aria-hidden>
              {icon}
            </span>
            <div className='min-w-0'>
              <p className='text-xs font-semibold text-[var(--foreground)]'>{a}</p>
              <p className='text-[10px] text-[var(--muted-foreground)]'>{b}</p>
            </div>
          </div>
        ))}
      </div>
      <div className='mt-3 grid grid-cols-2 gap-2 text-center text-[11px] font-semibold'>
        <span className='rounded-xl border border-[var(--border)] py-2 text-[var(--muted-foreground)]'>⚑ Report</span>
        <span className='rounded-xl border border-[var(--border)] py-2 text-[var(--muted-foreground)]'>⊘ Block</span>
      </div>
    </AppFrame>
  )
}
