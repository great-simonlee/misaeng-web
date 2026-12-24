'use client'

import Image from 'next/image'
import Link from 'next/link'

import { HousingPricePair, SchoolBadge } from '@components'
import { hrefForHousingListing } from '@lib/constants/cities'
import { useGalleryWindow } from '@hooks/useGalleryWindow'
import { usePagedGallery } from '@hooks/usePagedGallery'
import {
  formatHousingAvailableDate,
  housingMoveInDay,
  formatListingBedBath,
  getHousingRoomLabel,
  getHousingRoomNet,
  getHousingUnitRent,
  getListingArea,
  getListingCardBadges,
  getListingDisplayAddress,
  getListingDisplayPhotos,
  getListingFloorPlans,
  getListingAvailableDate,
  getListingUnitNet,
  getPricedRooms,
  getRoomSelectionKey,
  shouldShowListingRoomRows,
  sortHousingRooms,
} from '@lib/constants/housingMock'
import { shouldUnoptimizeHousingImage } from '@lib/housing/fetchListings'
import { translateListingCardBadges } from '@lib/housing/listing'
import { useT } from '@lib/i18n/client'
import type {
  HousingListing,
  HousingPerkId,
  HousingRoom,
  HousingRoommateComposition,
} from '@/types/nyc'
import { PostLikeButton } from '@widgets/nyc/PostLikeButton'
import { PeopleIcon } from '@widgets/nyc/PeopleIcon'

interface HousingPostCardProps {
  listing: HousingListing
  /** 룸 타입 필터 시 해당 옵션 강조 */
  highlightRoomType?: string | 'all'
  /** Above-the-fold card (the first few in the grid): its first photo loads eagerly. Every other card stays lazy. */
  priority?: boolean
}

