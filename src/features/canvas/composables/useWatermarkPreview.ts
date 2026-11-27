import { computed, type ComputedRef, type Ref } from 'vue'
import type { CollageStyle } from '@/entities/session'
import {
  estimateTextSize,
  resolveWatermarkMode,
  resolveWatermarkPosition,
  watermarkSingleAnchor,
  watermarkTileOffsets,
} from '@/features/watermark'

function resolveCssScale(scale: number | undefined): number {
  return typeof scale === 'number' && Number.isFinite(scale) && scale > 0 ? scale : 1
}

/**
 * Layout watermark marks in artboard space (unscaled fontSize), then scale
 * positions into the visible contain-fitted frame. This keeps tile/single math
 * identical to export and avoids double-scaling, including the layout
 * `Math.max(8, fontSize)` floor which must not be applied to already-scaled CSS px.
 */
export function useWatermarkPreview(
  style: ComputedRef<CollageStyle>,
  artboardSize:
    Ref<{ width: number; height: number }> | ComputedRef<{ width: number; height: number }>,
  cssScale?: Ref<number> | ComputedRef<number>,
) {
  return computed(() => {
    const wm = style.value.watermark
    if (!wm.enabled || !wm.text.trim()) {
      return { mode: 'tile' as const, items: [] as Array<{ x: number; y: number }> }
    }
    const w = artboardSize.value.width
    const h = artboardSize.value.height
    if (w <= 0 || h <= 0) {
      return { mode: 'tile' as const, items: [] as Array<{ x: number; y: number }> }
    }
    const text = wm.text.trim()
    const metrics = estimateTextSize(text, wm.fontSize)
    const mode = resolveWatermarkMode(wm)
    const scale = resolveCssScale(cssScale?.value)
    if (mode === 'single') {
      const a = watermarkSingleAnchor(resolveWatermarkPosition(wm), w, h, metrics, wm.rotation)
      return { mode: 'single' as const, items: [{ x: a.x * scale, y: a.y * scale }] }
    }
    // Center-relative offsets (same metrics/step as drawWatermark), then to CSS px.
    return {
      mode: 'tile' as const,
      items: watermarkTileOffsets(w, h, wm.fontSize, wm.density, metrics).map((p) => ({
        x: p.x * scale,
        y: p.y * scale,
      })),
    }
  })
}
