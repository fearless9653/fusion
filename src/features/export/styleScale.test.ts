import { describe, expect, it } from 'vitest'
import { scaleStyleLengths } from './styleScale'

describe('scaleStyleLengths', () => {
  it('scales spacing, radius, and per-side borders', () => {
    const out = scaleStyleLengths(
      { spacing: 10, radius: 20, borders: { top: 10, right: 10, bottom: 10, left: 10 } },
      4,
    )
    expect(out.spacing).toBe(40)
    expect(out.radius).toBe(80)
    expect(out.borders).toEqual({ top: 40, right: 40, bottom: 40, left: 40 })
  })
})
