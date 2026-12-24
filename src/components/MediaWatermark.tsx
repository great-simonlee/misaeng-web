import type { CSSProperties } from 'react'

/**
 * Misaeng logo watermark drawn ON TOP of a listing photo / video (owner 2026-12-23) — display only, the files are untouched.
 * Centered on the picture itself (owner 2026-12-23: moved from the bottom-right corner, more transparent); logo ≈30% of the
 * shorter side (72–220px), white at 35% with a faint shadow. Not clickable, not selectable, hidden from screen readers.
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
  /** extra px the logo moves up (e.g. to clear a native video control bar) */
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
    left: '50%',
    top: '50%',
    transform: lift ? `translate(-50%, calc(-50% - ${lift / 2}px))` : 'translate(-50%, -50%)',
    width: 'clamp(72px, 30cqmin, 220px)',
    height: 'auto',
    opacity: 0.35,
    // orange mark → white, then a faint dark shadow (the shadow colour is set after the invert, so it stays dark)
    filter: 'brightness(0) invert(1) drop-shadow(0 1px 2px rgba(0,0,0,0.2))',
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
