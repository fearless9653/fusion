/**
 * Stable collage artboard in style-coordinate pixels.
 *
 * Style lengths (spacing, borders, radius, watermark fontSize) were authored as
 * CSS pixels on a typical desktop fitted preview (~800-1000px long edge). This
 * artboard is that design space: a fixed long edge of 1000, with the short edge
 * following the current aspect ratio.
 *
 * We do not use the 4000px export cap (QUALITY_MAX_EDGE). If the artboard were
 * 4000, today's defaults (spacing 12, borders 12, radius 20, fontSize 25) would
 * render ~4-5x thinner and also change export output. Preview CSS then scales
 * these artboard lengths by artboardScale(visibleWidth, artboardWidth); export uses
 * artboardScale(exportWidth, artboardWidth). The visible DOM stays at the
 * contain-fitted stage size — we do not layout a 1000px (or 4000px) node and
 * CSS-transform it down.
 */
export const ARTBOARD_LONG_EDGE = 1000

export function computeArtboardSize(
  ratioW: number,
  ratioH: number,
): { width: number; height: number } {
  if (!(ratioW > 0) || !(ratioH > 0) || !Number.isFinite(ratioW) || !Number.isFinite(ratioH)) {
    return { width: 0, height: 0 }
  }
  if (ratioW >= ratioH) {
    return { width: ARTBOARD_LONG_EDGE, height: ARTBOARD_LONG_EDGE * (ratioH / ratioW) }
  }
  return { width: ARTBOARD_LONG_EDGE * (ratioW / ratioH), height: ARTBOARD_LONG_EDGE }
}

/**
 * Map artboard style pixels onto an output width (preview box or export canvas).
 * Preview passes the visible contain-fitted width; export passes the export width.
 */
export function artboardScale(outputWidth: number, artboardWidth: number): number {
  if (
    !(outputWidth > 0) ||
    !(artboardWidth > 0) ||
    !Number.isFinite(outputWidth) ||
    !Number.isFinite(artboardWidth)
  ) {
    return 1
  }
  return outputWidth / artboardWidth
}
