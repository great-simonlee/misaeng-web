'use client'

import Image from 'next/image'
import { useEffect, useState } from 'react'

import { AppStoreBadge, GooglePlayBadge } from '@components/StoreBadges'
import { MISAENG_APP_STORE_URL, MISAENG_PLAY_STORE_URL } from '@widgets/nyc/MisaengStoreButtons'

export type MobileAppStats = { members: number; postings: number; new7d: number }

const fmt = (n: number) => n.toLocaleString('en-US')

/** Inline icons (24×24, stroke) */
const ICONS = {
  briefcase: 'M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 9a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 13h18',
  passport: 'M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM9 17h6',
  chat: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12zM8.5 12h.01M12 12h.01M15.5 12h.01',
  home: 'M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z',
  check: 'm5 12 5 5L20 7',
} as const

function Icon({ name, className }: { name: keyof typeof ICONS; className?: string }) {
  return (
    <svg viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.8' strokeLinecap='round' strokeLinejoin='round' className={className} aria-hidden>
      <path d={ICONS[name]} />
    </svg>
  )
}

const FEATURES = [
  {
    icon: 'briefcase',
    title: 'Internships & jobs',
    body: 'New internship, new-grad and experienced roles every morning, summarized in your language, with visa history for every company.',
  },
  {
    icon: 'passport',
    title: 'Visa, made clear',
    body: 'OPT, STEM OPT, H-1B and green-card news from USCIS, plus which companies actually sponsor, from Department of Labor data.',
  },
  {
    icon: 'star',
    title: 'Reviews & coffee chats',
    body: 'Real interview reviews, and coffee chats with verified members already working where you want to be.',
  },
  {
    icon: 'home',
    title: 'Housing & roommates',
    body: 'Rentals with New York–licensed agents, roommates and sublets from students you can trust.',
  },
  {
    icon: 'chat',
    title: 'Your community',
    body: 'Korean, Vietnamese, Chinese, Taiwanese, Japanese, Thai and Global communities. Ask anything, in your language.',
  },
  {
    icon: 'bell',
    title: 'Alerts that matter',
    body: 'Push alerts for new postings, visa news and replies—in the language you read best.',
  },
] as const

const LANGUAGES = [
  { hello: 'Hello', name: 'English' },
  { hello: '안녕하세요', name: '한국어' },
  { hello: 'Xin chào', name: 'Tiếng Việt' },
  { hello: '你好', name: '简体中文' },
  { hello: '你好', name: '繁體中文' },
  { hello: 'こんにちは', name: '日本語' },
  { hello: 'สวัสดี', name: 'ไทย' },
]

const STEPS = [
  { title: 'Download', body: 'Free on the App Store and Google Play.' },
  { title: 'Pick your community', body: 'Choose your community and app language—you can change both later.' },
  { title: 'Verify and unlock', body: 'Verify your school or work email to post, review and join coffee chats.' },
]

function useAppQr() {
  const [qr, setQr] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    import('qrcode')
      .then(({ default: QRCode }) =>
        QRCode.toDataURL(`${window.location.origin}/app`, { margin: 1, width: 280, color: { dark: '#0f172a', light: '#ffffff' } })
      )
      .then((url) => alive && setQr(url))
      .catch(() => null)
    return () => {
      alive = false
    }
  }, [])
  return qr
}

function StoreBadges({ className }: { className?: string }) {
  return (
    <div className={`flex flex-wrap items-center gap-2.5 ${className ?? ''}`}>
      <AppStoreBadge href={MISAENG_APP_STORE_URL} />
      <GooglePlayBadge href={MISAENG_PLAY_STORE_URL} />
    </div>
  )
}

