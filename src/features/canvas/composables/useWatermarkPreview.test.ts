import { computed } from 'vue'
import { describe, expect, it } from 'vitest'
import { DEFAULT_STYLE } from '@/entities/session'
import {
  estimateTextSize,
  resolveWatermarkPosition,
  watermarkSingleAnchor,
} from '@/features/watermark'
import { computeArtboardSize, previewCssScale } from '@/shared/lib'
import { useWatermarkPreview } from './useWatermarkPreview'

describe('useWatermarkPreview', () => {
  it('layouts in artboard space and scales positions into the visible frame', () => {
    const artboard = computeArtboardSize(1, 1)
    const visibleWidth = 200
    const scale = previewCssScale(visibleWidth, artboard.width)
    expect(scale).toBeCloseTo(0.2)

    const fontSize = 20
    const style = computed(() => ({
      ...DEFAULT_STYLE,
      watermark: {
        ...DEFAULT_STYLE.watermark,
        enabled: true,
        text: 'wm',
        fontSize,
        opacity: 1,
        rotation: 0,
        density: 2,
        mode: 'single' as const,
        position: 'bottom-right' as const,
      },
    }))

    const preview = useWatermarkPreview(
      style,
      computed(() => artboard),
      computed(() => scale),
    )

    const metrics = estimateTextSize('wm', fontSize)
    const artboardAnchor = watermarkSingleAnchor(
      resolveWatermarkPosition(style.value.watermark),
      artboard.width,
      artboard.height,
      metrics,
      0,
    )
    expect(preview.value.mode).toBe('single')
    expect(preview.value.items).toHaveLength(1)
    expect(preview.value.items[0]!.x).toBeCloseTo(artboardAnchor.x * scale)
    expect(preview.value.items[0]!.y).toBeCloseTo(artboardAnchor.y * scale)

    // Visible-space layout would clamp fontSize 20 * 0.2 = 4 up to 8 and diverge.
    const scaledMetrics = estimateTextSize('wm', fontSize * scale)
    const visibleAnchor = watermarkSingleAnchor(
      'bottom-right',
      visibleWidth,
      visibleWidth,
      scaledMetrics,
      0,
    )
    expect(preview.value.items[0]!.x).not.toBeCloseTo(visibleAnchor.x)
  })
})
