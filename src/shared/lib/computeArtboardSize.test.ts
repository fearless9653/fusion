import { describe, expect, it } from 'vitest'
import { ARTBOARD_LONG_EDGE, artboardScale, computeArtboardSize } from './computeArtboardSize'

describe('computeArtboardSize', () => {
  it('uses a 1000px long edge for a square ratio', () => {
    expect(computeArtboardSize(1, 1)).toEqual({
      width: ARTBOARD_LONG_EDGE,
      height: ARTBOARD_LONG_EDGE,
    })
  })

  it('keeps the long edge on the wider side', () => {
    expect(computeArtboardSize(16, 9)).toEqual({
      width: ARTBOARD_LONG_EDGE,
      height: ARTBOARD_LONG_EDGE * (9 / 16),
    })
    expect(computeArtboardSize(4, 3).height).toBeCloseTo(750)
  })

  it('keeps the long edge on the taller side', () => {
    expect(computeArtboardSize(9, 16)).toEqual({
      width: ARTBOARD_LONG_EDGE * (9 / 16),
      height: ARTBOARD_LONG_EDGE,
    })
  })

  it('returns zeros for non-positive or non-finite ratios', () => {
    expect(computeArtboardSize(0, 1)).toEqual({ width: 0, height: 0 })
    expect(computeArtboardSize(1, 0)).toEqual({ width: 0, height: 0 })
    expect(computeArtboardSize(-16, 9)).toEqual({ width: 0, height: 0 })
    expect(computeArtboardSize(Number.NaN, 1)).toEqual({ width: 0, height: 0 })
  })
})

describe('artboardScale', () => {
  it('is outputWidth / artboardWidth', () => {
    const artboard = computeArtboardSize(1, 1)
    expect(artboardScale(800, artboard.width)).toBeCloseTo(0.8)
    expect(artboardScale(500, artboard.width)).toBeCloseTo(0.5)
    expect(artboardScale(4000, 800)).toBeCloseTo(5)
    expect(artboardScale(2000, 500)).toBeCloseTo(4)
  })

  it('falls back to 1 when either length is missing/zero', () => {
    expect(artboardScale(800, 0)).toBe(1)
    expect(artboardScale(0, 1000)).toBe(1)
  })
})

describe('style scale mapping', () => {
  it('uses the artboard, not the window-fitted preview, for export scale', () => {
    const artboard = computeArtboardSize(1, 1)
    const exportWidth = 4000
    const exportScale = artboardScale(exportWidth, artboard.width)
    expect(exportScale).toBeCloseTo(4)

    // Two window sizes must not change export once the artboard is the reference.
    expect(exportScale).not.toBeCloseTo(artboardScale(exportWidth, 400))
    expect(exportScale).not.toBeCloseTo(artboardScale(exportWidth, 1200))
    expect(artboardScale(exportWidth, artboard.width)).toBeCloseTo(4)
  })

  it('scales preview CSS lengths with the visible frame, not as raw artboard px', () => {
    const artboard = computeArtboardSize(1, 1)
    const spacing = 10
    const narrow = artboardScale(400, artboard.width)
    const mid = artboardScale(800, artboard.width)
    expect(spacing * narrow).toBeCloseTo(4)
    expect(spacing * mid).toBeCloseTo(8)
    expect(spacing * narrow).toBeLessThan(spacing * mid)
  })
})
