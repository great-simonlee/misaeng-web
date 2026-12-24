'use client'

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  BottomSheet,
  PullToRefresh,
  RangeSlider,
  Skeleton,
} from '@components'
import {
  getHousingPriceBounds,
  getHousingPricePresetId,
  getHousingPricePresets,
  HOUSING_AMENITY_PERKS,
  HOUSING_BENEFIT_PERKS,
  HOUSING_LISTING_KINDS,
  HOUSING_PERKS,
  HOUSING_PRICE_STEP,
  HOUSING_ROOM_TYPES,
  HOUSING_UNIT_TYPES,
  isHousingPriceFilterActive,
  type HousingListingKind,
} from '@lib/constants/housingMock'
import { useCity } from '@hooks/useCity'
import { BRAND_CONFIG } from '@lib/brand'
import { getCity } from '@lib/constants/cities'
import { orderHousingAreas } from '@lib/housing/areas'
import { fetchHousingPage } from '@lib/housing/fetchListings'
import { housingFilterToParams } from '@lib/housing/listFilter'
import { usePagedList } from '@hooks/usePagedList'
import { useT } from '@lib/i18n/client'
import type { Translate } from '@lib/i18n/translate'
import { cn } from '@lib'
import type {
  HousingListing,
  HousingPerkId,
  HousingRoomType,
  HousingUnitType,
} from '@/types/nyc'
import { HousingPostCard } from '@widgets/nyc/HousingPostCard'
import { HousingPostCardSkeletonGrid } from '@widgets/nyc/HousingPostCardSkeleton'
import { BoardPageShell } from '@widgets/nyc/BoardPageShell'
import {
  CommunityBoardRail,
  RailChip,
  RailChipGroup,
  RailFilterCard,
} from '@widgets/nyc/CommunityBoardRail'
import { HousingSegmentTabs } from '@widgets/nyc/HousingSegmentTabs'
import { EmptyState } from '@widgets/nyc/EmptyState'
import { PagedListFooter } from '@widgets/nyc/PagedListFooter'
import {
  QuickChip,
  SheetChip,
  FiltersIcon,
  ChevronIcon,
  PeopleIcon,
} from './housing-list/parts'

type UnitTypeFilter = 'all' | HousingUnitType

type RoomTypeFilter = 'all' | HousingRoomType

type NeighborhoodFilter = 'all' | string

type ListingKindFilter = 'all' | HousingListingKind

/** First-page extras from GET /api/housing?limit= (area chip counts, 룸메이트 대기 chip counts) */
type HousingPageMeta = {
  areaCounts: Record<string, number>
  waitingRoommates: { total: number; matching: number }
}

/**
 * Perk chips for the quick row / rail. The old "룸메이트 대기중" perk (owner-posted roommate profiles) is left out:
 * the 룸메이트 대기 chip (ERP waiting roommates, owner 2026-12-23) leads the row instead.
 */
const QUICK_PERKS = HOUSING_PERKS.filter((perk) => perk.id !== 'roommate-waiting')

/** Listings per page (owner 11-23 infinite scroll) */
const HOUSING_PAGE_SIZE = 24

function formatMoney(value: number) {
  return value.toLocaleString('en-US')
}

/** `$3,500 이하` / `$4,000+` / `$1,500 – $2,000` */
function formatPriceRangeLabel(
  t: Translate,
  kind: HousingListingKind,
  min: number,
  max: number,
) {
  const bounds = getHousingPriceBounds(kind)
  if (min <= bounds.min) return t('list.price.upTo', { amount: formatMoney(max) })
  if (max >= bounds.max) {
    return t('list.price.atLeast', { amount: formatMoney(min) })
  }
  return t('list.price.range', { min: formatMoney(min), max: formatMoney(max) })
}

function defaultPriceRange(kind: ListingKindFilter) {
  if (kind === 'all') {
    const bounds = getHousingPriceBounds('unit')
    return { min: bounds.min, max: bounds.max }
  }
  const bounds = getHousingPriceBounds(kind)
  return { min: bounds.min, max: bounds.max }
}

