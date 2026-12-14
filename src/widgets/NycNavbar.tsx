'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { UserAvatar } from '@components'
import { useAuth } from '@hooks/useAuth'
import { useSupportConfig } from '@lib/support/client'
import { useCity, useCityInfo, useCityPath } from '@hooks/useCity'
import { cn } from '@lib'
import { BRAND_CONFIG } from '@lib/brand'
import { cityLoginPath } from '@lib/constants/cities'
import { useT } from '@lib/i18n/client'
import { LanguageMenu } from '@widgets/LanguageMenu'
import { CitySelectModal } from '@widgets/nyc/CitySelectModal'
import { AppHandoffButton } from '@components/AppHandoff'
import { marketUnreadCount } from '@lib/marketplace/inquiries.client'
import { byBrand, MISAENG_DESIGN } from '@lib/brand/design'
import { FEED_WEB } from '@lib/community/feedWeb'

/** 문구: nav.links.<key> */
const NAV_LINKS = [
  // 하우징 includes 룸메이트·서블렛 on Misaeng (owner 11-23, like the app's Housing tab)
  { path: '/housing', key: 'housing', also: ['/roommate'] },
  { path: '/food', key: 'food' },
  { path: '/marketplace', key: 'marketplace' },
  { path: '/status', key: 'status' },
  { path: '/job-review', key: 'jobReview' },
  { path: '/roommate', key: 'roommate', ellieoOnly: true },
  // 피드 (owner 12-10): NEXT_PUBLIC_FEED_WEB=1 → 피드 (/feed, board 'feed') instead of 질문·자유
  FEED_WEB ? { path: '/feed', key: 'feed' } : { path: '/anonymous', key: 'anonymous' },
] as const

/** 문구: nav.account.<key> */
const ACCOUNT_LINKS = [
  { path: '/me', key: 'me', match: 'exact' as const },
  { path: '/me/posts', key: 'myPosts', match: 'prefix' as const },
  {
    path: '/me/likes',
    key: 'myLikes',
    match: 'prefix' as const,
  },
] as const

/** 중고거래 문의 목록 on the web (Misaeng only, owner 11-23; the conversations themselves are app only since 12-14) */
const MARKET_INBOX_LINK = { path: '/me/market', key: 'marketInbox', match: 'prefix' as const }

/** Shown when the 문의/건의 switch is on (support settings inquiry.enabled). */
const INQUIRY_LINK = { path: '/me/inquiries', key: 'inquiries', match: 'prefix' as const }

const TEAM_ACCOUNT_LINKS = [
  {
    path: '/team/credit-reviews',
    key: 'creditReviews',
    match: 'prefix' as const,
  },
] as const

const MOBILE_HEADER_HEIGHT_CLASS = 'top-14 sm:top-16'

