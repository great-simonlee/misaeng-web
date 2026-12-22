import Image from 'next/image'
import Link from 'next/link'

import { FinalCta } from '@screens/home/HomeShowcase'
import type { AboutTeamMember } from '@lib/about/team'

import { AboutTeamSection } from './AboutTeamSection'

/**
 * 회사 소개 (misaeng.com/about) — 2026-12-21 리디자인 (홈과 같은 시각 언어)
 * Hero → 우리 이야기(질문 4개) → 지금의 미생 → 이런 분을 돕습니다(앱 화면 예시 3개)
 * → 가치 → 팀 → 동부 확장 → 연락/파트너 → 다운로드
 * 예시 카드는 모두 "Example" 표시가 붙은 일러스트용 가짜 데이터.
 */

const EYEBROW = 'inline-block text-[10px] font-semibold uppercase tracking-[0.28em] text-brand'
const H2 =
  'mt-3 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:mt-4 sm:text-4xl md:text-[2.75rem] md:leading-[1.15]'

/** 앱 화면을 닮은 카드 틀 (홈 MockCard와 같은 모양) */
function MockCard({ children, label, title }: { children: React.ReactNode; label: string; title: string }) {
  return (
    <div
      role='img'
      aria-label={label}
      className='relative mx-auto w-full max-w-md rounded-3xl border border-[var(--border)] bg-[var(--surface-elevated)] p-4 shadow-[0_30px_60px_-24px_rgba(15,23,42,0.35)] sm:p-5'
    >
      <div className='mb-3 flex items-center justify-between gap-2'>
        <div className='flex items-center gap-2'>
          <span className='flex gap-1' aria-hidden>
            <span className='h-2 w-2 rounded-full bg-[var(--border)]' />
            <span className='h-2 w-2 rounded-full bg-[var(--border)]' />
            <span className='h-2 w-2 rounded-full bg-[var(--border)]' />
          </span>
          <span className='text-xs font-semibold text-[var(--foreground)]'>{title}</span>
        </div>
        <span className='text-[10px] font-medium uppercase tracking-wider text-[var(--muted-foreground)]'>Example</span>
      </div>
      {children}
    </div>
  )
}

function Avatar({ letter, tone = 'brand' }: { letter: string; tone?: 'brand' | 'sky' | 'emerald' }) {
  const cls = {
    brand: 'bg-brand/15 text-brand',
    sky: 'bg-sky-500/15 text-sky-600',
    emerald: 'bg-emerald-500/15 text-emerald-600',
  }[tone]
  return (
    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${cls}`} aria-hidden>
      {letter}
    </span>
  )
}

function Badge({ children, tone }: { children: React.ReactNode; tone: 'sky' | 'emerald' | 'brand' }) {
  const cls = {
    sky: 'bg-sky-500/10 text-sky-600',
    emerald: 'bg-emerald-500/10 text-emerald-600',
    brand: 'bg-brand/10 text-brand',
  }[tone]
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${cls}`}>{children}</span>
}

/* ───────────────────────── Hero: 앱 홈 화면 예시 ───────────────────────── */
function AppHomeMock() {
  const chips = ['Housing', 'Interview reviews', 'OPT · Visa · Green card', 'Food', 'Roommates · Sublets', 'Market']
  const today = [
    { k: 'Jobs', t: 'New internships this morning', tag: 'New' },
    { k: 'Visa', t: 'This month’s Visa Bulletin, explained', tag: 'Updated' },
    { k: 'Community', t: 'Which banks work without an SSN?', tag: 'Answered' },
  ]
  return (
    <MockCard title='Misaeng · New York' label='Example of the Misaeng app home screen with categories and today’s updates'>
      <p className='text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--muted-foreground)]'>Misaeng NYC</p>
      <p className='mt-1 text-lg font-bold tracking-tight text-[var(--foreground)]'>Building a life in New York, together</p>
      <div className='mt-3 flex flex-wrap gap-1.5'>
        {chips.map((c) => (
          <span key={c} className='rounded-full border border-[var(--border)] px-2.5 py-1 text-[11px] font-medium text-[var(--foreground)]'>
            {c}
          </span>
        ))}
      </div>
      <div className='mt-3 rounded-2xl bg-[var(--foreground)] p-4 text-[var(--background)]'>
        <p className='text-[10px] font-semibold uppercase tracking-wider opacity-70'>Housing · Roommates</p>
        <p className='mt-1 text-sm font-bold'>Never look for a place alone again.</p>
      </div>
      <ul className='mt-3 space-y-2'>
        {today.map((r) => (
          <li key={r.k} className='flex items-center justify-between gap-2 rounded-2xl border border-[var(--border)] px-3 py-2.5'>
            <div className='min-w-0'>
              <p className='text-[10px] font-semibold uppercase tracking-wider text-brand'>{r.k}</p>
              <p className='truncate text-sm font-semibold text-[var(--foreground)]'>{r.t}</p>
            </div>
            <Badge tone='emerald'>{r.tag}</Badge>
          </li>
        ))}
      </ul>
    </MockCard>
  )
}

