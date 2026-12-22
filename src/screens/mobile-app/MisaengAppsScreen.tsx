'use client'

import Image from 'next/image'
import { useEffect, useState } from 'react'

import { AppStoreBadge, GooglePlayBadge } from '@components/StoreBadges'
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

        <h1 className='mt-8 text-xl font-semibold tracking-tight text-white sm:text-3xl'>
          Misaeng speaks your language.
        </h1>
        <p className='mx-auto mt-3 max-w-md text-sm leading-relaxed text-white/60 sm:text-base'>
          The all-in-one app for international students in the U.S. Free on iOS and Android.
        </p>

        {/* Download: badges + QR grouped in one glass panel */}
        <div className='mx-auto mt-8 inline-flex items-stretch gap-4 rounded-3xl bg-white/[0.06] p-4 ring-1 ring-white/10 backdrop-blur-md sm:mt-9'>
          <div className='flex flex-row justify-center gap-3 lg:flex-col lg:[&>a]:w-full lg:[&>a]:justify-start'>
            <AppStoreBadge href={MISAENG_APP_STORE_URL} className='ring-1 ring-white/15 gap-3 rounded-xl px-4 py-2.5 sm:px-5 sm:py-3 [&>svg]:!size-7 [&>span]:text-[15px] [&>span>span:first-child]:!text-[11px] [&>span>span:last-child]:!text-[18px]' />
            <GooglePlayBadge href={MISAENG_PLAY_STORE_URL} className='ring-1 ring-white/15 gap-3 rounded-xl px-4 py-2.5 sm:px-5 sm:py-3 [&>svg]:!size-7 [&>span]:text-[15px] [&>span>span:first-child]:!text-[11px] [&>span>span:last-child]:!text-[18px]' />
          </div>
          {qr && (
            <>
              <span className='hidden w-px bg-white/10 lg:block' aria-hidden />
              <div className='hidden flex-col items-center justify-center gap-2 px-1 lg:flex'>
                <img src={qr} alt='QR code to download the Misaeng app' className='size-[132px] rounded-xl bg-white p-1.5' />
                <p className='text-xs font-medium tracking-wide text-white/55'>Scan to download</p>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  )
}
