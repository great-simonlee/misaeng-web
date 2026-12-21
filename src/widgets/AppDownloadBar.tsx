import Image from 'next/image'
import Link from 'next/link'

/** 회사 사이트 하단 고정 바 — 미생 앱 다운로드 유도 (/mobile-app) */
export function AppDownloadBar() {
  return (
    <aside
      className='fixed inset-x-0 bottom-0 z-[9990] bg-[#0f172a] shadow-[0_-8px_30px_rgba(15,23,42,0.35)]'
      aria-label='Download the Misaeng app'
    >
      <div className='mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5 sm:gap-4 sm:px-6 sm:py-3 lg:px-8'>
        <div className='flex min-w-0 items-center gap-2.5 sm:gap-3'>
          <span className='flex shrink-0'>
            <Image src='/img/app_icon.png' alt='' width={28} height={28} loading='eager' className='size-7 rounded-lg ring-2 ring-[#0f172a]' aria-hidden />
          </span>
          <div className='min-w-0'>
            <p className='truncate text-sm font-semibold text-white sm:text-[15px]'>Get the Misaeng app</p>
            <p className='hidden truncate text-xs text-white/65 sm:block'>
              Korean · English · Live on the App Store &amp; Google Play
            </p>
          </div>
        </div>

        <Link
          href='/mobile-app'
          className='inline-flex shrink-0 items-center justify-center rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-hover sm:px-5 sm:text-sm'
        >
          Download
        </Link>
      </div>
    </aside>
  )
}

/** 고정 바에 가려지지 않도록 페이지 맨 아래에 같은 높이만큼 비워 둔다 */
export function AppDownloadBarSpacer() {
  return <div className='h-14 bg-[#0b1220] sm:h-[68px]' aria-hidden />
}