/* ───────────────────────── 예시 1: 첫 주 질문 (내 언어로) ───────────────────────── */
function FirstWeekMock() {
  return (
    <MockCard title='Thai community' label='Example of a first-week question in the Thai community, with tap-to-translate'>
      <div className='flex flex-wrap gap-1.5'>
        {['Housing', 'Jobs', 'Visa', 'First week'].map((tag, i) => (
          <span
            key={tag}
            className={
              i === 3
                ? 'rounded-full bg-[var(--foreground)] px-2.5 py-1 text-[11px] font-semibold text-[var(--background)]'
                : 'rounded-full border border-[var(--border)] px-2.5 py-1 text-[11px] font-medium text-[var(--muted-foreground)]'
            }
          >
            {tag}
          </span>
        ))}
      </div>
      <div className='mt-3 rounded-2xl border border-[var(--border)] p-3'>
        <div className='flex items-center gap-2'>
          <Avatar letter='P' />
          <p className='min-w-0 truncate text-xs font-semibold text-[var(--foreground)]'>ploy.s</p>
          <Badge tone='sky'>New student</Badge>
        </div>
        <p className='mt-2 text-sm leading-relaxed text-[var(--foreground)]'>
          เพิ่งมาถึงนิวยอร์กค่ะ เปิดบัญชีธนาคารต้องเตรียมเอกสารอะไรบ้างคะ
        </p>
        <div className='mt-2 rounded-xl bg-[var(--surface)] px-3 py-2'>
          <p className='text-[10px] font-semibold uppercase tracking-wider text-brand'>Translated</p>
          <p className='mt-0.5 text-xs leading-relaxed text-[var(--muted-foreground)]'>
            Just arrived in New York. What documents do I need to open a bank account?
          </p>
        </div>
      </div>
      <div className='mt-2 rounded-2xl border border-[var(--border)] p-3'>
        <div className='flex items-center gap-2'>
          <Avatar letter='N' tone='emerald' />
          <p className='min-w-0 truncate text-xs font-semibold text-[var(--foreground)]'>nat.k</p>
          <Badge tone='emerald'>Verified student</Badge>
        </div>
        <p className='mt-2 text-xs leading-relaxed text-[var(--muted-foreground)]'>
          Bring your passport and I-20, and ask the branch which proof of address they accept…
        </p>
        <p className='mt-1.5 text-[11px] text-[var(--muted-foreground)]'>Helpful · 3 more answers</p>
      </div>
    </MockCard>
  )
}

