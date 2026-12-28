'use client'

import { useEffect, useState } from 'react'

import { useLocale } from '@lib/i18n/client'
import type { PromotionPlace, RunningPromotion } from '@lib/promotions/promotions'

/** Promotion notices running now for one place on the web. Empty while loading, when none runs or the request fails. */
export function usePromotions(place: PromotionPlace): RunningPromotion[] {
  const locale = useLocale()
  const [promotions, setPromotions] = useState<RunningPromotion[]>([])

  useEffect(() => {
    let alive = true
    let timer: ReturnType<typeof setTimeout> | undefined
    /** Drops what has ended, and looks again when the next one ends (the page may stay open past it). */
    const show = (list: RunningPromotion[]) => {
      if (!alive) return
      const now = Date.now()
      const open = list.filter((item) => item.endsAt >= now)
      setPromotions(open)
      const wait = Math.min(...open.map((item) => item.endsAt)) - now + 1
      // setTimeout can't hold more than ~24 days
      if (wait < 2 ** 31) timer = setTimeout(() => show(open), wait)
    }
    void fetch(`/api/promotions?locale=${locale}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { promotions?: RunningPromotion[] } | null) =>
        show((body?.promotions ?? []).filter((item) => item.places.includes(place))),
      )
      .catch(() => {})
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [locale, place])

  return promotions
}