export function HousingPostCard({
  listing,
  highlightRoomType = 'all',
  priority = false,
}: HousingPostCardProps) {
  const t = useT('housing')
  // 자기 사진이 없으면 같은 레이아웃 유닛 사진 (owner 12-09)
  const images = getListingDisplayPhotos(listing)
  // 사진이 없으면 첫 평면도를 잘리지 않게 보여준다 (ERP 레이아웃 그룹 자동 업로드)
  const floorPlan = images.length === 0 ? getListingFloorPlans(listing)[0] ?? null : null
  const displayAddress = getListingDisplayAddress(listing)
  const area = getListingArea(listing)
  const unitRent = getHousingUnitRent(listing)
  const unitNet = getListingUnitNet(listing)
  const availableDate = getListingAvailableDate(listing)
  const roomRows = sortHousingRooms(getPricedRooms(listing))
  const showOptionRows = shouldShowListingRoomRows(listing)
  // Waiting roommates (owner 2026-12-23): the card reads a little highlighted (≈4.5% brand under the text) = app
  const hasWaitingRoommates = (listing.unit.waitingRoommateCount ?? 0) > 0
  const badgeLabels: { key: string; label: string; roommates?: boolean }[] = [
    ...(floorPlan ? [{ key: 'floor-plan-only', label: t('card.floorPlanOnly') }] : []),
    ...translateListingCardBadges(listing, getListingCardBadges(listing), t),
    // 룸메이트 대기 n명 (owner 2026-12-23): ERP waiting clients shown on this unit; only the count is public
    ...((listing.unit.waitingRoommateCount ?? 0) > 0
      ? [{ key: 'waiting-roommates', label: t('waitingRoommates.chip', { count: listing.unit.waitingRoommateCount ?? 0 }), roommates: true }]
      : []),
  ]
  const {
    ref: galleryRef,
    index: activeIndex,
    swipingRef,
    pointerHandlers,
  } = usePagedGallery(images.length, listing.id)
  // Only the shown photo + the next one load (more as the card is swiped), not every photo of every card
  const shouldLoadSlide = useGalleryWindow(activeIndex, images.length, listing.id)

  return (
    <article className='group flex flex-col overflow-hidden rounded-[1.375rem] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-1 ring-[var(--card-ring)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_12px_32px_rgba(15,23,42,0.08)]'>
      <div className='relative aspect-[4/3] overflow-hidden bg-[#e8eaee] sm:aspect-[3/2]'>
        {images.length > 0 ? (
          <div
            ref={galleryRef}
            {...pointerHandlers}
            className='flex h-full touch-pan-x snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain overscroll-y-none [-webkit-overflow-scrolling:touch] [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden'
          >
            {images.map((src, index) => (
              <Link
                key={`${listing.id}-${src}-${index}`}
                href={hrefForHousingListing(listing)}
                onClick={(event) => {
                  if (swipingRef.current) {
                    event.preventDefault()
                    swipingRef.current = false
                  }
                }}
                className='relative h-full w-full min-w-full shrink-0 overflow-hidden snap-start snap-always'
                aria-label={t('card.photoLabel', {
                  address: displayAddress,
                  number: index + 1,
                })}
              >
                {shouldLoadSlide(index) ? (
                  <Image
                    src={src}
                    alt=''
                    fill
                    draggable={false}
                    unoptimized={shouldUnoptimizeHousingImage(src)}
                    className='object-cover transition-transform duration-500 ease-out will-change-transform group-hover:scale-[1.05]'
                    sizes='(max-width: 640px) 100vw, (max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw'
                    priority={priority && index === 0}
                  />
                ) : null}
              </Link>
            ))}
          </div>
        ) : floorPlan ? (
          <Link
            href={hrefForHousingListing(listing)}
            className='relative block h-full w-full bg-white'
            aria-label={t('card.floorPlanLabel', { address: displayAddress })}
          >
            <Image
              src={floorPlan}
              alt=''
              fill
              draggable={false}
              unoptimized={shouldUnoptimizeHousingImage(floorPlan)}
              className='object-contain p-3 pt-10 sm:pt-9'
              sizes='(max-width: 640px) 100vw, (max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw'
            />
          </Link>
        ) : (
          <div className='flex h-full items-center justify-center text-[14px] text-[var(--muted)] sm:text-[12px]'>
            {t('card.noPhoto')}
          </div>
        )}

        <div
          className='pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/20 to-transparent sm:h-14'
          aria-hidden
        />
        {!floorPlan && (
          <div
            className='pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/40 to-transparent sm:h-16'
            aria-hidden
          />
        )}

        <div className='absolute inset-x-3 top-3 z-10 flex items-start justify-between gap-2 sm:inset-x-2.5 sm:top-2.5'>
          <div className='pointer-events-none flex min-w-0 flex-1 flex-wrap content-start gap-1'>
            {badgeLabels.map((badge) => (
              <CardBadge key={badge.key} label={badge.label} size='sm' roommates={badge.roommates} />
            ))}
          </div>
          <PostLikeButton kind='housing' id={listing.id} variant='overlay' />
        </div>

        {images.length > 1 && (
          <div
            className='pointer-events-none absolute inset-x-0 bottom-2.5 flex justify-center gap-1 sm:bottom-2'
            aria-hidden
          >
            {images.map((_, index) => (
              <span
                key={index}
                className={
                  index === activeIndex
                    ? 'h-1.5 w-1.5 rounded-full bg-white shadow-sm'
                    : 'h-1.5 w-1.5 rounded-full bg-white/45'
                }
              />
            ))}
          </div>
        )}
      </div>

      <div
        className={
          hasWaitingRoommates
            ? 'flex flex-1 flex-col bg-[rgb(var(--brand-rgb)/0.045)] px-3.5 py-3.5 sm:px-3.5 sm:py-3'
            : 'flex flex-1 flex-col px-3.5 py-3.5 sm:px-3.5 sm:py-3'
        }
      >
        <Link
          href={hrefForHousingListing(listing)}
          className='flex flex-col gap-1 touch-manipulation sm:gap-1'
        >
          <div className='flex min-h-[2rem] min-w-0 items-center gap-2 sm:min-h-[1.75rem]'>
            <div className='flex min-w-0 flex-1 items-center gap-1.5'>
              <h3 className='min-w-0 flex-1 truncate text-[15px] font-semibold leading-snug tracking-tight text-[var(--foreground)] sm:text-[14px]'>
                {displayAddress}
              </h3>
              <SchoolBadge schoolId={listing.authorSchoolId} />
            </div>
            <HousingPricePair
              gross={unitRent}
              net={unitNet}
              size='md'
              className='shrink-0'
            />
          </div>
          <p className='truncate text-[12px] text-[var(--muted)] sm:text-[12px]'>
            {area}
            <span className='mx-1 text-[#d0d4db]'>·</span>
            {formatListingBedBath(listing)}
            <span className='mx-1 text-[#d0d4db]'>·</span>
            {t('card.moveIn', { date: formatHousingAvailableDate(housingMoveInDay(availableDate)) || t('card.moveInTbd') })}
          </p>
        </Link>

        {showOptionRows && (
          <ul className='mt-2.5 space-y-1 border-t border-black/[0.04] pt-2.5'>
            {roomRows.map((room, index) => (
              <RoomOptionRow
                key={getRoomSelectionKey(room, index)}
                room={room}
                net={getHousingRoomNet(listing, room)}
                roomKey={getRoomSelectionKey(room, index)}
                highlighted={
                  highlightRoomType !== 'all' && room.type === highlightRoomType
                }
                href={hrefForHousingListing(
                  listing,
                  `?room=${getRoomSelectionKey(room, index)}`,
                )}
              />
            ))}
          </ul>
        )}
      </div>
    </article>
  )
}