/* ───────────────────────── 예시 2: 인턴십 알림 + 프로그램 트래커 ───────────────────────── */
function InternshipMock() {
  const stages = [
    { label: 'Following', done: true },
    { label: 'Opens', done: true },
    { label: 'Applied', done: false },
  ]
  return (
    <MockCard title='Internships' label='Example of an internship program reminder and tracker in the Misaeng app'>
      <div className='flex items-start gap-3 rounded-2xl bg-brand/10 px-3 py-2.5'>
        <span className='flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand text-sm font-bold text-white' aria-hidden>
          M
        </span>
        <div className='min-w-0'>
          <p className='text-xs font-semibold text-[var(--foreground)]'>Misaeng · now</p>
          <p className='text-xs leading-relaxed text-[var(--foreground)]'>
            Applications just opened for a program you follow. 🔔
          </p>
        </div>
      </div>
      <div className='mt-3 rounded-2xl border border-[var(--border)] p-3'>
        <div className='flex items-start justify-between gap-2'>
          <div className='min-w-0'>
            <p className='text-sm font-semibold text-[var(--foreground)]'>Software Engineering Intern</p>
            <p className='mt-0.5 text-xs text-[var(--muted-foreground)]'>Sample company · Summer 2027</p>
          </div>
          <Badge tone='emerald'>Open now</Badge>
        </div>
        <div className='mt-3 flex items-center gap-1.5'>
          {stages.map((s, i) => (
            <div key={s.label} className='flex flex-1 flex-col gap-1'>
              <span className={`h-1.5 rounded-full ${s.done ? 'bg-brand' : 'bg-[var(--border)]'}`} />
              <span className={`text-[10px] ${i === 1 ? 'font-semibold text-brand' : 'text-[var(--muted-foreground)]'}`}>{s.label}</span>
            </div>
          ))}
        </div>
      </div>
      <div className='mt-2 rounded-2xl bg-[var(--surface)] p-3'>
        <p className='text-[10px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]'>Summary · 한국어</p>
        <p className='mt-1 text-xs leading-relaxed text-[var(--foreground)]'>
          여름 인턴십 · 학부 3학년 대상 · 온라인 코딩 테스트 후 인터뷰 2회
        </p>
      </div>
    </MockCard>
  )
}

/* ───────────────────────── 예시 3: 인증된 현직자와 커피챗 ───────────────────────── */
function CoffeeChatMock() {
  return (
    <MockCard title='Coffee chat' label='Example of a coffee chat request with a verified professional and an interview review'>
      <div className='flex items-center gap-3 rounded-2xl border border-[var(--border)] p-3'>
        <span className='flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sky-500/15 text-sm font-bold text-sky-600' aria-hidden>
          J
        </span>
        <div className='min-w-0 flex-1'>
          <p className='truncate text-sm font-semibold text-[var(--foreground)]'>j.tran</p>
          <p className='truncate text-xs text-[var(--muted-foreground)]'>Data Analyst · New York</p>
        </div>
        <Badge tone='emerald'>Verified workplace</Badge>
      </div>
      <div className='mt-2 space-y-1.5'>
        {[
          ['1', 'Résumé · LinkedIn'],
          ['2', 'Behavioral · 30 min'],
          ['3', 'Case study · Final'],
        ].map(([n, t]) => (
          <div key={n} className='flex items-center gap-2.5 rounded-xl border border-[var(--border)] px-3 py-2'>
            <span className='rounded-full bg-sky-500/10 px-2 py-0.5 text-[10px] font-bold text-sky-600'>Stage {n}</span>
            <span className='min-w-0 truncate text-xs text-[var(--foreground)]'>{t}</span>
          </div>
        ))}
      </div>
      <div className='mt-3 ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-brand px-3 py-2 text-xs leading-relaxed text-white'>
        Hi! I read your interview review. Could I ask how you prepared for the case study?
      </div>
      <p className='mt-2 text-right text-[11px] text-[var(--muted-foreground)]'>Coffee chat request sent ✓</p>
    </MockCard>
  )
}

/* ───────────────────────── 데이터 ───────────────────────── */

const QUESTIONS = [
  { q: 'Where do I live?', a: 'Housing with New York–licensed agents, roommates and sublets.' },
  { q: 'Who do I ask?', a: 'Communities in your language, full of verified students and professionals.' },
  { q: 'How do I land an internship?', a: 'Daily postings, a program tracker, interview reviews and coffee chats.' },
  { q: 'Which companies sponsor visas?', a: 'Sponsorship history from official U.S. Department of Labor data.' },
] as const

