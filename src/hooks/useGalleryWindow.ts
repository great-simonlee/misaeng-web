'use client'

import { useState } from 'react'

/**
 * Which gallery slides may load their image (owner 2026-12-23, media egress guard): the current slide and its
 * neighbours (± `radius`; `wrap` for galleries whose first slide swipes to the last), plus every slide already shown
 * once, so swiping back never blanks or refetches. A gallery of 30 photos no longer downloads all 30 when it opens; each swipe fetches at most one
 * new photo ahead. `resetKey` (e.g. the listing id) starts over for a different gallery.
 */
export function useGalleryWindow(
  active: number | readonly number[],
  count: number,
  resetKey?: string,
  { radius = 1, wrap = false }: { radius?: number; wrap?: boolean } = {},
) {
  const [state, setState] = useState<{ key: string | undefined; seen: ReadonlySet<number> }>(() => ({
    key: resetKey,
    seen: new Set<number>(),
  }))

  const wanted: number[] = []
  if (count > 0) {
    for (const current of typeof active === 'number' ? [active] : active) {
      for (let offset = -radius; offset <= radius; offset += 1) {
        const index = current + offset
        if (wrap) wanted.push(((index % count) + count) % count)
        else if (index >= 0 && index < count) wanted.push(index)
      }
    }
  }

  // Grow the set during render (React's "adjust state while rendering" pattern): no extra effect pass, no flicker
  const stale = state.key !== resetKey
  const base = stale ? new Set<number>() : state.seen
  if (stale || wanted.some((index) => !base.has(index))) {
    const next = new Set(base)
    for (const index of wanted) next.add(index)
    setState({ key: resetKey, seen: next })
    return (index: number) => next.has(index)
  }
  return (index: number) => base.has(index)
}
