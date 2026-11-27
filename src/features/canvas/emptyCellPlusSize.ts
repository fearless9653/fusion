/**
 * Preview-only size of the empty-cell plus control (CSS pixels).
 *
 * The glyph was authored as a fixed 48px SVG on a typical desktop preview,
 * which matches 48 artboard units on the 1000-long-edge artboard. Scale it
 * with previewCssScale so small contain-fitted stages no longer show an
 * oversized plus. Clamp so it stays visible and tappable, and never larger
 * than the original 48px on a large preview. Export does not draw this icon.
 */
export const EMPTY_CELL_PLUS_ARTBOARD_PX = 48
export const EMPTY_CELL_PLUS_ICON_MIN_PX = 18
export const EMPTY_CELL_PLUS_ICON_MAX_PX = 48
/** Hit target can be slightly larger than the glyph on a small preview. */
export const EMPTY_CELL_PLUS_HIT_MIN_PX = 32

export function emptyCellPlusSize(previewCssScale: number): { iconPx: number; hitPx: number } {
  const scale = Number.isFinite(previewCssScale) && previewCssScale > 0 ? previewCssScale : 1
  const iconPx = Math.min(
    EMPTY_CELL_PLUS_ICON_MAX_PX,
    Math.max(EMPTY_CELL_PLUS_ICON_MIN_PX, EMPTY_CELL_PLUS_ARTBOARD_PX * scale),
  )
  const hitPx = Math.max(iconPx, EMPTY_CELL_PLUS_HIT_MIN_PX)
  return { iconPx, hitPx }
}
