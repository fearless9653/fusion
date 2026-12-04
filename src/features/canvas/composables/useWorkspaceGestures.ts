import { computed, onMounted, onUnmounted, ref, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  ctrlZeroIntent,
  isBrowserPageZoomed,
  measureBrowserPageZoom,
} from '@/features/canvas/browserPageZoom'
import {
  isEditableTarget,
  isFusionSidebarTarget,
  isPointInStage,
  isWorkspacePanTarget,
  isWorkspaceZoomControlsTarget,
  stagePointFromClient,
  wheelPanDelta,
  workspaceShortcut,
  type Point,
} from '@/features/canvas/workspaceCamera'
import { showToast } from '@/shared/ui'
import type { useWorkspaceViewport } from './useWorkspaceViewport'

const BOARD_DRAG_THRESHOLD_PX = 8

type ViewportGestures = Pick<
  ReturnType<typeof useWorkspaceViewport>,
  | 'camera'
  | 'isOverflowing'
  | 'zoomWheel'
  | 'zoomStep'
  | 'zoomTo'
  | 'pan'
  | 'setPan'
  | 'fitToWindow'
>

export function useWorkspaceGestures(opts: {
  stageEl: Ref<HTMLElement | null>
  stageSize: Ref<{ width: number; height: number }>
  viewport: ViewportGestures
  cancelCellPointer: () => void
  cancelGutterDrag: () => void
  trySelectedCellWheel: (event: WheelEvent) => boolean
  onZoomGestureEnd?: () => void
}) {
  const { t } = useI18n()
  const { stageEl, stageSize, viewport } = opts
  const { camera, isOverflowing, zoomWheel, zoomStep, zoomTo, pan, setPan, fitToWindow } = viewport

  const boardDrag = ref<{
    pointerId: number
    startX: number
    startY: number
    originX: number
    originY: number
    moved: boolean
  } | null>(null)
  const panningBoard = computed(() => Boolean(boardDrag.value?.moved))
  let suppressBoardClick = false
  const pinchPointers = new Map<number, { x: number; y: number }>()
  let pinch: {
    distance: number
    scale: number
    panX: number
    panY: number
    midX: number
    midY: number
  } | null = null
  let gestureStartScale = 1

  function consumeBoardClickSuppression(): boolean {
    if (!suppressBoardClick) return false
    suppressBoardClick = false
    return true
  }

  function stageOriginFromClient(clientX: number, clientY: number): Point | undefined {
    const el = stageEl.value
    if (!el) return undefined
    const rect = el.getBoundingClientRect()
    const point = stagePointFromClient(clientX, clientY, rect)
    if (!isPointInStage(point, { width: rect.width, height: rect.height })) return undefined
    return point
  }

  function onWindowWheel(event: WheelEvent): void {
    if (!(event.ctrlKey || event.metaKey)) return
    if (isEditableTarget(event.target)) return
    event.preventDefault()
    if (isFusionSidebarTarget(event.target)) return
    zoomWheel(event.deltaY, event.deltaMode, stageOriginFromClient(event.clientX, event.clientY))
  }

  function onStageWheel(event: WheelEvent): void {
    if (event.ctrlKey || event.metaKey) return
    if (
      isEditableTarget(event.target) ||
      isFusionSidebarTarget(event.target) ||
      isWorkspaceZoomControlsTarget(event.target)
    ) {
      return
    }
    if (opts.trySelectedCellWheel(event)) return
    if (!isOverflowing.value) return
    event.preventDefault()
    const delta = wheelPanDelta(event)
    pan(-delta.x, -delta.y)
  }

  function onWindowKeyDown(event: KeyboardEvent): void {
    const action = workspaceShortcut(event)
    if (!action) return
    if (isEditableTarget(event.target)) return
    if (action === 'zero') {
      if (ctrlZeroIntent(measureBrowserPageZoom()) === 'restore-browser') return
      event.preventDefault()
      fitToWindow()
      return
    }
    event.preventDefault()
    zoomStep(action === 'in' ? 1 : -1)
  }

  function onMatPointerDown(event: PointerEvent): void {
    if (event.isPrimary === false) return
    if (typeof event.button === 'number' && event.button !== 0) return
    if (pinchPointers.size >= 2) return
    if (!isOverflowing.value) return
    if (!isWorkspacePanTarget(event.target)) return
    event.preventDefault()
    boardDrag.value = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: camera.value.panX,
      originY: camera.value.panY,
      moved: false,
    }
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  }

  function onMatPointerMove(event: PointerEvent): void {
    const drag = boardDrag.value
    if (!drag || drag.pointerId !== event.pointerId) return
    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY
    if (!drag.moved && dx * dx + dy * dy >= BOARD_DRAG_THRESHOLD_PX * BOARD_DRAG_THRESHOLD_PX) {
      drag.moved = true
    }
    if (!drag.moved) return
    setPan(drag.originX + dx, drag.originY + dy)
  }

  function endBoardDrag(event: PointerEvent): void {
    const drag = boardDrag.value
    if (!drag || drag.pointerId !== event.pointerId) return
    if (drag.moved) suppressBoardClick = true
    boardDrag.value = null
  }

  function pinchMidpoint(): { mid: Point; distance: number } | null {
    if (pinchPointers.size < 2) return null
    const pts = [...pinchPointers.values()]
    const a = pts[0]!
    const b = pts[1]!
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    return { mid, distance: Math.hypot(a.x - b.x, a.y - b.y) }
  }

  function onWindowPointerDown(event: PointerEvent): void {
    if (event.pointerType === 'mouse') return
    pinchPointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pinchPointers.size < 2) return
    if (isFusionSidebarTarget(event.target)) {
      pinch = null
      return
    }
    opts.cancelCellPointer()
    opts.cancelGutterDrag()
    boardDrag.value = null
    const state = pinchMidpoint()
    if (!state || state.distance < 1) return
    const origin = stageOriginFromClient(state.mid.x, state.mid.y)
    pinch = {
      distance: state.distance,
      scale: camera.value.scale,
      panX: camera.value.panX,
      panY: camera.value.panY,
      midX: origin?.x ?? stageSize.value.width / 2,
      midY: origin?.y ?? stageSize.value.height / 2,
    }
  }

  function onWindowPointerMove(event: PointerEvent): void {
    if (!pinchPointers.has(event.pointerId)) return
    pinchPointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (!pinch) return
    const state = pinchMidpoint()
    if (!state || pinch.distance < 1) return
    event.preventDefault()
    const nextScale = pinch.scale * (state.distance / pinch.distance)
    const origin = stageOriginFromClient(state.mid.x, state.mid.y) ?? {
      x: pinch.midX,
      y: pinch.midY,
    }
    zoomTo(nextScale, { x: pinch.midX, y: pinch.midY })
    const dx = origin.x - pinch.midX
    const dy = origin.y - pinch.midY
    pan(dx, dy)
    pinch.midX = origin.x
    pinch.midY = origin.y
  }

  function onWindowPointerUp(event: PointerEvent): void {
    pinchPointers.delete(event.pointerId)
    if (pinchPointers.size >= 2) return
    if (pinch) {
      pinch = null
      opts.onZoomGestureEnd?.()
    }
  }

  function onGestureStart(event: Event): void {
    if (isEditableTarget(event.target) || isFusionSidebarTarget(event.target)) return
    event.preventDefault()
    gestureStartScale = camera.value.scale
  }

  function onGestureChange(event: Event): void {
    event.preventDefault()
    if (pinchPointers.size >= 2) return
    const gesture = event as Event & { scale?: number; clientX?: number; clientY?: number }
    const factor = typeof gesture.scale === 'number' && gesture.scale > 0 ? gesture.scale : 1
    const origin =
      typeof gesture.clientX === 'number' && typeof gesture.clientY === 'number'
        ? stageOriginFromClient(gesture.clientX, gesture.clientY)
        : undefined
    zoomTo(gestureStartScale * factor, origin)
  }

  function onGestureEnd(event: Event): void {
    event.preventDefault()
    opts.onZoomGestureEnd?.()
  }

  function addWindowListener(
    type: string,
    handler: (event: Event) => void,
    options: { capture?: boolean; passive?: boolean },
  ): void {
    window.addEventListener(type, handler, options)
  }

  function removeWindowListener(
    type: string,
    handler: (event: Event) => void,
    capture: boolean,
  ): void {
    window.removeEventListener(type, handler, capture)
  }

  function maybeHintBrowserZoom(): void {
    if (!isBrowserPageZoomed(measureBrowserPageZoom())) return
    showToast(t('collage.browserZoomHint'), 'info', 6000)
  }

  onMounted(() => {
    const stage = stageEl.value
    if (stage) {
      stage.addEventListener('wheel', onStageWheel, { passive: false })
    }
    window.addEventListener('wheel', onWindowWheel, { passive: false, capture: true })
    window.addEventListener('keydown', onWindowKeyDown)
    window.addEventListener('pointerdown', onWindowPointerDown, { capture: true })
    window.addEventListener('pointermove', onWindowPointerMove, { capture: true })
    window.addEventListener('pointerup', onWindowPointerUp, { capture: true })
    window.addEventListener('pointercancel', onWindowPointerUp, { capture: true })
    const gestureOpts = { capture: true, passive: false }
    addWindowListener('gesturestart', onGestureStart, gestureOpts)
    addWindowListener('gesturechange', onGestureChange, gestureOpts)
    addWindowListener('gestureend', onGestureEnd, gestureOpts)
    maybeHintBrowserZoom()
  })

  onUnmounted(() => {
    stageEl.value?.removeEventListener('wheel', onStageWheel)
    window.removeEventListener('wheel', onWindowWheel, true)
    window.removeEventListener('keydown', onWindowKeyDown)
    window.removeEventListener('pointerdown', onWindowPointerDown, true)
    window.removeEventListener('pointermove', onWindowPointerMove, true)
    window.removeEventListener('pointerup', onWindowPointerUp, true)
    window.removeEventListener('pointercancel', onWindowPointerUp, true)
    removeWindowListener('gesturestart', onGestureStart, true)
    removeWindowListener('gesturechange', onGestureChange, true)
    removeWindowListener('gestureend', onGestureEnd, true)
  })

  return {
    panningBoard,
    consumeBoardClickSuppression,
    onMatPointerDown,
    onMatPointerMove,
    endBoardDrag,
  }
}
