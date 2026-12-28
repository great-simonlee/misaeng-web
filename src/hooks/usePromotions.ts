'use client'

import { useEffect, useState } from 'react'

import { useLocale } from '@lib/i18n/client'
import type { PromotionPlace, RunningPromotion } from '@lib/promotions/promotions'
import { watchPromotions } from '@lib/promotions/watchPromotions'

/** Promotion notices running now for one place on the web. Empty while loading, when none runs or the request fails. */
export function usePromotions(place: PromotionPlace): RunningPromotion[] {
  const locale = useLocale()
  const [promotions, setPromotions] = useState<RunningPromotion[]>([])

  useEffect(() => watchPromotions(locale, place, setPromotions), [locale, place])

  return promotions
}
