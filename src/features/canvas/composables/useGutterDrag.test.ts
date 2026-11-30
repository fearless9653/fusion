import { describe, expect, it } from 'vitest'
import {
  GUTTER_HIT_MIN_PX,
  GUTTER_VISUAL_MIN_PX,
  gutterHitPx,
  gutterVisualPx,
} from './useGutterDrag'

describe('gutterHitPx', () => {
  it('uses the legacy 8px minimum when gap is 0', () => {
    expect(GUTTER_HIT_MIN_PX).toBe(8)
    expect(gutterHitPx(0)).toBe(8)
  })

  it('follows gap when gap is wider than the minimum', () => {
    expect(gutterHitPx(40)).toBe(40)
  })

  it('clamps negative gap to the minimum', () => {
    expect(gutterHitPx(-4)).toBe(GUTTER_HIT_MIN_PX)
  })
})

describe('gutterVisualPx', () => {
  it('uses the 4px minimum when the gap is narrower than the hit target', () => {
    expect(GUTTER_VISUAL_MIN_PX).toBe(4)
    expect(gutterVisualPx(0)).toBe(4)
    expect(gutterVisualPx(3)).toBe(4)
  })

  it('follows gap when gap is at least the visual minimum', () => {
    expect(gutterVisualPx(12)).toBe(12)
    expect(gutterVisualPx(40)).toBe(40)
  })

  it('never exceeds the hit thickness', () => {
    expect(gutterVisualPx(0)).toBeLessThan(gutterHitPx(0))
    expect(gutterVisualPx(40)).toBe(gutterHitPx(40))
  })
})
