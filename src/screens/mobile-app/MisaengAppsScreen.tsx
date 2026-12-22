'use client'

import Image from 'next/image'
import { useEffect, useState } from 'react'

import { AppStoreBadge, GooglePlayBadge } from '@components/StoreBadges'
import { MISAENG_APP_STORE_URL, MISAENG_PLAY_STORE_URL } from '@widgets/nyc/MisaengStoreButtons'

/** misaeng.com/mobile-app — one dark screen: icon, one line, store badges (+ QR on desktop). Owner 12-22 */
export function MisaengAppsScreen() {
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

  return (
    <div className='min-w-0 overflow-x-hidden bg-[var(--background)] px-4 py-6 sm:px-6 sm:py-10 lg:px-8'>
      <section className='relative mx-auto flex min-h-[calc(100svh-9rem)] max-w-6xl items-center justify-center overflow-hidden rounded-3xl bg-[#0f172a] px-6 py-16 text-center text-white sm:py-20'>
        <div
          className='pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_70%_at_50%_120%,rgb(var(--brand-rgb)/0.45),transparent)]'
          aria-hidden
        />
        <div className='relative'>
          <Image
            src='/img/app_icon.png'
            alt=''
            width={96}
            height={96}
            priority
            className='mx-auto size-20 rounded-[1.4rem] shadow-[0_20px_50px_-12px_rgb(var(--brand-rgb)/0.6)] ring-1 ring-white/10 sm:size-24 sm:rounded-[1.7rem]'
          />
          <h1 className='mt-7 text-3xl font-bold tracking-tight sm:text-5xl'>Get Misaeng—it&apos;s free</h1>
          <p className='mx-auto mt-4 max-w-md text-sm leading-relaxed text-white/70 sm:text-lg'>
            Join international students across the U.S. who start their day with Misaeng.
          </p>
          <div className='mt-9 flex flex-wrap items-center justify-center gap-3'>
            <AppStoreBadge href={MISAENG_APP_STORE_URL} className='ring-1 ring-white/15' />
            <GooglePlayBadge href={MISAENG_PLAY_STORE_URL} className='ring-1 ring-white/15' />
          </div>
          {qr && (
            <div className='mt-10 hidden flex-col items-center gap-3 lg:flex'>
              <img src={qr} alt='QR code to download the Misaeng app' className='size-24 rounded-xl bg-white p-1.5' />
              <p className='text-xs text-white/50'>Scan with your phone camera</p>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