export function HousingListScreen() {
  const t = useT('housing')
  const tCommunity = useT('community')
  const tCommon = useT('common')
  const city = useCity()
  const [listingKind, setListingKind] = useState<ListingKindFilter>('all')
  const [unitType, setUnitType] = useState<UnitTypeFilter>('all')
  const [roomType, setRoomType] = useState<RoomTypeFilter>('all')
  const [neighborhood, setNeighborhood] = useState<NeighborhoodFilter>('all')
  const [perks, setPerks] = useState<HousingPerkId[]>([])
  // 사진 있는 매물만 (owner 12-07: 평면도만 있는 매물 숨기기). 기본 꺼짐
  const [photosOnly, setPhotosOnly] = useState(false)
  // 룸메이트 대기 중인 방만 (owner 2026-12-23): unit.waitingRoommateCount > 0, filtered by the API (`roommates=1`)
  const [roommatesOnly, setRoommatesOnly] = useState(false)
  const [priceMin, setPriceMin] = useState<number>(
    getHousingPriceBounds('unit').min,
  )
  const [priceMax, setPriceMax] = useState<number>(
    getHousingPriceBounds('unit').max,
  )
  const [filtersOpen, setFiltersOpen] = useState(false)

  const [draftListingKind, setDraftListingKind] =
    useState<ListingKindFilter>('all')
  const [draftUnitType, setDraftUnitType] = useState<UnitTypeFilter>('all')
  const [draftRoomType, setDraftRoomType] = useState<RoomTypeFilter>('all')
  const [draftNeighborhood, setDraftNeighborhood] =
    useState<NeighborhoodFilter>('all')
  const [draftPerks, setDraftPerks] = useState<HousingPerkId[]>([])
  const [draftPhotosOnly, setDraftPhotosOnly] = useState(false)
  const [draftRoommatesOnly, setDraftRoommatesOnly] = useState(false)
  const [draftPriceMin, setDraftPriceMin] = useState<number>(
    getHousingPriceBounds('unit').min,
  )
  const [draftPriceMax, setDraftPriceMax] = useState<number>(
    getHousingPriceBounds('unit').max,
  )

  const chipScrollRef = useRef<HTMLDivElement>(null)
  const [chipEdge, setChipEdge] = useState({ left: false, right: false })
  const didNudgeRef = useRef(false)

  function updateChipScrollHint() {
    const el = chipScrollRef.current
    if (!el) return
    const { scrollLeft, scrollWidth, clientWidth } = el
    setChipEdge({
      left: scrollLeft > 4,
      right: scrollLeft + clientWidth < scrollWidth - 4,
    })
  }

  function scrollChips(direction: 'left' | 'right') {
    const el = chipScrollRef.current
    if (!el) return
    el.scrollBy({
      left: direction === 'right' ? 140 : -140,
      behavior: 'smooth',
    })
  }

  useEffect(() => {
    updateChipScrollHint()
    const el = chipScrollRef.current
    if (!el) return
    const ro = new ResizeObserver(updateChipScrollHint)
    ro.observe(el)
    window.addEventListener('resize', updateChipScrollHint)

    // 가로 스크롤 가능함을 한 번 살짝 보여줌
    const reduceMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches
    if (!reduceMotion && !didNudgeRef.current) {
      didNudgeRef.current = true
      const nudge = window.setTimeout(() => {
        if (el.scrollWidth <= el.clientWidth + 4) return
        el.scrollTo({ left: 56, behavior: 'smooth' })
        window.setTimeout(() => {
          el.scrollTo({ left: 0, behavior: 'smooth' })
        }, 520)
      }, 480)
      return () => {
        ro.disconnect()
        window.removeEventListener('resize', updateChipScrollHint)
        window.clearTimeout(nudge)
      }
    }

    return () => {
      ro.disconnect()
      window.removeEventListener('resize', updateChipScrollHint)
    }
  }, [])

  /*
   * Pages from GET /api/housing?limit= (owner 11-23): the server applies these filters (src/lib/housing/listFilter.ts)
   * and sends 24 listings at a time; the next page loads when the bottom of the grid comes near.
   */
  const listFilter = useMemo(
    () => ({
      kind: listingKind,
      unit: unitType,
      room: roomType,
      area: neighborhood,
      perks,
      min: priceMin,
      max: priceMax,
      photos: photosOnly,
      roommates: roommatesOnly,
    }),
    [listingKind, unitType, roomType, neighborhood, perks, priceMin, priceMax, photosOnly, roommatesOnly],
  )
  const paged = usePagedList<HousingListing>(JSON.stringify([city, listFilter]), (cursor, signal) =>
    fetchHousingPage({ city, limit: HOUSING_PAGE_SIZE, cursor, filter: housingFilterToParams(listFilter), signal }).then((page) => ({
      items: page.listings,
      nextCursor: page.nextCursor,
      total: page.total,
      meta: { areaCounts: page.areaCounts, waitingRoommates: page.waitingRoommates } satisfies HousingPageMeta,
    })),
  )
  const filteredPosts = paged.items
  const loading = paged.loading
  const refreshListings = useCallback(async () => {
    await paged.reload()
  }, [paged])

  const activeFilterCount = useMemo(() => {
    let count = 0
    if (listingKind !== 'all') count += 1
    if (listingKind === 'unit' && unitType !== 'all') count += 1
    if (listingKind === 'room' && roomType !== 'all') count += 1
    if (neighborhood !== 'all') count += 1
    if (isHousingPriceFilterActive(listingKind, priceMin, priceMax)) count += 1
    count += perks.length
    if (photosOnly) count += 1
    if (roommatesOnly) count += 1
    return count
  }, [
    listingKind,
    unitType,
    roomType,
    neighborhood,
    perks,
    priceMin,
    priceMax,
    photosOnly,
    roommatesOnly,
  ])

  const pageMeta = paged.meta as HousingPageMeta | undefined
  const neighborhoodOptions = useMemo(() => {
    const counts = pageMeta?.areaCounts ?? {}
    return { ordered: orderHousingAreas(city, counts), counts }
  }, [pageMeta, city])
  // 룸메이트 대기 chip: only when this city has such listings (stays while on so it can be turned off)
  const roommateCounts = pageMeta?.waitingRoommates ?? { total: 0, matching: 0 }
  const showRoommatesChip = roommatesOnly || roommateCounts.total > 0

  const summaryLabel = useMemo(() => {
    const parts: string[] = []
    if (listingKind !== 'all') {
      parts.push(t(`listingKinds.${listingKind}.label`))
    }
    if (listingKind === 'unit' && unitType !== 'all') {
      parts.push(t(`unitTypes.${unitType}`))
    }
    if (listingKind === 'room' && roomType !== 'all') {
      parts.push(t(`roomTypes.${roomType}`))
    }
    if (neighborhood !== 'all') parts.push(neighborhood)
    if (
      listingKind !== 'all' &&
      isHousingPriceFilterActive(listingKind, priceMin, priceMax)
    ) {
      parts.push(formatPriceRangeLabel(t, listingKind, priceMin, priceMax))
    }
    for (const perk of perks) {
      if (HOUSING_PERKS.some((item) => item.id === perk)) {
        parts.push(t(`perks.${perk}`))
      }
    }
    if (photosOnly) parts.push(t('list.photosOnly'))
    if (roommatesOnly) parts.push(t('list.roommatesChip'))
    if (parts.length === 0) {
      return t('list.summaryAll', { count: paged.total })
    }
    return t('list.summaryFiltered', {
      count: paged.total,
      filters: parts.join(' · '),
    })
  }, [
    t,
    listingKind,
    unitType,
    roomType,
    neighborhood,
    perks,
    priceMin,
    priceMax,
    photosOnly,
    roommatesOnly,
    paged.total,
  ])

  function applyListingKind(
    next: ListingKindFilter,
    target: 'applied' | 'draft',
  ) {
    const range = defaultPriceRange(next)
    if (target === 'applied') {
      setListingKind(next)
      setUnitType('all')
      setRoomType('all')
      setPriceMin(range.min)
      setPriceMax(range.max)
      return
    }
    setDraftListingKind(next)
    setDraftUnitType('all')
    setDraftRoomType('all')
    setDraftPriceMin(range.min)
    setDraftPriceMax(range.max)
  }

  function openFilters() {
    setDraftListingKind(listingKind)
    setDraftUnitType(unitType)
    setDraftRoomType(roomType)
    setDraftNeighborhood(neighborhood)
    setDraftPerks(perks)
    setDraftPhotosOnly(photosOnly)
    setDraftRoommatesOnly(roommatesOnly)
    setDraftPriceMin(priceMin)
    setDraftPriceMax(priceMax)
    setFiltersOpen(true)
  }

  function applyFilters() {
    setListingKind(draftListingKind)
    setUnitType(draftListingKind === 'unit' ? draftUnitType : 'all')
    setRoomType(draftListingKind === 'room' ? draftRoomType : 'all')
    setNeighborhood(draftNeighborhood)
    setPerks(draftPerks)
    setPhotosOnly(draftPhotosOnly)
    setRoommatesOnly(draftRoommatesOnly)
    setPriceMin(draftPriceMin)
    setPriceMax(draftPriceMax)
    setFiltersOpen(false)
  }

  function clearAllFilters() {
    const range = defaultPriceRange('all')
    setListingKind('all')
    setUnitType('all')
    setRoomType('all')
    setNeighborhood('all')
    setPerks([])
    setPhotosOnly(false)
    setRoommatesOnly(false)
    setPriceMin(range.min)
    setPriceMax(range.max)
    setDraftListingKind('all')
    setDraftUnitType('all')
    setDraftRoomType('all')
    setDraftNeighborhood('all')
    setDraftPerks([])
    setDraftPhotosOnly(false)
    setDraftRoommatesOnly(false)
    setDraftPriceMin(range.min)
    setDraftPriceMax(range.max)
  }

  function toggleQuickPerk(id: HousingPerkId) {
    setPerks((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  function toggleQuickPrice(min: number, max: number) {
    if (listingKind === 'all') return
    const bounds = getHousingPriceBounds(listingKind)
    const active = priceMin === min && priceMax === max
    setPriceMin(active ? bounds.min : min)
    setPriceMax(active ? bounds.max : max)
  }

  function toggleDraftPerk(id: HousingPerkId) {
    setDraftPerks((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  const [draftResultCount, setDraftResultCount] = useState(0)
  useEffect(() => {
    if (!filtersOpen) return
    const abort = new AbortController()
    const timer = window.setTimeout(() => {
      const draft = {
        kind: draftListingKind,
        unit: draftUnitType,
        room: draftRoomType,
        area: draftNeighborhood,
        perks: draftPerks,
        min: draftPriceMin,
        max: draftPriceMax,
        photos: draftPhotosOnly,
        roommates: draftRoommatesOnly,
      }
      void fetchHousingPage({ city, limit: 1, filter: housingFilterToParams(draft), signal: abort.signal })
        .then((page) => setDraftResultCount(page.total))
        .catch(() => {})
    }, 200)
    return () => {
      window.clearTimeout(timer)
      abort.abort()
    }
  }, [
    filtersOpen,
    city,
    draftListingKind,
    draftUnitType,
    draftRoomType,
    draftNeighborhood,
    draftPerks,
    draftPriceMin,
    draftPriceMax,
    draftPhotosOnly,
    draftRoommatesOnly,
  ])

  const pricePresets =
    listingKind === 'all' ? [] : getHousingPricePresets(listingKind)
  const draftPriceBounds =
    draftListingKind === 'all'
      ? getHousingPriceBounds('unit')
      : getHousingPriceBounds(draftListingKind)
  const draftPricePresets =
    draftListingKind === 'all' ? [] : getHousingPricePresets(draftListingKind)
  const activePricePreset = getHousingPricePresetId(
    listingKind,
    priceMin,
    priceMax,
  )
  const draftPricePreset = getHousingPricePresetId(
    draftListingKind,
    draftPriceMin,
    draftPriceMax,
  )

  return (
    <PullToRefresh onRefresh={refreshListings} className='flex flex-1 flex-col'>
    <BoardPageShell
      width='wide'
      className='flex flex-1 flex-col'
      // 다른 게시판 + 앱 카드 (웹에서는 매물을 올리지 않아서 글쓰기 카드는 없음)
      rail={
        <CommunityBoardRail
          boardId='housing'
          boardTitle={t('list.title')}
          writeHref=''
          writeLabel=''
          showWrite={false}
          beforeBoards={
            // 매물 찾기: the quick filters next to the list on desktop (owner 11-23); the full sheet stays one click away
            <RailFilterCard
              title={tCommunity('rail.housingFilterTitle')}
              count={paged.total}
              action={
                <button
                  type='button'
                  onClick={openFilters}
                  className='flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-[var(--foreground)] text-[13.5px] font-semibold text-white transition hover:bg-black'
                >
                  <FiltersIcon className='size-3.5' />
                  {tCommunity('rail.moreFilters')}
                  {activeFilterCount > 0 ? ` · ${activeFilterCount}` : ''}
                </button>
              }
            >
              <HousingSegmentTabs active='rent' className='mt-3 flex w-full [&>a]:flex-1 [&>a]:justify-center' />
              {pricePresets.length ? (
              <RailChipGroup label={tCommunity('rail.price')}>
                {pricePresets.map((preset) => (
                  <RailChip key={preset.id} active={activePricePreset === preset.id} onClick={() => toggleQuickPrice(preset.min, preset.max)}>
                    {listingKind === 'all' ? preset.label : formatPriceRangeLabel(t, listingKind, preset.min, preset.max)}
                  </RailChip>
                ))}
              </RailChipGroup>
              ) : null}
              <RailChipGroup label={tCommunity('rail.perks')}>
                {showRoommatesChip ? (
                  <RailChip active={roommatesOnly} onClick={() => setRoommatesOnly((prev) => !prev)}>
                    <span className='inline-flex items-center gap-1'>
                      <PeopleIcon className='size-3.5' />
                      {t('list.roommatesChip')}
                      {roommateCounts.matching > 0 ? ` ${roommateCounts.matching}` : ''}
                    </span>
                  </RailChip>
                ) : null}
                <RailChip active={photosOnly} onClick={() => setPhotosOnly((prev) => !prev)}>
                  {t('list.photosOnly')}
                </RailChip>
                {QUICK_PERKS.map((perk) => (
                  <RailChip key={perk.id} active={perks.includes(perk.id)} onClick={() => toggleQuickPerk(perk.id)}>
                    {t(`perks.${perk.id}`)}
                  </RailChip>
                ))}
              </RailChipGroup>
            </RailFilterCard>
          }
        />
      }
    >
      <header className='pt-4 sm:pt-5 lg:pt-6'>
        <h1 className='font-bold leading-[1.1] tracking-[-0.035em] text-[var(--foreground)] text-[1.75rem] sm:text-[2.1rem] lg:text-[2.5rem]'>
          {t('list.title')}
        </h1>
        {/* Misaeng desktop: the 렌트 / 룸메이트 switch is at the top of 매물 찾기 in the right rail */}
        <HousingSegmentTabs active='rent' className='mt-4 lg:hidden' />
        <p className='mt-3 max-w-2xl text-[13px] leading-[1.45] text-[var(--muted)] sm:mt-3.5 sm:text-[14px] sm:leading-relaxed lg:text-[15px]'>
          {t('list.subtitle', {
            brand: BRAND_CONFIG.name,
            city: getCity(city).name,
          })}
        </p>

        {/* 필터 + 빠른 태그 (예전 디자인). Misaeng desktop: in the right rail instead */}
        <div className={cn('mt-4 flex items-center gap-2 sm:mt-5 sm:gap-2.5', 'lg:hidden')}>
          <button
            type='button'
            onClick={openFilters}
            className={cn(
              'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold touch-manipulation transition sm:h-9 sm:px-3.5 sm:text-[13px]',
              activeFilterCount > 0
                ? 'border-[var(--foreground)] bg-white text-[var(--foreground)]'
                : 'border-[#dddddd] bg-white text-[var(--foreground)] hover:border-[#b0b0b0]',
            )}
          >
            <FiltersIcon className='size-3.5' />
            {t('list.filters')}
            {activeFilterCount > 0 && (
              <span className='inline-flex min-w-4.5 items-center justify-center rounded-full bg-[var(--foreground)] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white'>
                {activeFilterCount}
              </span>
            )}
          </button>

          <span
            className='hidden h-6 w-px shrink-0 bg-[#dddddd] sm:block'
            aria-hidden
          />

          <div className='relative min-w-0 flex-1'>
            <div
              ref={chipScrollRef}
              onScroll={updateChipScrollHint}
              className='overflow-x-auto overflow-y-hidden scroll-smooth py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
            >
              <div
                className='flex w-max items-center gap-1.5 pr-12'
                role='listbox'
                aria-label={t('list.quickFilters')}
              >
                {showRoommatesChip ? (
                  <QuickChip
                    label={t('list.roommatesChip')}
                    icon={<PeopleIcon className='size-3.5' />}
                    count={roommateCounts.matching > 0 ? roommateCounts.matching : undefined}
                    active={roommatesOnly}
                    onClick={() => setRoommatesOnly((prev) => !prev)}
                  />
                ) : null}
                {pricePresets.map((preset) => (
                  <QuickChip
                    key={preset.id}
                    label={
                      listingKind === 'all'
                        ? preset.label
                        : formatPriceRangeLabel(
                            t,
                            listingKind,
                            preset.min,
                            preset.max,
                          )
                    }
                    active={activePricePreset === preset.id}
                    onClick={() => toggleQuickPrice(preset.min, preset.max)}
                  />
                ))}
                <QuickChip
                  label={t('list.photosOnly')}
                  active={photosOnly}
                  onClick={() => setPhotosOnly((prev) => !prev)}
                />
                {QUICK_PERKS.map((perk) => (
                  <QuickChip
                    key={perk.id}
                    label={t(`perks.${perk.id}`)}
                    active={perks.includes(perk.id)}
                    onClick={() => toggleQuickPerk(perk.id)}
                  />
                ))}
              </div>
            </div>

            {chipEdge.left && (
              <div className='pointer-events-none absolute inset-y-0 left-0 z-10 flex w-14 items-center'>
                <div
                  aria-hidden
                  className='absolute inset-y-0 left-0 w-8 bg-white'
                />
                <div
                  aria-hidden
                  className='absolute inset-y-0 left-7 right-0 bg-gradient-to-r from-white to-transparent'
                />
                <button
                  type='button'
                  aria-label={t('list.previousFilters')}
                  onClick={() => scrollChips('left')}
                  className='pointer-events-auto relative ml-0.5 inline-flex size-6 items-center justify-center rounded-full border border-[#dddddd] bg-white text-[var(--foreground)] shadow-sm'
                >
                  <ChevronIcon className='size-3.5 rotate-180' />
                </button>
              </div>
            )}

            {chipEdge.right && (
              <div className='pointer-events-none absolute inset-y-0 right-0 z-10 flex w-14 items-center justify-end'>
                <div
                  aria-hidden
                  className='absolute inset-y-0 right-0 w-8 bg-white'
                />
                <div
                  aria-hidden
                  className='absolute inset-y-0 right-7 left-0 bg-gradient-to-l from-white to-transparent'
                />
                <button
                  type='button'
                  aria-label={t('list.moreFilters')}
                  onClick={() => scrollChips('right')}
                  className='pointer-events-auto relative mr-0.5 inline-flex size-6 items-center justify-center rounded-full border border-[#dddddd] bg-white text-[var(--foreground)] shadow-sm'
                >
                  <ChevronIcon className='size-3.5' />
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <section className='flex-1 pb-14 pt-4 sm:pb-16 sm:pt-5'>
        {loading ? (
          <>
            <Skeleton className='mb-3.5 h-3.5 w-36' />
            <HousingPostCardSkeletonGrid />
          </>
        ) : paged.total === 0 && activeFilterCount === 0 ? (
          // No listings in this city at all: not a filter problem, so no "reset filters" button
          <EmptyState
            title={t('list.emptyCity.title', { city: getCity(city).name })}
            description={t('list.emptyCity.description')}
          />
        ) : filteredPosts.length === 0 ? (
          <EmptyState
            title={t('list.empty.title')}
            description={t('list.empty.description')}
            actionLabel={t('list.empty.action')}
            onAction={clearAllFilters}
          />
        ) : (
          <>
            <p className='mb-3.5 text-[12px] font-medium text-[var(--muted)] sm:mb-4 sm:text-[13px]'>
              {summaryLabel}
            </p>
            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-4 md:grid-cols-3 lg:gap-5'>
              {filteredPosts.map((listing, index) => (
                <HousingPostCard
                  key={listing.id}
                  listing={listing}
                  priority={index < 3}
                  highlightRoomType={
                    listingKind === 'room' ? roomType : 'all'
                  }
                />
              ))}
            </div>
            <PagedListFooter
              sentinelRef={paged.sentinelRef}
              hasMore={paged.hasMore}
              loadingMore={paged.loadingMore}
              failed={Boolean(paged.error)}
              onRetry={paged.retry}
              retryLabel={tCommon('actions.retry')}
              failedLabel={tCommon('errors.generic')}
            />
          </>
        )}
      </section>

      <BottomSheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title={t('list.filters')}
        maxHeightClassName='max-h-[min(85dvh,720px)]'
        footer={
          <div className='flex items-center justify-between gap-3 px-5 py-4'>
            <button
              type='button'
              onClick={() => {
                setDraftListingKind('all')
                setDraftUnitType('all')
                setDraftRoomType('all')
                setDraftNeighborhood('all')
                setDraftPerks([])
                setDraftPhotosOnly(false)
                setDraftRoommatesOnly(false)
                setDraftPriceMin(getHousingPriceBounds('unit').min)
                setDraftPriceMax(getHousingPriceBounds('unit').max)
              }}
              className='text-[14px] font-semibold text-[var(--foreground)] underline underline-offset-2 touch-manipulation'
            >
              {t('list.sheet.clearAll')}
            </button>
            <button
              type='button'
              onClick={applyFilters}
              className='inline-flex h-11 min-w-[140px] items-center justify-center rounded-full bg-[var(--foreground)] px-5 text-[14px] font-semibold text-white touch-manipulation hover:bg-[var(--navy-light)]'
            >
              {t('list.sheet.showResults', { count: draftResultCount })}
            </button>
          </div>
        }
      >
        <div className='space-y-7 overflow-x-hidden px-3 pb-2'>
            <section>
              <h4 className='text-[15px] font-semibold text-[var(--foreground)]'>
                {t('list.sheet.lookingFor')}
              </h4>
              <div className='mt-3 grid grid-cols-2 gap-2'>
                {HOUSING_LISTING_KINDS.map((kind) => {
                  const active = draftListingKind === kind.id
                  return (
                    <button
                      key={kind.id}
                      type='button'
                      onClick={() =>
                        applyListingKind(
                          active ? 'all' : kind.id,
                          'draft',
                        )
                      }
                      className={cn(
                        'rounded-2xl border px-3.5 py-3 text-left touch-manipulation transition',
                        active
                          ? 'border-[var(--foreground)] bg-white'
                          : 'border-black/[0.08] bg-white hover:border-black/15',
                      )}
                    >
                      <span className='block text-[13px] font-semibold text-[var(--foreground)]'>
                        {t(`listingKinds.${kind.id}.label`)}
                      </span>
                      <span className='mt-0.5 block text-[11px] leading-snug text-[var(--muted)]'>
                        {t(`listingKinds.${kind.id}.description`)}
                      </span>
                    </button>
                  )
                })}
              </div>
            </section>

            {draftListingKind === 'unit' && (
              <>
                <section>
                  <h4 className='text-[15px] font-semibold text-[var(--foreground)]'>
                    {t('list.sheet.unitType')}
                  </h4>
                  <div className='mt-3 flex flex-wrap gap-2'>
                    <SheetChip
                      label={t('list.sheet.all')}
                      active={draftUnitType === 'all'}
                      onClick={() => setDraftUnitType('all')}
                    />
                    {HOUSING_UNIT_TYPES.map((type) => (
                      <SheetChip
                        key={type.id}
                        label={t(`unitTypes.${type.id}`)}
                        active={draftUnitType === type.id}
                        onClick={() => setDraftUnitType(type.id)}
                      />
                    ))}
                  </div>
                </section>

                <section>
                  <h4 className='text-[15px] font-semibold text-[var(--foreground)]'>
                    {t('list.sheet.price')}
                  </h4>
                  <p className='mt-1 text-[12px] text-[var(--muted)]'>
                    {t('list.sheet.unitRent')}
                  </p>
                  <RangeSlider
                    className='mt-4 px-1'
                    min={draftPriceBounds.min}
                    max={draftPriceBounds.max}
                    step={HOUSING_PRICE_STEP}
                    valueMin={draftPriceMin}
                    valueMax={draftPriceMax}
                    onChange={({ min, max }) => {
                      setDraftPriceMin(min)
                      setDraftPriceMax(max)
                    }}
                    formatValue={(value) =>
                      value >= draftPriceBounds.max
                        ? `$${value.toLocaleString()}+`
                        : `$${value.toLocaleString()}`
                    }
                  />
                  <div className='mt-4 flex flex-wrap gap-2'>
                    {draftPricePresets.map((preset) => (
                      <SheetChip
                        key={preset.id}
                        label={formatPriceRangeLabel(
                          t,
                          draftListingKind,
                          preset.min,
                          preset.max,
                        )}
                        active={draftPricePreset === preset.id}
                        onClick={() => {
                          if (draftPricePreset === preset.id) {
                            setDraftPriceMin(draftPriceBounds.min)
                            setDraftPriceMax(draftPriceBounds.max)
                            return
                          }
                          setDraftPriceMin(preset.min)
                          setDraftPriceMax(preset.max)
                        }}
                      />
                    ))}
                  </div>
                </section>
              </>
            )}

            {draftListingKind === 'room' && (
              <>
                <section>
                  <h4 className='text-[15px] font-semibold text-[var(--foreground)]'>
                    {t('list.sheet.roomType')}
                  </h4>
                  <div className='mt-3 flex flex-wrap gap-2'>
                    <SheetChip
                      label={t('list.sheet.all')}
                      active={draftRoomType === 'all'}
                      onClick={() => setDraftRoomType('all')}
                    />
                    {HOUSING_ROOM_TYPES.map((type) => (
                      <SheetChip
                        key={type.id}
                        label={t(`roomTypes.${type.id}`)}
                        active={draftRoomType === type.id}
                        onClick={() => setDraftRoomType(type.id)}
                      />
                    ))}
                  </div>
                </section>

                <section>
                  <h4 className='text-[15px] font-semibold text-[var(--foreground)]'>
                    {t('list.sheet.price')}
                  </h4>
                  <p className='mt-1 text-[12px] text-[var(--muted)]'>
                    {t('list.sheet.roomRent')}
                  </p>
                  <RangeSlider
                    className='mt-4 px-1'
                    min={draftPriceBounds.min}
                    max={draftPriceBounds.max}
                    step={HOUSING_PRICE_STEP}
                    valueMin={draftPriceMin}
                    valueMax={draftPriceMax}
                    onChange={({ min, max }) => {
                      setDraftPriceMin(min)
                      setDraftPriceMax(max)
                    }}
                    formatValue={(value) =>
                      value >= draftPriceBounds.max
                        ? `$${value.toLocaleString()}+`
                        : `$${value.toLocaleString()}`
                    }
                  />
                  <div className='mt-4 flex flex-wrap gap-2'>
                    {draftPricePresets.map((preset) => (
                      <SheetChip
                        key={preset.id}
                        label={formatPriceRangeLabel(
                          t,
                          draftListingKind,
                          preset.min,
                          preset.max,
                        )}
                        active={draftPricePreset === preset.id}
                        onClick={() => {
                          if (draftPricePreset === preset.id) {
                            setDraftPriceMin(draftPriceBounds.min)
                            setDraftPriceMax(draftPriceBounds.max)
                            return
                          }
                          setDraftPriceMin(preset.min)
                          setDraftPriceMax(preset.max)
                        }}
                      />
                    ))}
                  </div>
                </section>
              </>
            )}

            {showRoommatesChip || draftRoommatesOnly ? (
              <section>
                <h4 className='text-[15px] font-semibold text-[var(--foreground)]'>
                  {t('list.sheet.roommates')}
                </h4>
                <div className='mt-3 flex flex-wrap gap-2'>
                  <SheetChip
                    label={t('list.roommatesOnly')}
                    active={draftRoommatesOnly}
                    onClick={() => setDraftRoommatesOnly((prev) => !prev)}
                  />
                </div>
              </section>
            ) : null}

            <section>
              <h4 className='text-[15px] font-semibold text-[var(--foreground)]'>
                {t('list.sheet.photos')}
              </h4>
              <div className='mt-3 flex flex-wrap gap-2'>
                <SheetChip
                  label={t('list.photosOnly')}
                  active={draftPhotosOnly}
                  onClick={() => setDraftPhotosOnly((prev) => !prev)}
                />
              </div>
            </section>

            <section>
              <h4 className='text-[15px] font-semibold text-[var(--foreground)]'>
                {t('list.sheet.benefits')}
              </h4>
              <div className='mt-3 flex flex-wrap gap-2'>
                {HOUSING_BENEFIT_PERKS.filter((perkId) => perkId !== 'roommate-waiting').map((perkId) => {
                  const perk = HOUSING_PERKS.find((item) => item.id === perkId)
                  if (!perk) return null
                  return (
                    <SheetChip
                      key={perk.id}
                      label={t(`perks.${perk.id}`)}
                      active={draftPerks.includes(perk.id)}
                      onClick={() => toggleDraftPerk(perk.id)}
                    />
                  )
                })}
              </div>
            </section>

            <section>
              <h4 className='text-[15px] font-semibold text-[var(--foreground)]'>
                {t('list.sheet.amenities')}
              </h4>
              <div className='mt-3 flex flex-wrap gap-2'>
                {HOUSING_AMENITY_PERKS.map((perkId) => {
                  const perk = HOUSING_PERKS.find((item) => item.id === perkId)
                  if (!perk) return null
                  return (
                    <SheetChip
                      key={perk.id}
                      label={t(`perks.${perk.id}`)}
                      active={draftPerks.includes(perk.id)}
                      onClick={() => toggleDraftPerk(perk.id)}
                    />
                  )
                })}
              </div>
            </section>

            <section>
              <h4 className='text-[15px] font-semibold text-[var(--foreground)]'>
                {t('list.sheet.area')}
              </h4>
              <div className='mt-3 flex flex-wrap gap-2'>
                <SheetChip
                  label={t('list.sheet.all')}
                  active={draftNeighborhood === 'all'}
                  onClick={() => setDraftNeighborhood('all')}
                />
                {neighborhoodOptions.ordered.map((area) => (
                  <SheetChip
                    key={area}
                    label={`${area}${
                      neighborhoodOptions.counts[area]
                        ? ` · ${neighborhoodOptions.counts[area]}`
                        : ''
                    }`}
                    active={draftNeighborhood === area}
                    onClick={() => setDraftNeighborhood(area)}
                  />
                ))}
              </div>
            </section>
          </div>
      </BottomSheet>
    </BoardPageShell>
    </PullToRefresh>
  )
}
