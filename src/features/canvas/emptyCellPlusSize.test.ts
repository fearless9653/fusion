import { describe, expect, it } from 'vitest'
import { computeArtboardSize, previewCssScale } from '@/shared/lib'
import {
  EMPTY_CELL_PLUS_ARTBOARD_PX,
  EMPTY_CELL_PLUS_HIT_MIN_PX,
  EMPTY_CELL_PLUS_ICON_MAX_PX,
  EMPTY_CELL_PLUS_ICON_MIN_PX,
  emptyCellPlusSize,
} from './emptyCellPlusSize'

describe('emptyCellPlusSize', () => {
  it('is 48px when the preview long edge matches the artboard', () => {
    const artboard = computeArtboardSize(1, 1)
    const { iconPx, hitPx } = emptyCellPlusSize(previewCssScale(1000, artboard.width))
    expect(iconPx).toBeCloseTo(EMPTY_CELL_PLUS_ARTBOARD_PX)
    expect(hitPx).toBeCloseTo(EMPTY_CELL_PLUS_ARTBOARD_PX)
  })

  it('scales down with a smaller contain-fitted preview', () => {
    const artboard = computeArtboardSize(1, 1)
    const mid = emptyCellPlusSize(previewCssScale(800, artboard.width))
    const narrow = emptyCellPlusSize(previewCssScale(500, artboard.width))
    expect(mid.iconPx).toBeCloseTo(38.4)
    expect(narrow.iconPx).toBeCloseTo(24)
    expect(narrow.iconPx).toBeLessThan(mid.iconPx)
    expect(mid.iconPx).toBeLessThan(EMPTY_CELL_PLUS_ARTBOARD_PX)
  })

  it('does not grow past the original 48px on a large preview', () => {
    const { iconPx, hitPx } = emptyCellPlusSize(1.5)
    expect(iconPx).toBe(EMPTY_CELL_PLUS_ICON_MAX_PX)
    expect(hitPx).toBe(EMPTY_CELL_PLUS_ICON_MAX_PX)
  })

  it('keeps a minimum glyph and a larger hit target on a tiny preview', () => {
    const { iconPx, hitPx } = emptyCellPlusSize(0.2)
    expect(iconPx).toBe(EMPTY_CELL_PLUS_ICON_MIN_PX)
    expect(hitPx).toBe(EMPTY_CELL_PLUS_HIT_MIN_PX)
    expect(hitPx).toBeGreaterThan(iconPx)
  })

  it('enlarges the hit target once the scaled glyph drops below the hit minimum', () => {
    const { iconPx, hitPx } = emptyCellPlusSize(0.5)
    expect(iconPx).toBeCloseTo(24)
    expect(hitPx).toBe(EMPTY_CELL_PLUS_HIT_MIN_PX)
  })

  it('falls back to the artboard size when scale is missing', () => {
    expect(emptyCellPlusSize(0).iconPx).toBe(EMPTY_CELL_PLUS_ARTBOARD_PX)
    expect(emptyCellPlusSize(Number.NaN).iconPx).toBe(EMPTY_CELL_PLUS_ARTBOARD_PX)
    expect(emptyCellPlusSize(-1).iconPx).toBe(EMPTY_CELL_PLUS_ARTBOARD_PX)
  })
})