export function NycNavbar() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [cityOpen, setCityOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const accountRef = useRef<HTMLDivElement>(null)
  const accountButtonRef = useRef<HTMLButtonElement>(null)
  const [accountMenuStyle, setAccountMenuStyle] = useState<{
    top: number
    right: number
  } | null>(null)
  const pathname = usePathname()
  const city = useCity()
  const cityInfo = useCityInfo()
  const href = useCityPath()
  const { user, loading, avatarURL, displayName, avatarName, isMisaengUser } = useAuth()
  const t = useT('nav')
  const tCommon = useT('common')
  const navLinks = NAV_LINKS.filter((item) => !('ellieoOnly' in item && item.ellieoOnly && MISAENG_DESIGN)).map((item) => ({
    ...item,
    label: t(`links.${item.key}`),
    href: href(item.path),
    also: 'also' in item && MISAENG_DESIGN ? item.also.map((path) => href(path)) : [],
  }))
  const supportConfig = useSupportConfig()
  const baseAccountLinks = [
    ...ACCOUNT_LINKS,
    ...(MISAENG_DESIGN ? [MARKET_INBOX_LINK] : []),
    ...(supportConfig?.inquiries ? [INQUIRY_LINK] : []),
  ]
  // 중고거래 안 읽은 메시지: avatar dot + count on the menu row (checked on each page and every minute)
  const [marketUnread, setMarketUnread] = useState(0)
  useEffect(() => {
    if (!user || !MISAENG_DESIGN) return
    let alive = true
    const check = () => void marketUnreadCount().then((n) => alive && setMarketUnread(n)).catch(() => {})
    const first = window.setTimeout(check, 0)
    const timer = window.setInterval(check, 60000)
    return () => {
      alive = false
      window.clearTimeout(first)
      window.clearInterval(timer)
    }
  }, [user, pathname])
  const accountMenuLinks = (
    isMisaengUser
      ? [...baseAccountLinks, ...TEAM_ACCOUNT_LINKS]
      : baseAccountLinks
  ).map((item) => ({
    ...item,
    label: t(`account.${item.key}`),
    href: href(item.path),
  }))
  const [navPath, setNavPath] = useState(pathname)
  if (pathname !== navPath) {
    setNavPath(pathname)
    setMobileOpen(false)
    setAccountOpen(false)
    setCityOpen(false)
  }

  useEffect(() => {
    setTimeout(() => setMounted(true), 0)
  }, [])

  useEffect(() => {
    if (!mobileOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [mobileOpen])

  useEffect(() => {
    if (!accountOpen) return

    function updateAccountMenuPosition() {
      const button = accountButtonRef.current
      if (!button) return
      const rect = button.getBoundingClientRect()
      setAccountMenuStyle({
        top: rect.bottom + 8,
        right: Math.max(8, window.innerWidth - rect.right),
      })
    }

    updateAccountMenuPosition()
    window.addEventListener('resize', updateAccountMenuPosition)
    window.addEventListener('scroll', updateAccountMenuPosition, true)

    function onPointerDown(e: MouseEvent | TouchEvent) {
      const root = accountRef.current
      const menu = document.getElementById('nyc-account-menu')
      const target = e.target
      if (!(target instanceof Node)) return
      if (root?.contains(target) || menu?.contains(target)) return
      setAccountOpen(false)
    }

    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setAccountOpen(false)
    }

    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('touchstart', onPointerDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('resize', updateAccountMenuPosition)
      window.removeEventListener('scroll', updateAccountMenuPosition, true)
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('touchstart', onPointerDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [accountOpen])

  useEffect(() => {
    if (accountOpen) return
    setTimeout(() => setAccountMenuStyle(null), 0)
  }, [accountOpen])

  function isActive(href: string) {
    return pathname === href || pathname.startsWith(`${href}/`)
  }

  function isAccountActive(href: string, match: 'exact' | 'prefix') {
    return match === 'exact' ? pathname === href : isActive(href)
  }

  const accountMenuOverlay =
    mounted &&
    typeof document !== 'undefined' &&
    accountOpen &&
    accountMenuStyle &&
    createPortal(
      <div
        id='nyc-account-menu'
        role='menu'
        aria-label={t('accountMenu')}
        style={{
          position: 'fixed',
          top: accountMenuStyle.top,
          right: accountMenuStyle.right,
          zIndex: 10001,
        }}
        className='hidden min-w-[12.5rem] rounded-xl border border-[var(--border)] bg-white py-1 shadow-[0_8px_30px_rgba(15,23,42,0.12)] xl:block'
      >
        {accountMenuLinks.map(({ href, label, match, key }) => (
          <Link
            key={href}
            href={href}
            role='menuitem'
            onClick={() => setAccountOpen(false)}
            className={cn(
              'flex h-10 items-center whitespace-nowrap px-3.5 text-sm font-medium transition hover:bg-[var(--surface)]',
              isAccountActive(href, match)
                ? 'bg-brand/[0.08] font-semibold text-brand'
                : 'text-[var(--foreground)]',
            )}
          >
            {label}
            {key === 'marketInbox' && marketUnread > 0 ? <UnreadPill count={marketUnread} /> : null}
          </Link>
        ))}
      </div>,
      document.body,
    )

  const mobileMenuOverlay =
    mounted &&
    typeof document !== 'undefined' &&
    createPortal(
      mobileOpen ? (
        <>
          <button
            type='button'
            aria-label={t('closeMenu')}
            className={cn(
              'fixed inset-x-0 bottom-0 z-[9998] bg-black/60 xl:hidden',
              MOBILE_HEADER_HEIGHT_CLASS,
            )}
            onClick={() => setMobileOpen(false)}
          />
          <div
            className={cn(
              'fixed inset-x-0 max-h-[calc(100dvh-3.5rem)] w-full overflow-y-auto rounded-b-2xl border-t border-[var(--border)] bg-white shadow-xl sm:max-h-[calc(100dvh-4rem)] xl:hidden',
              MOBILE_HEADER_HEIGHT_CLASS,
            )}
            style={{ zIndex: 9999 }}
            aria-label={t('mobileMenuAria', { city: cityInfo.shortLabel })}
          >
            <nav
              className='flex flex-col px-2 py-2 pb-4'
              aria-label={t('mobileMenuAria', { city: cityInfo.shortLabel })}
            >
              <div className='flex flex-col px-1'>
                <Link
                  href={href()}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    'flex h-11 items-center rounded-xl px-3 text-[15px] font-medium touch-manipulation active:bg-[var(--surface)]',
                    pathname === href()
                      ? 'bg-brand/[0.08] font-semibold text-brand'
                      : 'text-[var(--foreground)]',
                  )}
                >
                  {t('communityHome')}
                </Link>
                {navLinks.map(({ href: itemHref, label, also }) => (
                  <Link
                    key={itemHref}
                    href={itemHref}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      'flex h-11 items-center rounded-xl px-3 text-[15px] font-medium touch-manipulation active:bg-[var(--surface)]',
                      (isActive(itemHref) || also.some(isActive))
                        ? 'bg-brand/[0.08] font-semibold text-brand'
                        : 'text-[var(--foreground)]',
                    )}
                  >
                    {label}
                  </Link>
                ))}
              </div>

              <LanguageMenu
                variant='list'
                className='mx-1 mt-2 border-t border-[var(--border)] pt-2 sm:hidden'
              />

              <div className='mx-1 mt-2 border-t border-[var(--border)] pt-2'>
                {!loading && user ? (
                  accountMenuLinks.map(({ href, label, match, key }) => (
                    <Link
                      key={href}
                      href={href}
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        'flex h-11 items-center rounded-xl px-3 text-[15px] font-medium touch-manipulation active:bg-[var(--surface)]',
                        isAccountActive(href, match)
                          ? 'bg-brand/[0.08] font-semibold text-brand'
                          : 'text-[var(--foreground)]',
                      )}
                    >
                      {label}
                      {key === 'marketInbox' && marketUnread > 0 ? <UnreadPill count={marketUnread} /> : null}
                    </Link>
                  ))
                ) : (
                  <Link
                    href={cityLoginPath(city, pathname)}
                    onClick={() => setMobileOpen(false)}
                    className='flex h-11 w-full items-center justify-center rounded-xl border border-[var(--border)] text-[15px] font-semibold text-[var(--foreground)] touch-manipulation active:bg-[var(--surface)]'
                  >
                    {t('login')}
                  </Link>
                )}
              </div>
            </nav>
          </div>
        </>
      ) : null,
      document.body,
    )

  return (
    <>
      <header
        className={cn(
          byBrand('fixed top-0 left-0 right-0 z-[10000] overflow-visible border-b border-black/[0.06]', 'fixed top-0 left-0 right-0 z-[10000] overflow-visible border-b border-[var(--border)]'),
          mobileOpen
            ? 'bg-[var(--background)]'
            : byBrand('bg-white/85 backdrop-blur-xl backdrop-saturate-150 supports-[backdrop-filter]:bg-white/70', 'bg-[var(--background)]/95 backdrop-blur supports-[backdrop-filter]:bg-[var(--background)]/80'),
        )}
      >
        <div className='relative mx-auto grid h-14 w-full max-w-7xl min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 px-4 sm:h-16 sm:gap-3 sm:px-6 lg:px-8'>
          {/* 로고 | 핀 + 도시 ▾ (Ellieo 헤더와 같은 구성) */}
          <div className='flex min-h-[44px] shrink-0 items-center gap-2 justify-self-start sm:gap-2.5'>
            <Link
              href={href()}
              className='relative flex items-center transition-opacity active:opacity-80'
              aria-label={t('homeAria', { city: cityInfo.shortLabel })}
            >
              <Image
                src={BRAND_CONFIG.assets.banner.src}
                alt={t('brandCity', {
                  brand: BRAND_CONFIG.name,
                  city: cityInfo.shortLabel,
                })}
                width={126}
                height={36}
                className='h-6 w-auto max-w-[96px] object-contain sm:h-[2.025rem] sm:max-w-none'
                priority
              />
              {/* Misaeng logo is a USPTO registered mark */}
              <sup
                className={byBrand(
                  // tucked against the wordmark's top-right instead of floating above it
                  'ml-px self-start text-[8px] font-semibold leading-none text-[var(--muted)] [vertical-align:0] mt-[3px] sm:mt-[5px] sm:text-[9px]',
                  'ml-0.5 self-start text-[9px] font-semibold text-[var(--muted)]',
                )}
              >
                ®
              </sup>
            </Link>
            <span className='h-5 w-px bg-black/10' aria-hidden />
            <button
              type='button'
              onClick={() => setCityOpen(true)}
              className='inline-flex min-h-[36px] items-center gap-1 whitespace-nowrap text-[13px] font-medium text-[var(--muted-foreground)] touch-manipulation transition hover:text-[var(--foreground)]'
              aria-haspopup='dialog'
              aria-expanded={cityOpen}
              aria-label={t('selectCity')}
            >
              <PinIcon className='size-4 text-brand' />
              {cityInfo.shortLabel}
              <ChevronIcon className='size-3.5' />
            </button>
          </div>

          <nav
            className={byBrand('hidden min-w-0 items-center justify-center gap-0.5 self-stretch overflow-hidden xl:flex', 'hidden min-w-0 items-center justify-center gap-4 overflow-hidden xl:flex 2xl:gap-6')}
            aria-label={t('menuAria', { city: cityInfo.shortLabel })}
          >
            {navLinks.map(({ href: itemHref, label, also }) => (
              <Link
                key={itemHref}
                href={itemHref}
                className={cn(
                  // Tabs: the current board is bold with a brand underline on the header's bottom edge; others tint on hover
                  byBrand('relative inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-full px-2.5 text-[13px] transition-colors 2xl:px-3.5 2xl:text-sm', 'shrink-0 whitespace-nowrap text-[13px] transition-colors 2xl:text-sm'),
                  (isActive(itemHref) || also.some(isActive))
                    ? byBrand('font-semibold text-[var(--foreground)] after:absolute after:inset-x-2.5 after:-bottom-[14px] after:h-[2px] after:rounded-full after:bg-[var(--brand)] 2xl:after:inset-x-3.5', 'font-semibold text-[var(--foreground)]')
                    : byBrand('font-medium text-[var(--muted-foreground)] hover:bg-black/[0.04] hover:text-[var(--foreground)]', 'font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)]'),
                )}
              >
                {label}
              </Link>
            ))}
          </nav>
          {/* 좁은 화면: 중앙 컬럼 자리 유지 */}
          <span className='xl:hidden' aria-hidden />

          <div className='flex shrink-0 items-center justify-end gap-2 justify-self-end'>
            {!mobileOpen ? <LanguageMenu className='hidden sm:block' /> : null}
            {/* Interactions live in the app: a quiet entry point on every page (Misaeng only) */}
            {!mobileOpen ? (
              <AppHandoffButton
                appPath='home'
                action='open'
                variant='plain'
                className='hidden h-9 items-center rounded-full bg-[var(--brand)] px-3.5 text-[13px] font-semibold text-white shadow-[0_6px_16px_rgb(var(--brand-rgb)/0.25)] transition hover:bg-[var(--brand-hover)] sm:inline-flex xl:hidden 2xl:inline-flex'
                label={tCommon('appHandoff.buttons.getApp')}
              />
            ) : null}
            {!loading && !user && (
              <>
                {!mobileOpen && (
                  <Link
                    href={cityLoginPath(city, pathname)}
                    className={byBrand('inline-flex h-9 items-center rounded-full bg-[var(--foreground)] px-3.5 text-[13px] font-semibold text-white transition hover:bg-black', 'inline-flex h-9 items-center rounded-full border border-[var(--border)] px-3.5 text-sm font-medium text-[var(--foreground)] transition hover:bg-[var(--surface)]')}
                  >
                    {t('login')}
                  </Link>
                )}
                <button
                  type='button'
                  onClick={() => setMobileOpen((o) => !o)}
                  className='inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border)] bg-white text-[var(--muted-foreground)] touch-manipulation transition hover:bg-[var(--surface)] xl:hidden'
                  aria-expanded={mobileOpen}
                  aria-label={mobileOpen ? t('closeMenu') : t('openMenu')}
                >
                  {mobileOpen ? <CloseIcon /> : <MenuIcon />}
                </button>
              </>
            )}

            {!loading && user && (
              <>
                {isMisaengUser && (
                  <span className='text-[13px] font-semibold tracking-wide text-brand sm:text-sm'>
                    Agent
                  </span>
                )}

                {/* 좁은 화면: 프로필 + 전체 메뉴 */}
                <button
                  type='button'
                  onClick={() => setMobileOpen((o) => !o)}
                  className='inline-flex h-9 shrink-0 cursor-pointer items-center gap-0.5 rounded-full border border-[var(--border)] bg-white p-0.5 touch-manipulation transition hover:bg-[var(--surface)] xl:hidden'
                  aria-expanded={mobileOpen}
                  aria-label={mobileOpen ? t('closeMenu') : t('openMenu')}
                >
                  <ProfileAvatar
                    photoURL={avatarURL}
                    displayName={displayName}
                    avatarName={avatarName}
                  />
                  <span className='inline-flex size-7 items-center justify-center text-[var(--muted-foreground)]'>
                    {mobileOpen ? <CloseIcon /> : <MenuIcon />}
                  </span>
                </button>

                {/* 넓은 데스크톱: 계정 드롭다운 */}
                <div ref={accountRef} className='relative hidden xl:block'>
                  <button
                    ref={accountButtonRef}
                    type='button'
                    onClick={() => setAccountOpen((o) => !o)}
                    className='inline-flex h-9 shrink-0 cursor-pointer items-center gap-0.5 rounded-full border border-[var(--border)] bg-white p-0.5 touch-manipulation transition hover:bg-[var(--surface)]'
                    aria-expanded={accountOpen}
                    aria-haspopup='menu'
                    aria-label={
                      accountOpen ? t('closeAccountMenu') : t('openAccountMenu')
                    }
                  >
                    <span className='relative'>
                      <ProfileAvatar
                        photoURL={avatarURL}
                        displayName={displayName}
                        avatarName={avatarName}
                      />
                      {marketUnread > 0 ? <span className='absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-[var(--brand)] ring-2 ring-white' aria-hidden /> : null}
                    </span>
                    <span className='inline-flex size-7 items-center justify-center text-[var(--muted-foreground)]'>
                      {accountOpen ? <CloseIcon /> : <MenuIcon />}
                    </span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {accountMenuOverlay}
      {mobileMenuOverlay}
      <CitySelectModal
        open={cityOpen}
        onClose={() => setCityOpen(false)}
        currentCity={city}
      />
    </>
  )
}

function PinIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth={1.75}
      strokeLinecap='round'
      strokeLinejoin='round'
      className={className}
      aria-hidden
    >
      <path d='M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z' />
      <circle cx='12' cy='10' r='2.4' />
    </svg>
  )
}

function ChevronIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox='0 0 20 20'
      fill='currentColor'
      className={className}
      aria-hidden
    >
      <path
        fillRule='evenodd'
        d='M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.17l3.71-3.94a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z'
        clipRule='evenodd'
      />
    </svg>
  )
}

function MenuIcon() {
  return (
    <svg className='h-4 w-4' fill='none' viewBox='0 0 24 24' stroke='currentColor'>
      <path
        strokeLinecap='round'
        strokeLinejoin='round'
        strokeWidth={1.8}
        d='M4 7h16M4 12h16M4 17h16'
      />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg className='h-4 w-4' fill='none' viewBox='0 0 24 24' stroke='currentColor'>
      <path
        strokeLinecap='round'
        strokeLinejoin='round'
        strokeWidth={2}
        d='M6 18L18 6M6 6l12 12'
      />
    </svg>
  )
}

function ProfileAvatar({
  photoURL,
  displayName,
  avatarName,
}: {
  photoURL?: string | null
  displayName?: string | null
  avatarName?: string | null
}) {
  const t = useT('nav')
  return (
    <UserAvatar
      photoURL={photoURL}
      name={avatarName}
      size='xs'
      alt={
        photoURL
          ? displayName
            ? t('profileAlt', { name: displayName })
            : t('profileAltFallback')
          : undefined
      }
    />
  )
}

function UnreadPill({ count }: { count: number }) {
  return (
    <span className='ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--brand)] px-1.5 text-[11px] font-bold text-white'>
      {count > 99 ? '99+' : count}
    </span>
  )
}
