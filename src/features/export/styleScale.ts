/**
 * Map artboard-space style pixels (spacing / radius / borders / watermark fontSize)
 * onto export pixels using artboardScale(exportWidth, artboardWidth).
 *
 * Session style values are authored in the stable artboard coordinate space
 * (ARTBOARD_LONG_EDGE, typically 1000 on the long side). Export canvases are
 * larger, so the caller passes that scale. Do not pass the live window-fitted
 * preview width — that made export appearance follow the window.
 */

export function scaleStyleLengths(
  style: {
    spacing: number
    radius: number
    borders: { top: number; right: number; bottom: number; left: number }
  },
  scale: number,
): {
  spacing: number
  radius: number
  borders: { top: number; right: number; bottom: number; left: number }
} {
  const s = Number.isFinite(scale) && scale > 0 ? scale : 1
  return {
    spacing: Math.max(0, style.spacing * s),
    radius: Math.max(0, style.radius * s),
    borders: {
      top: Math.max(0, style.borders.top * s),
      right: Math.max(0, style.borders.right * s),
      bottom: Math.max(0, style.borders.bottom * s),
      left: Math.max(0, style.borders.left * s),
    },
  }
}