const TODAY = [
  { title: 'Jobs & internships', body: 'New postings every day, summarized in your language, plus an internship program tracker with reminders.' },
  { title: 'Interview reviews & coffee chats', body: 'Stage-by-stage interview reviews and 1:1 coffee chats with verified people at the company.' },
  { title: 'Visa', body: 'USCIS news, the monthly Visa Bulletin and DOL sponsorship data by company (Premium).' },
  { title: 'Housing', body: 'Rentals with New York–licensed agents, plus roommates and sublets from the community.' },
  { title: 'Marketplace & food', body: 'Buy and sell with neighbors, and find food reviews from people who share your taste.' },
  { title: 'Verified & family-friendly', body: 'School and workplace verification. Parents can link to a student’s account and support them.' },
] as const

const COMMUNITIES = ['Korean', 'Vietnamese', 'Chinese', 'Taiwanese', 'Japanese', 'Thai', 'Global'] as const

const PERSONAS = [
  {
    eyebrow: 'Just landed',
    title: 'Ask the first-week questions in your own language.',
    body: 'Banking, a phone plan, the subway, your first grocery run. Post in your language, tap to translate anything, and hear from people who arrived a year before you.',
    Mock: FirstWeekMock,
  },
  {
    eyebrow: 'Hunting for an internship',
    title: 'Know the moment a program opens.',
    body: 'Follow the programs you care about and Misaeng reminds you when applications open. Every posting comes with a short summary in your language.',
    Mock: InternshipMock,
  },
  {
    eyebrow: 'Preparing for interviews',
    title: 'Learn from someone already inside.',
    body: 'Read stage-by-stage interview reviews, then request a coffee chat with a verified professional to ask what the review didn’t cover.',
    Mock: CoffeeChatMock,
  },
] as const

const VALUES = [
  { n: '01', title: 'Real people, verified', body: 'Members verify their school or workplace, so advice comes from people who have actually been there.' },
  { n: '02', title: 'Your language first', body: 'The app, the communities and every job summary work in 7 languages—no one should be lost in translation.' },
  { n: '03', title: 'Honest, official sources', body: 'Visa news from USCIS, sponsorship data from the Department of Labor, listings with licensed agents.' },
  { n: '04', title: 'Built with students', body: 'We were international students too. What we build starts with the questions our members ask.' },
] as const

const EXPANSION = [
  { region: 'New York', note: 'Live now', state: 'live' },
  { region: 'NJ · CT · RI', note: 'Tri-state & Rhode Island', state: 'next' },
  { region: 'MA · NH · ME', note: 'Boston & New England', state: 'next' },
  { region: 'DC · VA · MD', note: 'In progress', state: 'progress' },
  { region: 'NC · SC · GA · FL', note: 'The Southeast', state: 'next' },
] as const

/* ───────────────────────── 화면 ───────────────────────── */

