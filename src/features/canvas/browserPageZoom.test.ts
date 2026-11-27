import { describe, expect, it } from 'vitest'
import {
  BROWSER_ZOOM_EPS,
  ctrlZeroIntent,
  inferPageZoomFromViewport,
  isBrowserPageZoomed,
  snapToCommonPageZoom,
} from './browserPageZoom'

describe('snapToCommonPageZoom', () => {
  it('snaps nearby ratios onto common browser zoom steps', () => {
    expect(snapToCommonPageZoom(1.25)).toBe(1.25)
    expect(snapToCommonPageZoom(1.24)).toBe(1.25)
    expect(snapToCommonPageZoom(0.9)).toBe(0.9)
  })

  it('rejects ratios that look like docked UI rather than a zoom step', () => {
    expect(snapToCommonPageZoom(1.4)).toBeNull()
    expect(snapToCommonPageZoom(0)).toBeNull()
    expect(snapToCommonPageZoom(Number.NaN)).toBeNull()
  })
})

describe('inferPageZoomFromViewport', () => {
  it('prefers pinch-zoom from visualViewport.scale', () => {
    expect(
      inferPageZoomFromViewport({
        visualViewportScale: 1.5,
        outerWidth: 1280,
        innerWidth: 1280,
      }),
    ).toBe(1.5)
  })

  it('treats a near-1 visualViewport scale as 100% and uses outer/inner', () => {
    expect(
      inferPageZoomFromViewport({
        visualViewportScale: 1,
        outerWidth: 1600,
        innerWidth: 1280,
      }),
    ).toBe(1.25)
  })

  it('returns 100% when outer/inner is not a known zoom step', () => {
    expect(
      inferPageZoomFromViewport({
        visualViewportScale: 1,
        outerWidth: 1800,
        innerWidth: 1280,
      }),
    ).toBe(1)
  })

  it('returns 100% when no useful measurements exist', () => {
    expect(inferPageZoomFromViewport({})).toBe(1)
    expect(inferPageZoomFromViewport({ visualViewportScale: 1 + BROWSER_ZOOM_EPS / 2 })).toBe(1)
  })
})

describe('ctrlZeroIntent', () => {
  it('fits the workspace when the page is already at 100%', () => {
    expect(ctrlZeroIntent(1)).toBe('fit-workspace')
    expect(ctrlZeroIntent(1.01)).toBe('fit-workspace')
    expect(ctrlZeroIntent(Number.NaN)).toBe('fit-workspace')
  })

  it('releases Ctrl/Cmd+0 to the browser when page zoom is not 100%', () => {
    expect(ctrlZeroIntent(1.25)).toBe('restore-browser')
    expect(ctrlZeroIntent(0.9)).toBe('restore-browser')
    expect(isBrowserPageZoomed(1.25)).toBe(true)
    expect(isBrowserPageZoomed(1)).toBe(false)
  })
})