/** A phone drawn in HTML: the app's home, in English */
function PhonePreview({ stats }: { stats: MobileAppStats | null }) {
  const rows = [
    { icon: 'briefcase', title: 'Jobs', sub: 'Summarized in your language' },
    { icon: 'passport', title: 'Visa', sub: 'OPT · H-1B · Green card' },
    { icon: 'home', title: 'Housing', sub: 'Licensed agents · Roommates' },
    { icon: 'chat', title: 'Community', sub: 'Ask in your language' },
  ] as const
  return (
    <div className='relative mx-auto w-[260px] sm:w-[290px]'>
      <div className='absolute -inset-8 rounded-full bg-[radial-gradient(circle,rgb(var(--brand-rgb)/0.28),transparent_65%)] blur-2xl' aria-hidden />
      <div className='relative rounded-[2.6rem] bg-[#0f172a] p-2.5 shadow-[0_40px_80px_-30px_rgba(15,23,42,0.55)]'>
        <div className='overflow-hidden rounded-[2.1rem] bg-[#f8fafc]'>
          {/* status bar */}
          <div className='flex items-center justify-between px-6 pt-3 text-[10px] font-semibold text-[#0f172a]'>
            <span>9:41</span>
            <span className='h-4 w-16 rounded-full bg-[#0f172a]' aria-hidden />
            <span className='flex gap-0.5' aria-hidden>
              <span className='h-2 w-3 rounded-[2px] bg-[#0f172a]' />
            </span>
          </div>
          {/* app header */}
          <div className='flex items-center justify-between px-4 pt-3'>
            <span className='flex items-center gap-1'>
              <Image src='/img/ms_logo.png' alt='' width={24} height={24} className='h-5 w-auto' />
              <span className='text-[13px] font-bold tracking-tight text-brand'>Misaeng</span>
            </span>
            <span className='rounded-full bg-white px-2 py-0.5 text-[9px] font-semibold text-[#334155] ring-1 ring-black/5'>New York</span>
          </div>
          <div className='px-4 pt-3'>
            <p className='text-[13px] font-bold text-[#0f172a]'>Good morning 👋</p>
            <p className='text-[10px] text-[#64748b]'>Here&apos;s what&apos;s new for you today</p>
          </div>
          {/* highlight */}
          <div className='mx-4 mt-3 rounded-2xl bg-[linear-gradient(135deg,#ff7a3d,#f64310)] p-3.5 text-white shadow-lg shadow-orange-500/20'>
            <p className='text-[9px] font-semibold uppercase tracking-widest opacity-80'>This week</p>
            <p className='mt-1 text-2xl font-bold leading-none'>{stats ? fmt(stats.new7d) : '500+'}</p>
            <p className='mt-1 text-[10.5px] font-medium opacity-90'>new internships & jobs</p>
          </div>
          {/* rows */}
          <div className='mt-3 space-y-2 px-4 pb-3'>
            {rows.map((r) => (
              <div key={r.title} className='flex items-center gap-2.5 rounded-xl bg-white p-2.5 ring-1 ring-black/5'>
                <span className='flex size-7 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-subtle)] text-brand'>
                  <Icon name={r.icon} className='size-4' />
                </span>
                <span className='min-w-0'>
                  <span className='block text-[11px] font-semibold text-[#0f172a]'>{r.title}</span>
                  <span className='block truncate text-[9.5px] text-[#64748b]'>{r.sub}</span>
                </span>
              </div>
            ))}
          </div>
          {/* tab bar */}
          <div className='flex justify-around border-t border-black/5 bg-white px-4 pt-2 pb-4 text-[#94a3b8]' aria-hidden>
            {(['home', 'briefcase', 'chat', 'bell'] as const).map((n, i) => (
              <Icon key={n} name={n} className={`size-4 ${i === 0 ? 'text-brand' : ''}`} />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

/** misaeng.com/mobile-app — the Misaeng app (7 languages) */
export function MisaengAppsScreen({ stats }: { stats: MobileAppStats | null }) {
  const qr = useAppQr()
  const proof = [
    { value: stats ? fmt(stats.members) : null, label: 'members' },
    { value: stats ? fmt(stats.postings) : null, label: 'open roles' },
    { value: '7', label: 'languages' },
  ].filter((p) => p.value)

  return (
    <div className='min-w-0 overflow-x-hidden bg-[var(--background)]'>
      {/* ─── Hero ─── */}
      <section className='relative overflow-hidden bg-[var(--surface)]'>
        <div
          className='pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_60%_at_80%_0%,rgb(var(--brand-rgb)/0.16),transparent)]'
          aria-hidden
        />
        <div className='relative mx-auto grid max-w-6xl items-center gap-12 px-4 pt-10 pb-14 sm:px-6 sm:pt-14 sm:pb-20 lg:grid-cols-[1.1fr_1fr] lg:px-8 lg:pt-20 lg:pb-24'>
          <div className='text-center lg:text-left'>
            <p className='text-[11px] font-semibold uppercase tracking-[0.2em] text-brand'>The Misaeng app</p>
            <h1 className='mt-3 text-[2.1rem] font-bold leading-[1.08] tracking-tight text-[var(--foreground)] sm:mt-4 sm:text-5xl lg:text-[3.4rem]'>
              Your life in the U.S.,
              <br />
              <span className='text-brand'>in your language.</span>
            </h1>
            <p className='mx-auto mt-5 max-w-xl text-base leading-relaxed text-[var(--muted-foreground)] sm:text-lg lg:mx-0'>
              Jobs, visa, housing and community for international students and young professionals—one free app on iOS and
              Android.
            </p>

            <div className='mt-7 flex flex-col items-center gap-5 sm:flex-row sm:justify-center lg:justify-start'>
              <StoreBadges className='justify-center' />
              {qr && (
                <div className='hidden items-center gap-3 rounded-2xl bg-white p-2 pr-4 ring-1 ring-black/[0.06] lg:flex'>
                  <img src={qr} alt='QR code to download the Misaeng app' className='size-16 rounded-lg' />
                  <p className='text-xs leading-snug text-[var(--muted-foreground)]'>
                    Scan with your
                    <br />
                    phone camera
                  </p>
                </div>
              )}
            </div>

            {proof.length > 0 && (
              <dl className='mt-9 flex justify-center gap-8 sm:gap-12 lg:justify-start'>
                {proof.map((p) => (
                  <div key={p.label}>
                    <dt className='sr-only'>{p.label}</dt>
                    <dd className='text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-3xl'>{p.value}</dd>
                    <dd className='mt-0.5 text-xs font-medium text-[var(--muted-foreground)] sm:text-sm'>{p.label}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>

          <PhonePreview stats={stats} />
        </div>
      </section>

      {/* ─── Languages ─── */}
      <section className='border-y border-[var(--border)] bg-[var(--background)] py-8 sm:py-10'>
        <div className='mx-auto max-w-6xl px-4 sm:px-6 lg:px-8'>
          <p className='text-center text-xs font-semibold uppercase tracking-[0.2em] text-[var(--muted-foreground)]'>
            One app, seven languages
          </p>
          <ul className='mt-5 flex flex-wrap justify-center gap-2.5'>
            {LANGUAGES.map((l) => (
              <li
                key={l.name}
                className='flex items-baseline gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-4 py-2 shadow-sm'
              >
                <span className='text-sm font-bold text-[var(--foreground)]'>{l.hello}</span>
                <span className='text-xs text-[var(--muted-foreground)]'>{l.name}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ─── Features ─── */}
      <section className='bg-[var(--surface)] py-14 sm:py-20'>
        <div className='mx-auto max-w-6xl px-4 sm:px-6 lg:px-8'>
          <div className='mx-auto max-w-2xl text-center'>
            <h2 className='text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-4xl'>Everything in one place</h2>
            <p className='mt-3 text-base text-[var(--muted-foreground)] sm:text-lg'>
              No more jumping between job boards, group chats and visa forums.
            </p>
          </div>
          <ul className='mt-10 grid gap-4 sm:mt-12 sm:grid-cols-2 lg:grid-cols-3'>
            {FEATURES.map((f) => (
              <li
                key={f.title}
                className='rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg'
              >
                <span className='flex size-11 items-center justify-center rounded-xl bg-[var(--brand-subtle)] text-brand'>
                  <Icon name={f.icon} className='size-5' />
                </span>
                <h3 className='mt-4 text-lg font-bold tracking-tight text-[var(--foreground)]'>{f.title}</h3>
                <p className='mt-2 text-sm leading-relaxed text-[var(--muted-foreground)]'>{f.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ─── Get started ─── */}
      <section className='bg-[var(--background)] py-14 sm:py-20'>
        <div className='mx-auto max-w-6xl px-4 sm:px-6 lg:px-8'>
          <h2 className='text-center text-2xl font-bold tracking-tight text-[var(--foreground)] sm:text-4xl'>
            Start in a minute
          </h2>
          <ol className='mt-10 grid gap-4 sm:mt-12 sm:grid-cols-3'>
            {STEPS.map((s, i) => (
              <li key={s.title} className='relative rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-6 shadow-sm'>
                <span className='flex size-9 items-center justify-center rounded-full bg-brand text-sm font-bold text-white'>{i + 1}</span>
                <h3 className='mt-4 text-lg font-bold tracking-tight text-[var(--foreground)]'>{s.title}</h3>
                <p className='mt-2 text-sm leading-relaxed text-[var(--muted-foreground)]'>{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ─── Final CTA ─── */}
      <section className='px-4 pb-16 sm:px-6 sm:pb-24 lg:px-8'>
        <div className='relative mx-auto max-w-6xl overflow-hidden rounded-3xl bg-[#0f172a] px-6 py-12 text-center text-white sm:px-12 sm:py-16'>
          <div
            className='pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_80%_at_50%_120%,rgb(var(--brand-rgb)/0.45),transparent)]'
            aria-hidden
          />
          <div className='relative'>
            <Image src='/img/app_icon.png' alt='' width={64} height={64} className='mx-auto size-16 rounded-2xl ring-1 ring-white/10' />
            <h2 className='mt-5 text-2xl font-bold tracking-tight sm:text-4xl'>Get Misaeng—it&apos;s free</h2>
            <p className='mx-auto mt-3 max-w-md text-sm text-white/70 sm:text-base'>
              Join international students across the U.S. who start their day with Misaeng.
            </p>
            <StoreBadges className='mt-7 justify-center' />
          </div>
        </div>
      </section>
    </div>
  )
}
