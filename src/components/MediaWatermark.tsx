import type { CSSProperties } from 'react'

/**
 * Misaeng logo watermark drawn ON TOP of a listing photo / video (owner 2026-12-23) — display only, the files are untouched.
 * Bottom-right of the picture itself, inset ≈4% of its shorter side; logo ≈15% of the shorter side (28–112px); white at 75%
 * with a soft shadow so it reads on light walls and dark floors. Not clickable, not selectable, hidden from screen readers.
 *
 * Place it inside the (position: relative) box that holds the media. `aspect` = the media's width / height when it is drawn
 * object-contain (letterboxed): the logo then sits on the rendered picture rect, not the box corner. Pure CSS — container
 * query units (cqw / cqh / cqmin) size and place it, so it follows every resize with no JS. Omit `aspect` for object-cover.
 */
export function MediaWatermark({
  aspect,
  lift = 0,
  className,
}: {
  aspect?: number | null
  /** extra px above the inset (e.g. to clear a native video control bar) */
  lift?: number
  className?: string
}) {
  const ratio = aspect && Number.isFinite(aspect) && aspect > 0 ? aspect : null
  const box: CSSProperties = { containerType: 'size' }
  // The picture rect of an object-contain image: as wide as fits, height from the ratio, centered (like the media itself)
  const rect: CSSProperties = ratio
    ? { containerType: 'size', position: 'relative', width: `min(100cqw, ${ratio} * 100cqh)`, aspectRatio: String(ratio) }
    : { containerType: 'size', position: 'absolute', inset: 0 }
  const logo: CSSProperties = {
    position: 'absolute',
    right: '4cqmin',
    bottom: lift ? `calc(4cqmin + ${lift}px)` : '4cqmin',
    width: 'clamp(28px, 15cqmin, 112px)',
    height: 'auto',
    opacity: 0.75,
    // orange mark → white, then a soft dark shadow (the shadow colour is set after the invert, so it stays dark)
    filter: 'brightness(0) invert(1) drop-shadow(0 1px 2px rgba(0,0,0,0.35)) drop-shadow(0 0 6px rgba(0,0,0,0.18))',
  }
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-0 z-[5] flex select-none items-center justify-center ${className ?? ''}`}
      style={box}
    >
      <div style={rect}>
        {/* eslint-disable-next-line @next/next/no-img-element -- tiny static mark, no optimizer round trip */}
        <img src='/img/ms_logo.png' alt='' draggable={false} style={logo} />
      </div>
    </div>
  )
}
