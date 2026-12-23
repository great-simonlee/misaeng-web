'use client'

import Link from 'next/link'
import { useMemo } from 'react'

import { useGalleryWindow } from '@hooks/useGalleryWindow'
import { usePagedGallery } from '@hooks/usePagedGallery'
import { cn } from '@lib'
import { useT } from '@lib/i18n/client'
import type { FoodCarouselSlide } from '@lib/community/food'

type FoodDetailHeroCarouselProps = {
  slides: FoodCarouselSlide[]
  backHref: string
  backLabel?: string
  className?: string
}

export function FoodDetailHeroCarousel({
  slides,
  backHref,
  backLabel,
  className,
}: FoodDetailHeroCarouselProps) {
  const t = useT('food')
  const count = slides.length
  const {
    ref: scrollRef,
    index: activeIndex,
    goTo,
    looping,
    pointerHandlers,
  } = usePagedGallery(count, undefined, { loop: true })
  // Only the shown photo ± 1 (and ones already seen) load, not every photo of the post at once
  const shouldLoadSlide = useGalleryWindow(activeIndex, count, slides.map((slide) => slide.id).join('|'), { wrap: true })

  // [마지막 클론, ...원본, 첫 클론] — 끝에서 더 넘기면 처음으로 이어짐
  const trackSlides = useMemo(() => {
    if (count <= 1) return slides
    const first = slides[0]
    const last = slides[count - 1]
    return [
      { ...last, id: `${last.id}__clone-prev` },
      ...slides,
      { ...first, id: `${first.id}__clone-next` },
    ]
  }, [slides, count])

  if (count === 0) {
    return (
      <div
        className={cn(
          'relative aspect-[4/3] bg-gradient-to-br from-[#eceef1] to-[#dfe3ea]',
          className,
        )}
      >
        <CarouselBackButton
        backHref={backHref}
        backLabel={backLabel ?? t('carousel.backToList')}
      />
      </div>
    )
  }

  return (
    <div className={cn('relative', className)}>
      <div
        ref={scrollRef}
        {...pointerHandlers}
        className={cn(
          'flex aspect-[4/3] w-full touch-pan-x snap-x snap-mandatory overflow-x-auto overflow-y-hidden',
          'overscroll-x-contain overscroll-y-none',
          '[-webkit-overflow-scrolling:touch] [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden',
        )}
        aria-roledescription='carousel'
        aria-label={t('carousel.photosLabel')}
      >
        {trackSlides.map((slide, trackIndex) => {
          const logicalIndex = looping
            ? trackIndex === 0
              ? count - 1
              : trackIndex === trackSlides.length - 1
                ? 0
                : trackIndex - 1
            : trackIndex
          return (
            <div
              key={slide.id}
              className='relative aspect-[4/3] w-full min-w-full max-w-full shrink-0 grow-0 basis-full snap-start snap-always bg-[#e8eaee]'
              aria-hidden={logicalIndex !== activeIndex}
            >
              {shouldLoadSlide(logicalIndex) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={slide.imageUrl}
                  alt={slide.label || ''}
                  draggable={false}
                  decoding='async'
                  className='pointer-events-none h-full w-full select-none object-cover'
                />
              ) : null}
            </div>
          )
        })}
      </div>

      <div className='pointer-events-none absolute inset-x-0 top-0 z-[1] h-20 bg-gradient-to-b from-black/40 to-transparent' />
      <CarouselBackButton
        backHref={backHref}
        backLabel={backLabel ?? t('carousel.backToList')}
      />

      {count > 1 ? (
        <>
          <button
            type='button'
            aria-label={t('carousel.previous')}
            onClick={() => goTo(activeIndex - 1, { wrap: true })}
            className='absolute left-3 top-1/2 z-10 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/70 bg-white/95 text-[var(--foreground)] shadow-md touch-manipulation transition hover:bg-white sm:inline-flex sm:left-4'
          >
            <ChevronIcon className='size-[1.1rem] rotate-180' />
          </button>
          <button
            type='button'
            aria-label={t('carousel.next')}
            onClick={() => goTo(activeIndex + 1, { wrap: true })}
            className='absolute right-3 top-1/2 z-10 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/70 bg-white/95 text-[var(--foreground)] shadow-md touch-manipulation transition hover:bg-white sm:inline-flex sm:right-4'
          >
            <ChevronIcon className='size-[1.1rem]' />
          </button>

          <div className='pointer-events-none absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/40 px-2.5 py-1.5 backdrop-blur-sm sm:bottom-4'>
            {slides.map((slide, index) => (
              <button
                key={slide.id}
                type='button'
                aria-label={t('carousel.photoNumber', { number: index + 1 })}
                aria-current={index === activeIndex}
                onClick={() => goTo(index)}
                className={cn(
                  'pointer-events-auto h-1.5 rounded-full touch-manipulation transition-all',
                  index === activeIndex
                    ? 'w-4 bg-white'
                    : 'w-1.5 bg-white/50 hover:bg-white/80',
                )}
              />
            ))}
          </div>
        </>
      ) : null}
    </div>
  )
}

function CarouselBackButton({
  backHref,
  backLabel,
}: {
  backHref: string
  backLabel: string
}) {
  return (
    <Link
      href={backHref}
      className='absolute left-3 top-3 z-10 inline-flex h-9 items-center gap-1 rounded-full bg-black/35 px-3 text-[12px] font-semibold text-white backdrop-blur-md touch-manipulation transition hover:bg-black/50 sm:left-4 sm:top-4'
    >
      <svg
        width='14'
        height='14'
        viewBox='0 0 24 24'
        fill='none'
        stroke='currentColor'
        strokeWidth='2.5'
        strokeLinecap='round'
        strokeLinejoin='round'
        aria-hidden
      >
        <path d='m15 18-6-6 6-6' />
      </svg>
      {backLabel}
    </Link>
  )
}

function ChevronIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.2'
      className={className}
      aria-hidden
    >
      <path strokeLinecap='round' strokeLinejoin='round' d='M9 5l7 7-7 7' />
    </svg>
  )
}
