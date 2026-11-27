import { describe, expect, it } from 'vitest'
import { stylePxScale } from '@/features/export'
import { ARTBOARD_LONG_EDGE, computeArtboardSize, previewCssScale } from './computeArtboardSize'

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

describe('previewCssScale', () => {
  it('is visibleWidth / artboardWidth', () => {
    const artboard = computeArtboardSize(1, 1)
    expect(previewCssScale(800, artboard.width)).toBeCloseTo(0.8)
    expect(previewCssScale(500, artboard.width)).toBeCloseTo(0.5)
  })

  it('falls back to 1 when either length is missing/zero', () => {
    expect(previewCssScale(800, 0)).toBe(1)
    expect(previewCssScale(0, 1000)).toBe(1)
  })
})

describe('style scale mapping', () => {
  it('uses the artboard, not the window-fitted preview, for export scale', () => {
    const artboard = computeArtboardSize(1, 1)
    const exportWidth = 4000
    const exportScale = stylePxScale(exportWidth, artboard.width)
    expect(exportScale).toBeCloseTo(4)

    // Two window sizes must not change export once the artboard is the reference.
    expect(exportScale).not.toBeCloseTo(stylePxScale(exportWidth, 400))
    expect(exportScale).not.toBeCloseTo(stylePxScale(exportWidth, 1200))
    expect(stylePxScale(exportWidth, artboard.width)).toBeCloseTo(4)
  })

  it('scales preview CSS lengths with the visible frame, not as raw artboard px', () => {
    const artboard = computeArtboardSize(1, 1)
    const spacing = 10
    const narrow = previewCssScale(400, artboard.width)
    const mid = previewCssScale(800, artboard.width)
    expect(spacing * narrow).toBeCloseTo(4)
    expect(spacing * mid).toBeCloseTo(8)
    expect(spacing * narrow).toBeLessThan(spacing * mid)
  })
})
