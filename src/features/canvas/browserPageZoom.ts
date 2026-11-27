/**
 * Detect whether the *browser* (not the workspace camera) is zoomed, so
 * Ctrl/Cmd+0 can still restore page zoom when a gesture leaked through.
 *
 * `visualViewport.scale` reflects pinch-zoom. Ctrl/Cmd +/− page zoom in
 * Chromium usually leaves that scale at 1; we then try snapping
 * outerWidth/innerWidth to a common zoom step, and ignore ratios that look
 * like docked devtools rather than a real zoom level.
 */

export const BROWSER_ZOOM_EPS = 0.02

export const COMMON_PAGE_ZOOM_LEVELS = [
  0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5,
] as const

export type CtrlZeroIntent = 'restore-browser' | 'fit-workspace'

export function snapToCommonPageZoom(ratio: number, tolerance = 0.04): number | null {
  if (!Number.isFinite(ratio) || ratio <= 0) return null
  let best: number | null = null
  let bestDist = Infinity
  for (const level of COMMON_PAGE_ZOOM_LEVELS) {
    const dist = Math.abs(ratio - level)
    if (dist < bestDist) {
      bestDist = dist
      best = level
    }
  }
  if (best === null || bestDist > tolerance) return null
  return best
}

export function inferPageZoomFromViewport(input: {
  visualViewportScale?: number | null
  outerWidth?: number
  innerWidth?: number
}): number {
  const vv = input.visualViewportScale
  if (typeof vv === 'number' && Number.isFinite(vv) && Math.abs(vv - 1) > BROWSER_ZOOM_EPS) {
    return vv
  }
  const { outerWidth, innerWidth } = input
  if (
    typeof outerWidth === 'number' &&
    typeof innerWidth === 'number' &&
    outerWidth > 0 &&
    innerWidth > 0
  ) {
    const snapped = snapToCommonPageZoom(outerWidth / innerWidth)
    if (snapped !== null) return snapped
  }
  return 1
}

export function isBrowserPageZoomed(scale: number, epsilon: number = BROWSER_ZOOM_EPS): boolean {
  return Number.isFinite(scale) && Math.abs(scale - 1) > epsilon
}

export function ctrlZeroIntent(
  browserScale: number,
  epsilon: number = BROWSER_ZOOM_EPS,
): CtrlZeroIntent {
  return isBrowserPageZoomed(browserScale, epsilon) ? 'restore-browser' : 'fit-workspace'
}

export function measureBrowserPageZoom(): number {
  if (typeof window === 'undefined') return 1
  return inferPageZoomFromViewport({
    visualViewportScale: window.visualViewport?.scale,
    outerWidth: window.outerWidth,
    innerWidth: window.innerWidth,
  })
}
