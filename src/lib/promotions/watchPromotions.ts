import type { PromotionPlace, RunningPromotion } from './promotions'

/** setTimeout can't hold more than ~24 days: a later end is looked at again then */
const MAX_WAIT_MS = 2 ** 31 - 1

/**
 * Asks once for the notices running now and hands over those for one place; again when one ends (the page may stay open
 * past it). A failed request hands over nothing, so nothing shows: the web keeps no saved copy. Returns the stop.
 */
export function watchPromotions(locale: string, place: PromotionPlace, onChange: (list: RunningPromotion[]) => void): () => void {
  let alive = true
  let timer: ReturnType<typeof setTimeout> | undefined
  const show = (list: RunningPromotion[]) => {
    if (!alive) return
    const now = Date.now()
    const open = list.filter((item) => item.endsAt >= now)
    onChange(open)
    if (open.length) timer = setTimeout(() => show(open), Math.min(MAX_WAIT_MS, Math.min(...open.map((item) => item.endsAt)) - now + 1))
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
}
