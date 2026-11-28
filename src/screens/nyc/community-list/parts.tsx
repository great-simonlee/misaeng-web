'use client'

import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react'
import { BottomSheetSelect } from '@components'
import {
  FOOD_CATEGORIES,
  FOOD_CUISINES,
  getFoodCuisineLabel,
  type FoodCuisineId,
} from '@lib/community/food'
import {
  EMPTY_EMPLOYER_FILTER,
  STATUS_EMPLOYER_OPTIONS,
  STATUS_EMPLOYER_OTHER_VALUE,
  translateStatusEmployerOption,
  type EmployerFilter,
} from '@lib/constants/statusEmployer'
import { useT } from '@lib/i18n/client'
import { cn } from '@lib'
import type { FoodCategoryId } from '@/types/nyc'
import { BoardQuickChip } from '@widgets/nyc/BoardListToolbar'
import { ChipScrollRow } from '@widgets/nyc/ChipScrollRow'
import { FoodCategoryIcon } from '@widgets/nyc/FoodCategoryBadge'
import { byBrand } from '@lib/brand/design'

/** body overflow-x / PullToRefresh transform 때문에 sticky가 깨져 fixed로 고정 */
export function FoodCategoryStickyBar({
  foodCategory,
  setFoodCategory,
  foodCuisine,
  setFoodCuisine,
}: {
  foodCategory: FoodCategoryId | 'all'
  setFoodCategory: Dispatch<SetStateAction<FoodCategoryId | 'all'>>
  foodCuisine: FoodCuisineId | 'all'
  setFoodCuisine: Dispatch<SetStateAction<FoodCuisineId | 'all'>>
}) {
  const t = useT('community')
  const tFood = useT('food')
  const sentinelRef = useRef<HTMLDivElement>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const [stuck, setStuck] = useState(false)
  const [barHeight, setBarHeight] = useState(0)

  useEffect(() => {
    const bar = barRef.current
    if (!bar) return
    const sync = () => setBarHeight(bar.offsetHeight)
    sync()
    const ro = new ResizeObserver(sync)
    ro.observe(bar)
    return () => ro.disconnect()
  }, [stuck])

  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel) return

    let observer: IntersectionObserver | null = null

    function navOffsetPx() {
      return window.matchMedia('(min-width: 640px)').matches ? 64 : 56
    }

    function connect() {
      const target = sentinelRef.current
      if (!target) return
      observer?.disconnect()
      observer = new IntersectionObserver(
        ([entry]) => {
          setStuck(!entry.isIntersecting)
        },
        {
          root: null,
          threshold: 0,
          rootMargin: `-${navOffsetPx()}px 0px 0px 0px`,
        }
      )
      observer.observe(target)
    }

    connect()
    const mq = window.matchMedia('(min-width: 640px)')
    const onChange = () => connect()
    mq.addEventListener('change', onChange)
    return () => {
      mq.removeEventListener('change', onChange)
      observer?.disconnect()
    }
  }, [])

  const chips = (
    <div className='space-y-2'>
      <ChipScrollRow
        ariaLabel={t('list.foodVibeAria')}
        edgeColor='#ffffff'
        leading={
          <BoardQuickChip
            label={t('list.all')}
            active={foodCategory === 'all'}
            onClick={() => setFoodCategory('all')}
          />
        }
      >
        {FOOD_CATEGORIES.map((cat) => (
          <BoardQuickChip
            key={cat.id}
            label={tFood(`categories.${cat.id}`)}
            active={foodCategory === cat.id}
            onClick={() => setFoodCategory(cat.id)}
            icon={<FoodCategoryIcon categoryId={cat.id} className='size-3.5' />}
          />
        ))}
      </ChipScrollRow>
      <ChipScrollRow
        ariaLabel={t('list.cuisineAria')}
        edgeColor='#ffffff'
        leading={
          <BoardQuickChip
            label={t('list.allCuisines')}
            active={foodCuisine === 'all'}
            onClick={() => setFoodCuisine('all')}
          />
        }
      >
        {FOOD_CUISINES.map((cuisine) => (
          <BoardQuickChip
            key={cuisine.id}
            label={getFoodCuisineLabel(cuisine.id, tFood) ?? cuisine.label}
            active={foodCuisine === cuisine.id}
            onClick={() => setFoodCuisine(cuisine.id)}
          />
        ))}
      </ChipScrollRow>
    </div>
  )

  return (
    <>
      {/* 마진 없는 센티넬 — 여백은 unstuck 바에만 줘서 고정 시 빈 공간이 안 남게 */}
      <div ref={sentinelRef} className='h-0 w-full' aria-hidden />
      <div
        ref={barRef}
        className={cn(
          'z-[90]',
          byBrand('', 'border-b border-black/[0.04] bg-white/95 backdrop-blur-md supports-[backdrop-filter]:bg-white/85'),
          // In place it sits on the page canvas; once pinned under the header it turns to frosted canvas
          stuck
            ? byBrand('fixed inset-x-0 top-14 border-b border-black/[0.05] bg-[var(--canvas)]/90 py-2.5 backdrop-blur-md sm:top-16', 'fixed inset-x-0 top-14 py-2.5 sm:top-16')
            : byBrand('relative -mx-4 mt-2 bg-transparent px-4 py-2 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8', 'relative -mx-4 mt-2 px-4 py-2 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8')
        )}
      >
        {stuck ? <div className='mx-auto max-w-7xl px-4 sm:px-6 lg:px-8'>{chips}</div> : chips}
      </div>
      {stuck ? <div style={{ height: barHeight }} aria-hidden /> : null}
    </>
  )
}