function RoomOptionRow({
  room,
  net,
  highlighted,
  href,
}: {
  room: HousingRoom
  net: number | null
  roomKey: string
  highlighted: boolean
  href: string
}) {
  const t = useT('housing')
  return (
    <li>
      <Link
        href={href}
        className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 touch-manipulation transition sm:py-1 ${
          highlighted
            ? 'bg-[#f4f5f7] ring-1 ring-[var(--foreground)]/15'
            : 'hover:bg-[#f7f8fa]'
        }`}
      >
        <span className='min-w-0 truncate text-[13px] font-medium text-[var(--foreground)] sm:text-[12px]'>
          {getHousingRoomLabel(room, t)}
        </span>
        <HousingPricePair
          gross={room.price}
          net={net}
          size='sm'
          className='shrink-0'
        />
      </Link>
    </li>
  )
}

export function PerkBadge({
  perk,
  size = 'md',
  label,
}: {
  perk?: HousingPerkId
  size?: 'sm' | 'md'
  label?: string
}) {
  const t = useT('housing')
  const text = label ?? (perk ? t(`perks.${perk}`) : '')
  return <CardBadge label={text} size={size} />
}

export function RoommateCompositionBadge({
  composition,
  compact = false,
}: {
  composition: HousingRoommateComposition
  compact?: boolean
}) {
  const t = useT('housing')
  const aria = [
    composition.male > 0
      ? t('card.composition.male', { count: composition.male })
      : null,
    composition.female > 0
      ? t('card.composition.female', { count: composition.female })
      : null,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <span
      className={
        compact
          ? 'inline-flex items-center gap-1 rounded-full bg-[#f4f5f7] px-1.5 py-0.5'
          : 'inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2 py-1 shadow-sm backdrop-blur-sm sm:gap-1 sm:px-1.5 sm:py-0.5'
      }
      aria-label={aria}
    >
      {composition.male > 0 && (
        <span className='inline-flex items-center gap-0.5 text-[12px] font-semibold tabular-nums text-[#2563eb] sm:text-[11px]'>
          <MaleIcon className='size-3 sm:size-2.5' />
          {composition.male}
        </span>
      )}
      {composition.male > 0 && composition.female > 0 && (
        <span className='h-2.5 w-px bg-[#e2e8f0]' aria-hidden />
      )}
      {composition.female > 0 && (
        <span className='inline-flex items-center gap-0.5 text-[12px] font-semibold tabular-nums text-[#db2777] sm:text-[11px]'>
          <FemaleIcon className='size-3 sm:size-2.5' />
          {composition.female}
        </span>
      )}
    </span>
  )
}

function MaleIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.2'
      className={className}
      aria-hidden
    >
      <circle cx='10' cy='14' r='5' />
      <path
        strokeLinecap='round'
        strokeLinejoin='round'
        d='M14.5 9.5L19 5M15 5h4v4'
      />
    </svg>
  )
}

function FemaleIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.2'
      className={className}
      aria-hidden
    >
      <circle cx='12' cy='9' r='5' />
      <path strokeLinecap='round' d='M12 14v6M9.5 17.5h5' />
    </svg>
  )
}

function CardBadge({
  label,
  size = 'md',
  roommates = false,
}: {
  label: string
  size?: 'sm' | 'md'
  /** 룸메이트 대기 n명 (owner 2026-12-23): people icon + a light brand tint, same pill */
  roommates?: boolean
}) {
  return (
    <span
      className={
        size === 'sm'
          ? `inline-flex items-center gap-1 rounded-full ${roommates ? 'bg-[var(--brand-subtle)]/95' : 'bg-white/95'} px-2.5 py-1 text-[12px] font-semibold tracking-tight text-[var(--foreground)] shadow-[0_1px_2px_rgba(15,23,42,0.08),0_4px_10px_rgba(15,23,42,0.1)] backdrop-blur-sm sm:px-2 sm:py-0.5 sm:text-[11px]`
          : 'inline-flex items-center rounded-full bg-white px-3 py-1.5 text-[13px] font-semibold tracking-tight text-[var(--foreground)] shadow-[0_1px_2px_rgba(15,23,42,0.06),0_4px_12px_rgba(15,23,42,0.08)] ring-1 ring-black/[0.04]'
      }
    >
      {roommates ? <PeopleIcon className='size-3 shrink-0 text-[var(--brand)]' /> : null}
      {label}
    </span>
  )
}
