import { computed, ref, watch, type ComputedRef, type Ref } from 'vue'
import {
  FIT_WORKSPACE_CAMERA,
  WORKSPACE_PRINT_PREVIEW_ZOOM_MIN,
  WORKSPACE_ZOOM_MAX,
  WORKSPACE_ZOOM_MIN,
  type Point,
  type Size,
  type WorkspaceCamera,
  fitWorkspaceSize,
  isWorkspaceOverflowing,
  nextScaleFromStep,
  panWorkspaceBy,
  retainWorkspaceFocus,
  scaleAfterWheelDelta,
  workspaceCanvasStyle,
  zoomWorkspaceAt,
} from '@/features/canvas/workspaceCamera'

export function useWorkspaceViewport(
  stageSize: Ref<Size>,
  aspectRatio: ComputedRef<{ width: number; height: number }>,
) {
  const camera = ref<WorkspaceCamera>({ ...FIT_WORKSPACE_CAMERA })

  const fitSize = computed(() =>
    fitWorkspaceSize(stageSize.value, aspectRatio.value.width, aspectRatio.value.height),
  )

  const isOverflowing = computed(() =>
    isWorkspaceOverflowing(fitSize.value, camera.value.scale, stageSize.value),
  )

  const zoomPercent = computed(() => Math.round(camera.value.scale * 100))
  const canZoomIn = computed(() => camera.value.scale < WORKSPACE_ZOOM_MAX - 1e-6)
  const canZoomOut = computed(() => camera.value.scale > WORKSPACE_ZOOM_MIN + 1e-6)
  const pointerScale = computed(() => camera.value.scale)

  const canvasTransformStyle = computed(() => {
    const pos = workspaceCanvasStyle(fitSize.value, camera.value, stageSize.value)
    return {
      position: 'absolute' as const,
      left: `${pos.left}px`,
      top: `${pos.top}px`,
      transform: `scale(${pos.scale})`,
      transformOrigin: 'top left',
    }
  })

  let prevFit: Size = { ...fitSize.value }
  let prevStage: Size = { ...stageSize.value }

  watch([stageSize, fitSize], () => {
    const nextStage = stageSize.value
    const nextFit = fitSize.value
    const stageChanged =
      prevStage.width !== nextStage.width || prevStage.height !== nextStage.height
    const fitChanged = prevFit.width !== nextFit.width || prevFit.height !== nextFit.height
    if (stageChanged || fitChanged) {
      camera.value = retainWorkspaceFocus({
        camera: camera.value,
        prevFit,
        nextFit,
        nextStage,
      })
    }
    prevFit = { ...nextFit }
    prevStage = { ...nextStage }
  })

  function fitToWindow(): void {
    camera.value = { ...FIT_WORKSPACE_CAMERA }
  }

  function zoomStep(direction: 1 | -1, origin?: Point): void {
    camera.value = zoomWorkspaceAt({
      camera: camera.value,
      fit: fitSize.value,
      stage: stageSize.value,
      nextScale: nextScaleFromStep(camera.value.scale, direction),
      origin,
    })
  }

  function zoomWheel(deltaY: number, deltaMode: number, origin?: Point): void {
    camera.value = zoomWorkspaceAt({
      camera: camera.value,
      fit: fitSize.value,
      stage: stageSize.value,
      nextScale: scaleAfterWheelDelta(camera.value.scale, deltaY, deltaMode),
      origin,
    })
  }

  function zoomTo(nextScale: number, origin?: Point): void {
    camera.value = zoomWorkspaceAt({
      camera: camera.value,
      fit: fitSize.value,
      stage: stageSize.value,
      nextScale,
      origin,
    })
  }

  function snapZoomTo(nextScale: number): void {
    camera.value = zoomWorkspaceAt({
      camera: camera.value,
      fit: fitSize.value,
      stage: stageSize.value,
      nextScale,
      minScale: WORKSPACE_PRINT_PREVIEW_ZOOM_MIN,
    })
  }

  function pan(dx: number, dy: number): void {
    camera.value = panWorkspaceBy(camera.value, fitSize.value, stageSize.value, dx, dy)
  }

  function setPan(panX: number, panY: number): void {
    camera.value = panWorkspaceBy(
      { scale: camera.value.scale, panX: 0, panY: 0 },
      fitSize.value,
      stageSize.value,
      panX,
      panY,
    )
  }

  return {
    camera,
    fitSize,
    isOverflowing,
    zoomPercent,
    canZoomIn,
    canZoomOut,
    pointerScale,
    canvasTransformStyle,
    fitToWindow,
    zoomStep,
    zoomWheel,
    zoomTo,
    snapZoomTo,
    pan,
    setPan,
  }
}
