import { onUnmounted, ref, watch, type ComputedRef, type Ref } from 'vue'
import {
  PRINT_PREVIEW_ZOOM_GESTURE_IDLE_MS,
  reducePrintSizePreview,
  resolvePrintPreviewUserZoom,
  type PrintSizePreviewAction,
  type PrintSizePreviewTransition,
} from '@/features/canvas/printSizePreview'
import {
  WORKSPACE_ZOOM_MIN,
  workspaceScaleForPrintSize,
  type Point,
  type Size,
  type WorkspaceCamera,
} from '@/features/canvas/workspaceCamera'

type PrintPreset = { id: string; widthMm: number }

type ViewportZoom = {
  camera: Ref<WorkspaceCamera>
  zoomTo: (nextScale: number, origin?: Point) => void
  zoomStep: (direction: 1 | -1, origin?: Point) => void
  zoomWheel: (deltaY: number, deltaMode: number, origin?: Point) => void
  fitToWindow: () => void
  snapZoomTo: (nextScale: number) => void
}

/**
 * In-memory print-size preview lock. Snap and fit go through the reducer
 * and use the raw viewport methods, so they are not treated as user zoom.
 * Zoom-in from a locked preview below 25% jumps to the edit floor and holds
 * the rest of that gesture; zoom-out in that band is a no-op.
 */
export function usePrintSizePreview(opts: {
  printPreset: ComputedRef<PrintPreset | null>
  aspectRatio: ComputedRef<{ width: number; height: number }>
  fitSize: ComputedRef<Size>
  viewport: ViewportZoom
}) {
  const selected = ref(false)
  const { viewport } = opts
  let zoomGestureHeld = false
  let zoomGestureIdleTimer: ReturnType<typeof setTimeout> | null = null

  function clearZoomGestureHold(): void {
    zoomGestureHeld = false
    if (zoomGestureIdleTimer !== null) {
      clearTimeout(zoomGestureIdleTimer)
      zoomGestureIdleTimer = null
    }
  }

  function endZoomGesture(): void {
    clearZoomGestureHold()
  }

  function holdZoomGestureForIdle(): void {
    zoomGestureHeld = true
    if (zoomGestureIdleTimer !== null) clearTimeout(zoomGestureIdleTimer)
    zoomGestureIdleTimer = setTimeout(() => {
      zoomGestureIdleTimer = null
      zoomGestureHeld = false
    }, PRINT_PREVIEW_ZOOM_GESTURE_IDLE_MS)
  }

  function armDetentHold(kind: 'wheel' | 'pointer'): void {
    if (kind === 'wheel') holdZoomGestureForIdle()
    else {
      if (zoomGestureIdleTimer !== null) {
        clearTimeout(zoomGestureIdleTimer)
        zoomGestureIdleTimer = null
      }
      zoomGestureHeld = true
    }
  }

  function applySnap(): void {
    const preset = opts.printPreset.value
    if (!preset) return
    viewport.snapZoomTo(workspaceScaleForPrintSize(preset.widthMm, opts.fitSize.value))
  }

  function applyTransition(
    next: PrintSizePreviewTransition,
    onApplyZoom?: () => void,
    detentHold?: 'wheel' | 'pointer',
  ): void {
    selected.value = next.selected
    if (next.camera === 'snap') {
      clearZoomGestureHold()
      applySnap()
      return
    }
    if (next.camera === 'fit') {
      clearZoomGestureHold()
      viewport.fitToWindow()
      return
    }
    if (next.camera === 'edit-floor') {
      viewport.zoomTo(WORKSPACE_ZOOM_MIN)
      if (detentHold) armDetentHold(detentHold)
      return
    }
    if (next.camera === 'apply-zoom') onApplyZoom?.()
  }

  function dispatch(action: PrintSizePreviewAction): void {
    applyTransition(reducePrintSizePreview(selected.value, action))
  }

  function resolveUserZoom(intent: 'in' | 'out'): PrintSizePreviewTransition {
    return resolvePrintPreviewUserZoom(
      selected.value,
      viewport.camera.value.scale,
      intent,
      zoomGestureHeld,
    )
  }

  function onRulerClick(): void {
    if (!opts.printPreset.value) return
    dispatch({ type: 'ruler-click' })
  }

  function zoomTo(nextScale: number, origin?: Point): void {
    if (zoomGestureHeld) return
    const current = viewport.camera.value.scale
    const intent: 'in' | 'out' | null =
      nextScale > current + 1e-6 ? 'in' : nextScale < current - 1e-6 ? 'out' : null
    if (!intent) return
    const next = resolveUserZoom(intent)
    applyTransition(next, () => viewport.zoomTo(nextScale, origin), 'pointer')
  }

  function zoomStep(direction: 1 | -1, origin?: Point): void {
    const next = resolveUserZoom(direction > 0 ? 'in' : 'out')
    applyTransition(next, () => viewport.zoomStep(direction, origin))
  }

  function zoomWheel(deltaY: number, deltaMode: number, origin?: Point): void {
    if (deltaY === 0) return
    if (zoomGestureHeld) {
      holdZoomGestureForIdle()
      return
    }
    const intent: 'in' | 'out' = deltaY < 0 ? 'in' : 'out'
    const next = resolveUserZoom(intent)
    applyTransition(next, () => viewport.zoomWheel(deltaY, deltaMode, origin), 'wheel')
  }

  function fitToWindow(): void {
    dispatch({ type: 'fit-to-window' })
  }

  onUnmounted(() => {
    clearZoomGestureHold()
  })

  watch(
    [
      () => opts.printPreset.value?.id ?? null,
      () => opts.aspectRatio.value.width,
      () => opts.aspectRatio.value.height,
      () => opts.fitSize.value.width,
      () => opts.fitSize.value.height,
    ],
    ([printSizeId, aspectW, aspectH], [prevPrintSizeId, prevAspectW, prevAspectH]) => {
      const aspectChanged =
        printSizeId !== prevPrintSizeId || aspectW !== prevAspectW || aspectH !== prevAspectH
      if (aspectChanged) {
        dispatch({
          type: 'aspect-change',
          hasPrintPreset: printSizeId !== null,
        })
        return
      }
      dispatch({ type: 'stage-resize' })
    },
  )

  return {
    selected,
    onRulerClick,
    zoomTo,
    zoomStep,
    zoomWheel,
    fitToWindow,
    endZoomGesture,
  }
}