export function EmployerFilterSection({
  value,
  onChange,
}: {
  value: EmployerFilter
  onChange: (next: EmployerFilter) => void
}) {
  const t = useT('community')
  const tRoot = useT()
  const categoryOptions = STATUS_EMPLOYER_OPTIONS.filter(
    (option) => option.value !== STATUS_EMPLOYER_OTHER_VALUE
  ).map((option) => ({
    ...option,
    label: translateStatusEmployerOption(tRoot, option.value),
  }))

  return (
    <section>
      <h4 className='text-[14px] font-semibold text-[var(--foreground)]'>
        {t('list.company')}
      </h4>
      <div className='mt-2 flex flex-wrap gap-1.5' aria-label={t('list.companyFilterAria')}>
        <BoardQuickChip
          label={t('list.all')}
          active={value.mode === 'all'}
          onClick={() => onChange(EMPTY_EMPLOYER_FILTER)}
        />
        <BoardQuickChip
          label={t('list.companyName')}
          active={value.mode === 'name'}
          onClick={() => onChange({ mode: 'name', name: value.name, category: '' })}
        />
        <BoardQuickChip
          label={t('list.companyCategory')}
          active={value.mode === 'category'}
          onClick={() => onChange({ mode: 'category', name: '', category: value.category })}
        />
      </div>
      {value.mode === 'name' ? (
        <input
          value={value.name}
          onChange={(e) => onChange({ ...value, mode: 'name', name: e.target.value })}
          placeholder={t('list.companyNamePlaceholder')}
          className='mt-2 h-11 w-full rounded-xl border border-black/[0.08] bg-[#fafbfc] px-3.5 text-[15px] outline-none transition placeholder:text-[var(--muted)] focus:border-black/20 focus:bg-white'
        />
      ) : null}
      {value.mode === 'category' ? (
        <div className='mt-2'>
          <BottomSheetSelect
            title={t('list.companyCategory')}
            value={value.category}
            options={categoryOptions}
            onChange={(category) => onChange({ mode: 'category', name: '', category })}
            placeholder={t('list.companyCategoryPlaceholder')}
            emptyOption={{ value: '', label: t('list.none') }}
            overlayClassName='z-[10060]'
          />
        </div>
      ) : null}
    </section>
  )
}

export function FilterChipSection<T extends string>({
  title,
  ariaLabel,
  options,
  value,
  onChange,
}: {
  title: string
  ariaLabel: string
  options: ReadonlyArray<{ id: T; label: string }>
  value: T
  onChange: (value: T) => void
}) {
  return (
    <section>
      <h4 className='text-[14px] font-semibold text-[var(--foreground)]'>{title}</h4>
      <div className='mt-2 flex flex-wrap gap-1.5' aria-label={ariaLabel}>
        {options.map((option) => (
          <BoardQuickChip
            key={option.id}
            label={option.label}
            active={value === option.id}
            onClick={() => onChange(option.id)}
          />
        ))}
      </div>
    </section>
  )
}

export function MapIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth='1.9'
      className={className}
      aria-hidden
    >
      <path
        strokeLinecap='round'
        strokeLinejoin='round'
        d='M9 4.5 3.75 6.75v12.75L9 17.25l6 2.25 5.25-2.25V4.5L15 6.75 9 4.5Z'
      />
      <path strokeLinecap='round' strokeLinejoin='round' d='M9 4.5v12.75M15 6.75v12.75' />
    </svg>
  )
}

export function ListIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth='1.9'
      className={className}
      aria-hidden
    >
      <path strokeLinecap='round' d='M8 7h12M8 12h12M8 17h12' />
      <path strokeLinecap='round' d='M4 7h.01M4 12h.01M4 17h.01' />
    </svg>
  )
}
