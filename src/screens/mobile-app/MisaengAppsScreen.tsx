'use client'

import Image from 'next/image'
import { useEffect, useState } from 'react'

import { MISAENG_APP_STORE_URL, MISAENG_PLAY_STORE_URL } from '@widgets/nyc/MisaengStoreButtons'

/** "Hello" in the app's 7 languages, cycled Apple-style */
const GREETINGS = [
  { word: 'Hello', lang: 'English', code: 'en' },
  { word: '안녕하세요', lang: '한국어', code: 'ko' },
  { word: 'Xin chào', lang: 'Tiếng Việt', code: 'vi' },
  { word: '你好', lang: '简体中文', code: 'zh-Hans' },
  { word: '您好', lang: '繁體中文', code: 'zh-Hant' },
  { word: 'こんにちは', lang: '日本語', code: 'ja' },
  { word: 'สวัสดี', lang: 'ไทย', code: 'th' },
]

const CYCLE_MS = 2400

/** misaeng.com/mobile-app — one full-screen dark page: greetings in 7 languages, store badges, QR (owner 12-22) */
export function MisaengAppsScreen() {
  const [qr, setQr] = useState<string | null>(null)
  const [i, setI] = useState(0)

  useEffect(() => {
    let alive = true
    import('qrcode')
      .then(({ default: QRCode }) =>
        QRCode.toDataURL(`${window.location.origin}/app`, { margin: 1, width: 280, color: { dark: '#0b1120', light: '#ffffff' } })
      )
      .then((url) => alive && setQr(url))
      .catch(() => null)
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const id = window.setInterval(() => setI((n) => (n + 1) % GREETINGS.length), CYCLE_MS)
    return () => window.clearInterval(id)
  }, [])

  return (
    <section className='relative isolate flex min-h-[calc(100svh-3.5rem)] w-full items-center justify-center overflow-hidden bg-[#0b1120] px-4 py-16 text-center text-white sm:min-h-[calc(100svh-4rem)]'>
      {/* Background: deep navy, warm glow from below, faint grid, soft vignette */}
      <div className='pointer-events-none absolute inset-0 -z-10' aria-hidden>
        <div className='absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_115%,rgb(var(--brand-rgb)/0.55),transparent_70%)]' />
        <div className='absolute left-1/2 top-[-20%] h-[60vh] w-[80vw] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(99,102,241,0.14),transparent)] blur-3xl' />
        <div className='absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.035)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.035)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_70%_60%_at_50%_45%,black,transparent)]' />
        <div className='absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(0,0,0,0.45))]' />
      </div>

      <div className='relative w-full max-w-3xl'>
        <Image
          src='/img/app_icon.png'
          alt=''
          width={112}
          height={112}
          priority
          className='mx-auto size-20 rounded-[1.4rem] shadow-[0_24px_60px_-12px_rgb(var(--brand-rgb)/0.7)] ring-1 ring-white/10 sm:size-24 sm:rounded-[1.7rem]'
        />

        {/* Rotating greeting */}
        <div className='relative mt-10 h-[4.5rem] sm:mt-12 sm:h-[7rem] lg:h-[8.5rem]' aria-live='off'>
          {GREETINGS.map((g, n) => (
            <span
              key={g.code}
              lang={g.code}
              aria-hidden={n !== i}
              className={`absolute inset-0 flex items-center justify-center whitespace-nowrap bg-[linear-gradient(180deg,#ffffff_20%,rgba(255,255,255,0.65))] bg-clip-text text-[3.4rem] font-semibold leading-none tracking-tight text-transparent transition-all duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] sm:text-[5.5rem] lg:text-[7rem] ${
                n === i ? 'translate-y-0 opacity-100 blur-0' : 'translate-y-3 opacity-0 blur-md'
              }`}
            >
              {g.word}
            </span>
          ))}
        </div>

        {/* Language indicator */}
        <div className='mt-5 flex items-center justify-center gap-1.5' aria-hidden>
          {GREETINGS.map((g, n) => (
            <span
              key={g.code}
              className={`h-1 rounded-full transition-all duration-500 ${n === i ? 'w-6 bg-brand' : 'w-1.5 bg-white/25'}`}
            />
          ))}
        </div>
        <p className='mt-3 h-5 text-sm font-medium text-white/55'>{GREETINGS[i].lang}</p>

        <h1 className='mt-9 text-[1.75rem] font-semibold leading-tight tracking-[-0.02em] text-white sm:text-[2.6rem]'>
          Misaeng speaks{' '}
          <span className='bg-[linear-gradient(90deg,#ff9a5c,#f64310)] bg-clip-text text-transparent'>your language.</span>
        </h1>
        <p className='mx-auto mt-3 max-w-xl text-[15px] leading-relaxed text-white/60 [text-wrap:balance] sm:text-lg'>
          The all-in-one app for international students in the U.S.
        </p>
        <p className='mt-4 flex items-center justify-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/40'>
          <span>Free</span>
          <span className='size-1 rounded-full bg-white/25' aria-hidden />
          <span>iOS &amp; Android</span>
          <span className='size-1 rounded-full bg-white/25' aria-hidden />
          <span>7 languages</span>
        </p>

        {/* Download: store buttons + QR in one glass panel */}
        <div className='relative mx-auto mt-10 inline-flex items-center gap-5 rounded-[1.75rem] bg-[linear-gradient(180deg,rgba(255,255,255,0.09),rgba(255,255,255,0.03))] p-3 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.8)] ring-1 ring-white/[0.12] backdrop-blur-xl sm:p-4 lg:pr-5'>
          <span className='pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent' aria-hidden />
          <div className='flex flex-col gap-2.5 sm:flex-row lg:flex-col'>
            <a
              href={MISAENG_APP_STORE_URL}
              target='_blank'
              rel='noopener noreferrer'
              aria-label='Download on the App Store'
              className='group flex min-w-[200px] items-center gap-3 rounded-2xl bg-white px-5 py-3 text-left text-[#0b1120] shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.98]'
            >
              <svg viewBox='0 0 24 24' className='size-7 fill-current' aria-hidden>
                <path d='M16.37 1.43c0 1.14-.42 2.2-1.25 3.04-.9.9-1.98 1.42-3.15 1.33-.15-1.1.42-2.27 1.22-3.07.9-.9 2.17-1.44 3.18-1.3zM20.5 17.2c-.55 1.27-.81 1.84-1.52 2.96-.99 1.56-2.38 3.5-4.1 3.51-1.53.02-1.93-1-4-.98-2.08.01-2.51 1-4.04.98-1.72-.02-3.04-1.77-4.03-3.33C.05 16.98-.25 11.85 1.6 9.06c1.3-1.98 3.36-3.14 5.3-3.14 1.97 0 3.21 1.08 4.84 1.08 1.58 0 2.54-1.08 4.82-1.08 1.72 0 3.55.94 4.85 2.56-4.26 2.33-3.57 8.42-.91 9.72z' />
              </svg>
              <span className='leading-none'>
                <span className='block text-[11px] font-medium text-[#0b1120]/60'>Download on the</span>
                <span className='mt-1 block text-lg font-semibold tracking-tight'>App Store</span>
              </span>
            </a>
            <a
              href={MISAENG_PLAY_STORE_URL}
              target='_blank'
              rel='noopener noreferrer'
              aria-label='Get it on Google Play'
              className='group flex min-w-[200px] items-center gap-3 rounded-2xl bg-white/[0.08] px-5 py-3 text-left text-white ring-1 ring-white/15 transition hover:-translate-y-0.5 hover:bg-white/[0.12] active:scale-[0.98]'
            >
              <svg viewBox='0 0 24 24' className='size-7' aria-hidden>
                <path fill='#34A853' d='M3.6 1.8 13.8 12 3.6 22.2c-.4-.2-.6-.7-.6-1.2V3c0-.5.2-1 .6-1.2z' />
                <path fill='#FBBC04' d='m17.2 15.4-3.4-3.4 3.4-3.4 3.9 2.2c1.1.6 1.1 1.8 0 2.4z' />
                <path fill='#4285F4' d='M17.2 15.4 13.8 12 3.6 22.2c.4.2.9.2 1.4-.1z' />
                <path fill='#EA4335' d='M17.2 8.6 5 1.9c-.5-.3-1-.3-1.4-.1L13.8 12z' />
              </svg>
              <span className='leading-none'>
                <span className='block text-[11px] font-medium uppercase tracking-wide text-white/60'>Get it on</span>
                <span className='mt-1 block text-lg font-semibold tracking-tight'>Google Play</span>
              </span>
            </a>
          </div>
          {qr && (
            <div className='hidden items-center gap-4 lg:flex'>
              <span className='h-24 w-px bg-white/10' aria-hidden />
              <div className='flex flex-col items-center gap-2'>
                <div className='rounded-2xl bg-white p-2 shadow-[0_0_0_6px_rgba(255,255,255,0.04)]'>
                  <img src={qr} alt='QR code to download the Misaeng app' className='size-[116px]' />
                </div>
                <p className='text-[11px] font-medium tracking-wide text-white/50'>Scan with your camera</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