export function AboutScreen({ members }: { members: AboutTeamMember[] }) {
  return (
    <div className='flex min-h-screen min-w-0 flex-col overflow-x-hidden bg-[var(--background)]'>
      {/* Hero */}
      <header className='relative overflow-hidden bg-[var(--background)]'>
        <div
          aria-hidden
          className='pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_70%_at_85%_10%,rgb(var(--brand-rgb)/0.14),transparent)]'
        />
        <div className='relative mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 sm:py-16 md:grid-cols-[1.15fr_1fr] md:gap-14 md:py-20 lg:px-8'>
          <div className='text-center md:text-left'>
            <span className={EYEBROW}>About Misaeng</span>
            <h1 className='mt-3 text-[2rem] font-bold leading-[1.1] tracking-tight text-[var(--foreground)] sm:mt-4 sm:text-5xl lg:text-6xl'>
              Far from home,
              <br />
              <span className='text-brand'>never on your own.</span>
            </h1>
            <p className='mx-auto mt-4 max-w-xl text-sm leading-relaxed text-[var(--muted-foreground)] sm:mt-6 sm:text-lg md:mx-0'>
              Misaeng is the all-in-one app for international students and young professionals in the U.S.—jobs,
              visas, housing and a community that speaks your language, in one place.
            </p>
            <div className='mt-6 flex flex-wrap items-center justify-center gap-2 md:justify-start'>
              {['Misaeng LLC · New York City', '7 languages', '7 communities', 'iOS & Android'].map((chip) => (
                <span
                  key={chip}
                  className='inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--foreground)]'
                >
                  <span className='h-1.5 w-1.5 rounded-full bg-brand' aria-hidden />
                  {chip}
                </span>
              ))}
            </div>
          </div>
          <div className='relative'>
            <div aria-hidden className='absolute -inset-4 rounded-[2.5rem] bg-brand/[0.06] sm:-inset-6' />
            <div className='relative'>
              <AppHomeMock />
            </div>
          </div>
        </div>
      </header>

      {/* Story */}
      <section
        id='story'
        className='border-t border-[var(--border)] bg-[var(--surface)] py-14 sm:py-20 md:py-24'
        aria-labelledby='story-heading'
      >
        <div className='mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-16 lg:px-8'>
          <div className='text-center lg:col-span-5 lg:text-left'>
            <span className={EYEBROW}>Our story</span>
            <h2 id='story-heading' className={H2}>
              Built by former international students,{' '}
              <span className='text-brand'>for the questions we had.</span>
            </h2>
            <p className='mt-4 text-sm leading-relaxed text-[var(--muted-foreground)] sm:text-lg'>
              We remember landing in the U.S. with a suitcase and a hundred questions—and finding the answers
              scattered across group chats, forums and friends of friends. Misaeng LLC started in New York City to put
              those answers, and the people who know them, in one place.
            </p>
            <p className='mt-4 text-sm text-[var(--muted-foreground)]'>
              <span className='font-semibold text-[var(--foreground)]'>Misaeng LLC</span> · 45 Rockefeller Plaza, New
              York, NY
            </p>
          </div>
          <ol className='grid gap-3 sm:grid-cols-2 sm:gap-4 lg:col-span-7'>
            {QUESTIONS.map((item, i) => (
              <li
                key={item.q}
                className='rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-5 transition hover:-translate-y-0.5 hover:border-brand/40'
              >
                <span className='text-xs font-bold text-brand'>Q{i + 1}</span>
                <h3 className='mt-1 text-lg font-bold tracking-tight text-[var(--foreground)] sm:text-xl'>{item.q}</h3>
                <p className='mt-2 text-sm leading-relaxed text-[var(--muted-foreground)]'>
                  <span className='font-semibold text-[var(--foreground)]'>Now: </span>
                  {item.a}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* What Misaeng is today */}
      <section
        id='today'
        className='border-t border-[var(--border)] bg-[var(--background)] py-14 sm:py-20 md:py-24'
        aria-labelledby='today-heading'
      >
        <div className='mx-auto max-w-7xl px-4 sm:px-6 lg:px-8'>
          <div className='mx-auto max-w-3xl text-center'>
            <span className={EYEBROW}>Misaeng today</span>
            <h2 id='today-heading' className={H2}>
              One app for life in the U.S.
            </h2>
            <p className='mt-3 text-sm leading-relaxed text-[var(--muted-foreground)] sm:mt-4 sm:text-lg'>
              Live on iOS and Android, in 7 languages, with communities for every member.
            </p>
            <div className='mt-5 flex flex-wrap justify-center gap-1.5 sm:gap-2'>
              {COMMUNITIES.map((c) => (
                <span
                  key={c}
                  className='rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-medium text-[var(--foreground)]'
                >
                  {c}
                </span>
              ))}
            </div>
          </div>
          <div className='mt-10 grid gap-3 sm:mt-12 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3'>
            {TODAY.map((item) => (
              <div
                key={item.title}
                className='rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-5 transition hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-[0_16px_40px_-20px_rgba(15,23,42,0.3)]'
              >
                <div className='flex items-center gap-2.5'>
                  <span className='flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand/15 text-[11px] font-bold text-brand' aria-hidden>
                    ✓
                  </span>
                  <h3 className='text-base font-bold text-[var(--foreground)] sm:text-lg'>{item.title}</h3>
                </div>
                <p className='mt-2 text-sm leading-relaxed text-[var(--muted-foreground)]'>{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Who we help */}
      <section
        id='who-we-help'
        className='border-t border-[var(--border)] bg-[var(--surface)] py-14 sm:py-20 md:py-24'
        aria-labelledby='who-heading'
      >
        <div className='mx-auto max-w-7xl px-4 sm:px-6 lg:px-8'>
          <div className='mx-auto max-w-3xl text-center'>
            <span className={EYEBROW}>Who we help</span>
            <h2 id='who-heading' className={H2}>
              Wherever you are on the path,
              <br className='hidden sm:block' /> <span className='text-brand'>someone has been there.</span>
            </h2>
          </div>
          <div className='mt-10 grid gap-10 sm:mt-14 lg:grid-cols-3 lg:gap-8'>
            {PERSONAS.map(({ eyebrow, title, body, Mock }) => (
              <article key={eyebrow} className='flex flex-col'>
                <div className='text-center lg:text-left'>
                  <span className='inline-block rounded-full bg-brand/10 px-2.5 py-1 text-[11px] font-semibold text-brand'>{eyebrow}</span>
                  <h3 className='mt-3 text-xl font-bold tracking-tight text-[var(--foreground)] sm:text-2xl'>{title}</h3>
                  <p className='mt-2 text-sm leading-relaxed text-[var(--muted-foreground)]'>{body}</p>
                </div>
                <div className='mt-6 lg:mt-auto lg:pt-6'>
                  <Mock />
                </div>
              </article>
            ))}
          </div>
          <p className='mt-8 text-center text-xs text-[var(--muted-foreground)]'>
            Examples are illustrative. Names, posts and companies are not real.
          </p>
        </div>
      </section>

      {/* Values */}
      <section
        id='values'
        className='border-t border-[var(--border)] bg-[var(--background)] py-14 sm:py-20 md:py-24'
        aria-labelledby='values-heading'
      >
        <div className='mx-auto max-w-7xl px-4 sm:px-6 lg:px-8'>
          <div className='mx-auto max-w-3xl text-center'>
            <span className={EYEBROW}>What we stand for</span>
            <h2 id='values-heading' className={H2}>
              Four promises behind everything we build.
            </h2>
          </div>
          <div className='mt-10 grid gap-3 sm:mt-12 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4'>
            {VALUES.map((v) => (
              <div key={v.n} className='relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-5 sm:p-6'>
                <span className='text-3xl font-bold text-brand/25' aria-hidden>
                  {v.n}
                </span>
                <h3 className='mt-2 text-lg font-bold tracking-tight text-[var(--foreground)]'>{v.title}</h3>
                <p className='mt-2 text-sm leading-relaxed text-[var(--muted-foreground)]'>{v.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <AboutTeamSection members={members} />

      {/* Where we're going */}
      <section
        id='expansion'
        className='border-t border-[var(--border)] bg-[var(--surface)] py-14 sm:py-20 md:py-24'
        aria-labelledby='expansion-heading'
      >
        <div className='mx-auto max-w-7xl px-4 sm:px-6 lg:px-8'>
          <div className='overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface-elevated)] shadow-[0_20px_50px_-16px_rgba(15,23,42,0.18)]'>
            <div className='grid md:grid-cols-[1fr_1.1fr]'>
              <div className='relative aspect-[16/10] w-full md:aspect-auto md:min-h-[360px]'>
                <Image
                  src='/img/banner_1.png'
                  alt='New York City skyline'
                  fill
                  className='object-cover object-center'
                  sizes='(max-width: 768px) 100vw, 45vw'
                />
                <div className='absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent' />
                <div className='absolute bottom-4 left-4 right-4 text-white'>
                  <span className='rounded-full bg-brand px-3 py-1 text-xs font-semibold shadow-md'>New York City · Live now</span>
                  <p className='mt-2 text-sm font-medium text-white/90'>Jobs, visa and community already work nationwide.</p>
                </div>
              </div>
              <div className='p-5 sm:p-8 lg:p-10'>
                <span className={EYEBROW}>Where we&apos;re going</span>
                <h2 id='expansion-heading' className='mt-2 text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl'>
                  New York first—then up and down the East Coast.
                </h2>
                <p className='mt-3 text-sm leading-relaxed text-[var(--muted-foreground)] sm:text-base'>
                  Local housing, agents and city guides grow one region at a time, so each one is done properly.
                </p>
                <ol className='relative mt-6 space-y-4'>
                  <span aria-hidden className='absolute top-2 bottom-2 left-[7px] w-px bg-gradient-to-b from-brand via-brand/40 to-[var(--border)]' />
                  {EXPANSION.map((stop) => (
                    <li key={stop.region} className='relative flex items-center gap-3 pl-0'>
                      <span
                        aria-hidden
                        className={
                          stop.state === 'live'
                            ? 'relative z-10 h-[15px] w-[15px] shrink-0 rounded-full bg-brand shadow-[0_0_0_4px_rgb(var(--brand-rgb)/0.2)]'
                            : stop.state === 'progress'
                              ? 'relative z-10 h-[15px] w-[15px] shrink-0 rounded-full border-2 border-brand bg-[var(--surface-elevated)]'
                              : 'relative z-10 h-[15px] w-[15px] shrink-0 rounded-full border-2 border-[var(--border)] bg-[var(--surface-elevated)]'
                        }
                      />
                      <div className='flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3'>
                        <span className='font-bold text-[var(--foreground)]'>{stop.region}</span>
                        <span
                          className={
                            stop.state === 'next'
                              ? 'text-xs text-[var(--muted-foreground)]'
                              : 'text-xs font-semibold text-brand'
                          }
                        >
                          {stop.note}
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
                <Link
                  href='/roadmap'
                  className='mt-7 inline-flex items-center gap-1 text-sm font-semibold text-brand transition hover:text-brand-hover'
                >
                  See the full roadmap <span aria-hidden>→</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Contact & partner */}
      <section
        id='contact'
        className='border-t border-[var(--border)] bg-[var(--background)] py-12 sm:py-16'
        aria-labelledby='contact-heading'
      >
        <div className='mx-auto max-w-7xl px-4 sm:px-6 lg:px-8'>
          <div className='grid gap-4 md:grid-cols-2'>
            <div className='rounded-2xl bg-brand/[0.06] p-6 sm:p-8'>
              <span className={EYEBROW}>Partner with us</span>
              <h2 id='contact-heading' className='mt-2 text-xl font-bold tracking-tight text-[var(--foreground)] sm:text-2xl'>
                Universities, student groups, employers and landlords
              </h2>
              <p className='mt-2 text-sm leading-relaxed text-[var(--muted-foreground)]'>
                Let&apos;s help international students succeed in the U.S. together.
              </p>
              <Link
                href='/contact'
                className='mt-5 inline-flex min-h-[44px] items-center justify-center rounded-full bg-brand px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-brand/25 transition hover:bg-brand-hover active:scale-[0.98]'
              >
                Partner inquiry
              </Link>
            </div>
            <div className='rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-6 sm:p-8'>
              <span className={EYEBROW}>Office &amp; contact</span>
              <p className='mt-2 text-xl font-bold tracking-tight text-[var(--foreground)] sm:text-2xl'>Misaeng LLC</p>
              <p className='mt-2 text-sm text-[var(--muted-foreground)]'>45 Rockefeller Plaza, Fl 20, New York, NY 10111</p>
              <a
                href='mailto:info@misaeng.com'
                className='mt-5 inline-flex min-h-[44px] items-center justify-center rounded-full bg-[var(--foreground)] px-6 py-2.5 text-sm font-semibold text-[var(--background)] transition hover:opacity-90 active:scale-[0.98]'
              >
                info@misaeng.com
              </a>
            </div>
          </div>
        </div>
      </section>

      <FinalCta />
    </div>
  )
}
