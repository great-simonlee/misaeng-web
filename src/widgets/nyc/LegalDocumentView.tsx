'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'

import { useCityInfo, useCityPath } from '@hooks/useCity'
import type {
  LegalViewBlock,
  LegalViewDocument,
  LegalViewText,
} from '@lib/constants/legalDocument'
import { NYC_PAGE_SHELL_CLASS } from '@lib/constants/nyc'
import { useFormat, useT } from '@lib/i18n/client'
import { cn } from '@lib'

type LegalDocumentViewProps = {
  doc: LegalViewDocument
  related: { href: string; label: LegalViewText }
}

/**
 * NYC 법률 문서 — 영어가 공식 문구이고, 보는 언어(영어가 아니면)의 참고 번역을 아래에 작게 보여 준다.
 * 아직 번역이 없는 문단은 영어만 보인다.
 */
export function LegalDocumentView(props: LegalDocumentViewProps) {
  // One readable language with an English (controlling) toggle
  return <MisaengLegalView {...props} />
}

/* ───────────── Misaeng (owner 11-23 review): one language, document card, sticky contents ───────────── */

function MisaengLegalView({ doc, related }: LegalDocumentViewProps) {
  const href = useCityPath()
  const cityInfo = useCityInfo()
  const t = useT('legal.view')
  const format = useFormat()
  const pathname = usePathname()
  // /app-view/* has no site header: the sticky parts sit at the very top there
  const inApp = pathname?.includes('/app-view/') ?? false
  const ref = doc.refLocale
  // Korean/Vietnamese readers see their translation (English where a paragraph isn't translated yet);
  // anyone can switch to the English text, which is the controlling version.
  const [english, setEnglish] = useState(!ref)
  const [tocOpen, setTocOpen] = useState(false)
  const [showTop, setShowTop] = useState(false)
  const lang = english ? 'en' : (ref ?? 'en')
  const pick = (text: LegalViewText) => (english ? text.en : (text.ref ?? text.en))

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 900)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const localDate = (value: string) => {
    if (english) return value
    const time = Date.parse(value)
    return Number.isNaN(time) ? value : format.date(time, { year: 'numeric', month: 'long', day: 'numeric' })
  }

  const contents = (onPick?: () => void) => (
    <ol className='space-y-1'>
      {doc.sections.map((section) => (
        <li key={section.id}>
          <a
            href={`#${section.id}`}
            onClick={onPick}
            className={cn(
              'block rounded-lg px-2.5 py-1.5 text-[13.5px] leading-snug touch-manipulation transition hover:bg-black/[0.04]',
              section.emphasized ? 'font-semibold text-[var(--brand)]' : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]',
            )}
          >
            {pick(section.title)}
          </a>
        </li>
      ))}
    </ol>
  )

  return (
    <div className='flex flex-1 flex-col bg-[var(--canvas)]' id='legal-top'>
      <div className={cn(NYC_PAGE_SHELL_CLASS, 'pb-16 pt-4 sm:pt-5 lg:pt-6 sm:pb-20')}>
        {/* Document on the left (title lines up with the nav logo), contents on the right */}
        <div className='lg:grid lg:grid-cols-[minmax(0,1fr)_260px] lg:gap-10'>
          {/* Desktop: contents rail that follows the page */}
          <aside className='hidden lg:order-2 lg:block'>
            <nav
              aria-label={t('contents')}
              className={cn('sticky max-h-[calc(100dvh-7rem)] overflow-y-auto pb-6', inApp ? 'top-4' : 'top-24')}
            >
              <p className='px-2.5 pb-2 text-[12px] font-bold tracking-wide text-[var(--muted)]'>{t('contents')}</p>
              {contents()}
            </nav>
          </aside>

          <article lang={lang} className='min-w-0'>
            <header className='px-1'>
              <p className='text-[13px] font-semibold text-[var(--muted)]'>{doc.eyebrow}</p>
              <h1 className='mt-2 text-[2rem] font-bold leading-tight tracking-[-0.035em] text-[var(--foreground)] sm:text-[2.4rem]'>
                {pick(doc.title)}
              </h1>
              <div className='mt-3 flex flex-wrap items-center gap-2'>
                <span className='rounded-full bg-[var(--brand)]/10 px-3 py-1 text-[13px] font-bold text-[var(--brand)]'>
                  {t('effectivePill', { date: localDate(doc.effectiveDate) })}
                </span>
                <span className='text-[13px] text-[var(--muted)]'>
                  {t('updatedLine', { date: localDate(doc.lastUpdated), version: doc.version })}
                </span>
              </div>
              {ref ? (
                <div className='mt-4 flex flex-wrap items-center gap-2'>
                  <div className='inline-flex rounded-full bg-white p-1 ring-1 ring-black/[0.06]' role='group'>
                    <button
                      type='button'
                      onClick={() => setEnglish(false)}
                      aria-pressed={!english}
                      className={cn(
                        'h-9 rounded-full px-4 text-[13px] font-semibold transition',
                        !english ? 'bg-[var(--foreground)] text-white' : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]',
                      )}
                    >
                      {t('viewTranslation')}
                    </button>
                    <button
                      type='button'
                      onClick={() => setEnglish(true)}
                      aria-pressed={english}
                      className={cn(
                        'h-9 rounded-full px-4 text-[13px] font-semibold transition',
                        english ? 'bg-[var(--foreground)] text-white' : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]',
                      )}
                    >
                      {t('viewEnglish')}
                    </button>
                  </div>
                  <span className='text-[12.5px] text-[var(--muted)]'>{t('controllingShort')}</span>
                </div>
              ) : null}
            </header>

            {/* Mobile: collapsible contents */}
            <div className='mt-5 lg:hidden'>
              <button
                type='button'
                onClick={() => setTocOpen((open) => !open)}
                aria-expanded={tocOpen}
                className='flex h-12 w-full items-center justify-between rounded-2xl bg-white px-4 text-[14px] font-semibold text-[var(--foreground)] ring-1 ring-black/[0.06]'
              >
                {t('contents')}
                <svg viewBox='0 0 24 24' className={cn('size-4 transition', tocOpen && 'rotate-180')} fill='none' stroke='currentColor' strokeWidth='2' aria-hidden>
                  <path d='m6 9 6 6 6-6' strokeLinecap='round' strokeLinejoin='round' />
                </svg>
              </button>
              {tocOpen ? (
                <nav aria-label={t('contents')} className='mt-2 rounded-2xl bg-white p-2 ring-1 ring-black/[0.06]'>
                  {contents(() => setTocOpen(false))}
                </nav>
              ) : null}
            </div>

            <div className='mt-5 rounded-[1.75rem] bg-white px-5 py-7 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-20px_rgba(15,23,42,0.18)] ring-1 ring-black/[0.05] sm:px-10 sm:py-10'>
              <p className='rounded-2xl bg-[var(--brand)]/[0.06] px-4 py-3.5 text-[13.5px] leading-relaxed text-[var(--foreground)]'>
                {pick(doc.languageNotice)}
                {!english && doc.refIncomplete ? (
                  <span className='mt-1 block text-[12.5px] text-[var(--muted-foreground)]'>{t('translationIncomplete')}</span>
                ) : null}
              </p>

              <div className='mt-7 space-y-4'>
                {doc.intro.map((paragraph) => (
                  <p key={paragraph.en.slice(0, 40)} className='text-[15px] leading-[1.75] text-[var(--muted-foreground)]'>
                    {pick(paragraph)}
                  </p>
                ))}
              </div>

              <div className='mt-10 space-y-10'>
                {doc.sections.map((section) => (
                  <section
                    key={section.id}
                    id={section.id}
                    className={cn(
                      'space-y-3.5',
                      inApp ? 'scroll-mt-4' : 'scroll-mt-24',
                      section.emphasized && 'rounded-2xl bg-[var(--brand)]/[0.05] p-4 ring-1 ring-[var(--brand)]/20 sm:p-6',
                    )}
                  >
                    <h2 className={cn('group text-[17px] font-bold tracking-[-0.01em] text-[var(--foreground)] sm:text-[19px]', section.emphasized && 'text-[var(--brand)]')}>
                      <a href={`#${section.id}`} className='hover:underline hover:underline-offset-4'>
                        {pick(section.title)}
                      </a>
                    </h2>
                    {section.blocks.map((block, index) => (
                      <MisaengLegalBlock key={`${section.id}-${index}`} block={block} pick={pick} />
                    ))}
                  </section>
                ))}
              </div>
            </div>

            <div className='mt-8 flex flex-col gap-3 px-1 sm:flex-row sm:items-center sm:justify-between'>
              <div className='flex flex-wrap gap-x-5 gap-y-2 text-[14px]'>
                <Link href={href()} className='font-semibold text-brand touch-manipulation hover:underline'>
                  {t('back', { city: cityInfo.shortLabel })}
                </Link>
                <Link
                  href={related.href}
                  className='font-medium text-[var(--muted-foreground)] touch-manipulation hover:text-[var(--foreground)] hover:underline'
                >
                  {pick(related.label)} →
                </Link>
              </div>
              <a
                href={`mailto:${doc.contactEmail}`}
                className='text-[14px] font-medium text-[var(--muted-foreground)] touch-manipulation hover:text-[var(--foreground)]'
              >
                {doc.contactEmail}
              </a>
            </div>
          </article>
        </div>
      </div>

      {/* Mobile: back to top once the reader is deep in the document */}
      {showTop ? (
        <a
          href='#legal-top'
          aria-label={t('backToTop')}
          className='fixed bottom-5 right-4 z-30 flex size-12 items-center justify-center rounded-full bg-[var(--foreground)] text-white shadow-[0_10px_24px_-10px_rgba(15,23,42,0.6)] lg:hidden'
        >
          <svg viewBox='0 0 24 24' className='size-5' fill='none' stroke='currentColor' strokeWidth='2.2' aria-hidden>
            <path d='m6 15 6-6 6 6' strokeLinecap='round' strokeLinejoin='round' />
          </svg>
        </a>
      ) : null}
    </div>
  )
}

function MisaengLegalBlock({ block, pick }: { block: LegalViewBlock; pick: (text: LegalViewText) => string }) {
  if (block.type === 'p') {
    return <p className='text-[15px] leading-[1.75] text-[var(--muted-foreground)]'>{pick(block)}</p>
  }
  if (block.type === 'note') {
    return (
      <p className='rounded-2xl bg-[#f6f7f9] px-4 py-3.5 text-[14px] font-medium leading-relaxed text-[var(--foreground)] ring-1 ring-black/[0.04]'>
        {pick(block)}
      </p>
    )
  }
  const ListTag = block.type === 'ol' ? 'ol' : 'ul'
  return (
    <ListTag className={cn('space-y-2.5 pl-5', block.type === 'ol' ? 'list-decimal' : 'list-disc')}>
      {block.items.map((item) => (
        <li key={item.en} className='text-[15px] leading-[1.7] text-[var(--muted-foreground)] marker:text-[var(--muted)]'>
          {pick(item)}
        </li>
      ))}
    </ListTag>
  )
}
