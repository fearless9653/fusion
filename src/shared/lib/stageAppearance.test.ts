import { describe, expect, it } from 'vitest'
import { STAGE_GAP_FILL, STAGE_WATERMARK_INK } from './stageAppearance'

describe('stage appearance', () => {
  it('uses stable hex values shared by preview and export', () => {
    expect(STAGE_GAP_FILL).toBe('#e2e8f0')
    expect(STAGE_WATERMARK_INK).toBe('#000000')
  })
})
