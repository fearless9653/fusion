<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ZoomIn, ZoomOut } from '@lucide/vue'
import CellChrome from '@/features/canvas/components/CellChrome.vue'
import { useGutterDrag } from '@/features/canvas/composables/useGutterDrag'
import { useCellPointerInteractions } from '@/features/canvas/composables/useCellPointerInteractions'
import { useWatermarkPreview } from '@/features/canvas/composables/useWatermarkPreview'
import { useWorkspaceViewport } from '@/features/canvas/composables/useWorkspaceViewport'
import { WATERMARK_FONT_FAMILY } from '@/features/watermark'
import { useCollageStore } from '@/features/canvas'
import { emptyCellPlusSize } from '@/features/canvas/emptyCellPlusSize'
import {
  ctrlZeroIntent,
  isBrowserPageZoomed,
  measureBrowserPageZoom,
} from '@/features/canvas/browserPageZoom'
import {
  isEditableTarget,
  isFusionSidebarTarget,
  isPointInStage,
  isWorkspaceAtFit,
  isWorkspacePanTarget,
  isWorkspaceZoomControlsTarget,
  shouldShowWorkspaceZoomControls,
  stagePointFromClient,
  wheelPanDelta,
  workspaceShortcut,
  type Point,
} from '@/features/canvas/workspaceCamera'
import {
  assignImagesFromIndex,
  imageFilesFromList,
  isFileDrag,
  useImageRegistry,
} from '@/features/images'
import { fractionsToCssTemplate, previewCssScale } from '@/shared/lib'
import { IconToolbarButton, showToast } from '@/shared/ui'

const BOARD_DRAG_THRESHOLD_PX = 8

const { t } = useI18n()
const collage = useCollageStore()
const registry = useImageRegistry()
const cellFileInput = ref<HTMLInputElement | null>(null)
const pendingCellUploadIndex = ref<number | null>(null)
const stageEl = ref<HTMLElement | null>(null)
const gridEl = ref<HTMLElement | null>(null)
const stageSize = ref({ width: 0, height: 0 })
const gridBox = ref({ width: 0, height: 0 })
let stageObserver: ResizeObserver | null = null
let gridObserver: ResizeObserver | null = null

const layout = computed(() => collage.layout)
const style = computed(() => collage.style)

const viewport = useWorkspaceViewport(
  stageSize,
  computed(() => style.value.aspectRatio),
)
const {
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
  pan,
  setPan,
} = viewport

const HOVER_POINTER_QUERY = '(hover: hover) and (pointer: fine)'

function prefersHoverPointer(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(HOVER_POINTER_QUERY).matches
}

const canHoverZoomControls = ref(prefersHoverPointer())
const zoomControlsHover = ref(false)
let hoverPointerMql: MediaQueryList | null = null

function onHoverPointerMqlChange(event: MediaQueryListEvent): void {
  canHoverZoomControls.value = event.matches
  if (!event.matches) zoomControlsHover.value = false
}

const atFit = computed(() => isWorkspaceAtFit(camera.value.scale))
const showWorkspaceZoomControls = computed(() =>
  shouldShowWorkspaceZoomControls({
    atFit: atFit.value,
    pointerHover: zoomControlsHover.value,
    canHover: canHoverZoomControls.value,
  }),
)

/** Fitted preview size; camera zoom is a CSS transform on top of this box. */
const canvasSize = computed(() => fitSize.value)

/** visibleWidth / artboardWidth; style CSS px are artboard lengths times this scale. */
const previewCssScaleValue = computed(() =>
  previewCssScale(canvasSize.value.width, collage.previewFrameSize.width),
)

const previewSpacingPx = computed(() =>
  Math.max(0, style.value.spacing * previewCssScaleValue.value),
)
const previewRadiusPx = computed(() => Math.max(0, style.value.radius * previewCssScaleValue.value))
const previewBorders = computed(() => {
  const s = previewCssScaleValue.value
  const b = style.value.borders
  return {
    top: Math.max(0, b.top * s),
    right: Math.max(0, b.right * s),
    bottom: Math.max(0, b.bottom * s),
    left: Math.max(0, b.left * s),
  }
})
const previewWatermarkFontPx = computed(
  () => style.value.watermark.fontSize * previewCssScaleValue.value,
)

const emptyCellPlus = computed(() => emptyCellPlusSize(previewCssScaleValue.value))
const emptyCellPlusHitStyle = computed(() => ({
  width: `min(${emptyCellPlus.value.hitPx}px, 100cqmin)`,
  height: `min(${emptyCellPlus.value.hitPx}px, 100cqmin)`,
}))
const emptyCellPlusIconStyle = computed(() => ({
  width: `min(${emptyCellPlus.value.iconPx}px, 40cqmin)`,
  height: `min(${emptyCellPlus.value.iconPx}px, 40cqmin)`,
}))

const artboardSize = computed(() => collage.previewFrameSize)

const gutter = useGutterDrag({
  collage,
  layout,
  style,
  gridEl,
  gridBox,
  cssScale: previewCssScaleValue,
  pointerScale,
})
const {
  gutterDrag,
  displayRowFractions,
  displayColFractions,
  measuredGutters,
  onGutterPointerDown,
  onGutterPointerMove,
  finishGutterDrag,
  cancelGutterDrag,
} = gutter

const isGutterDragging = computed(() => gutterDrag.value !== null)

const cellPtr = useCellPointerInteractions({
  collage,
  registry,
  isGutterDragging,
})
const {
  panMode,
  cellHasImage,
  scaleFor,
  imagePreviewStyle,
  onPointerDown,
  onPanPointerMove,
  onPointerUp: onCellPointerUp,
  cancelCellPointer,
  consumeClickSuppression,
  onCellWheel,
  togglePanMode,
  zoomIn,
  zoomOut,
  zoomReset,
  rotateCw,
  flipHorizontal,
  flipVertical,
} = cellPtr

const hasAnyCellImage = computed(() => collage.cellImages.some((c) => c.imageId !== null))

function clearAllImages(): void {
  if (!hasAnyCellImage.value) return
  collage.clearAllCellImages()
  showToast(t('collage.clearAllImagesDone'), 'info')
}

const bgImageUrl = computed(() => {
  const id = style.value.background.imageId
  if (!id) return null
  return registry.get(id)?.objectUrl ?? null
})

const watermarkPreview = useWatermarkPreview(style, artboardSize, previewCssScaleValue)

const canvasBoxStyle = computed(() => {
  const { width, height } = canvasSize.value
  const ratioW = style.value.aspectRatio.width
  const ratioH = style.value.aspectRatio.height
  return {
    width: width > 0 ? `${width}px` : '100%',
    height: height > 0 ? `${height}px` : 'auto',
    aspectRatio: `${ratioW} / ${ratioH}`,
    ...(width > 0 ? canvasTransformStyle.value : {}),
    backgroundColor: style.value.background.color,
    backgroundImage: bgImageUrl.value ? `url(${bgImageUrl.value})` : undefined,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  }
})

const gridTemplateStyle = computed(() => ({
  gridTemplateRows: fractionsToCssTemplate(displayRowFractions.value),
  gridTemplateColumns: fractionsToCssTemplate(displayColFractions.value),
  gap: `${previewSpacingPx.value}px`,
}))

function cellGridStyle(cell: { row: number; col: number; rowSpan: number; colSpan: number }) {
  return {
    gridRow: `${cell.row + 1} / span ${cell.rowSpan}`,
    gridColumn: `${cell.col + 1} / span ${cell.colSpan}`,
  }
}

function clearCellSelection(): void {
  collage.selectCell(null)
}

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

function onStageClick(event: MouseEvent): void {
  if (consumeBoardClickSuppression()) return
  if (event.target !== event.currentTarget && !isWorkspacePanTarget(event.target)) return
  clearCellSelection()
}

function onCellClick(index: number): void {
  // After a pan/swap drag, pointerup is followed by click on the capture target —
  // do not open the empty-cell file picker in that case.
  if (consumeClickSuppression()) return
  collage.selectCell(index)
  // Empty cell → file picker (multi fills forward through empties)
  if (!cellHasImage(index)) {
    openCellPicker(index)
  }
}

function openCellPicker(index: number): void {
  pendingCellUploadIndex.value = index
  cellFileInput.value?.click()
}

async function onCellFilesSelected(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const start = pendingCellUploadIndex.value
  pendingCellUploadIndex.value = null
  const files = imageFilesFromList(input.files)
  input.value = ''
  if (start === null || !files.length || !collage.layout) return
  const { added, rejected } = await registry.addFiles(files)
  if (rejected.length) showToast(t('collage.imageTooLarge'), 'error')
  assignImagesFromIndex(
    collage.cellImages,
    added.map((img) => img.id),
    start,
    (i, id) => collage.assignImage(i, id),
  )
  // Re-assert selection after OS file dialog (dismiss click may have cleared it).
  collage.selectCell(start)
}

function onCellDragOver(event: DragEvent): void {
  if (!isFileDrag(event.dataTransfer)) return
  event.preventDefault()
  event.stopPropagation()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
}

async function onCellDrop(event: DragEvent, index: number): Promise<void> {
  if (!isFileDrag(event.dataTransfer)) return
  event.preventDefault()
  event.stopPropagation()
  collage.selectCell(index)
  const files = imageFilesFromList(event.dataTransfer?.files)
  if (!files.length || !collage.layout) return
  const { added, rejected } = await registry.addFiles(files)
  if (rejected.length) showToast(t('collage.imageTooLarge'), 'error')
  assignImagesFromIndex(
    collage.cellImages,
    added.map((img) => img.id),
    index,
    (i, id) => collage.assignImage(i, id),
  )
}

function clearCellImage(event: Event, index: number): void {
  event.stopPropagation()
  event.preventDefault()
  collage.selectCell(index)
  collage.clearCellImage(index)
}

function onPointerMove(event: PointerEvent): void {
  if (onGutterPointerMove(event)) return
  onPanPointerMove(event)
}

function onPointerUp(event: PointerEvent, index: number): void {
  if (gutterDrag.value) {
    finishGutterDrag()
    return
  }
  onCellPointerUp(event, index)
}

function onPointerCancel(): void {
  cancelGutterDrag()
  cancelCellPointer()
}

function stageOriginFromClient(clientX: number, clientY: number): Point | undefined {
  const el = stageEl.value
  if (!el) return undefined
  const rect = el.getBoundingClientRect()
  const point = stagePointFromClient(clientX, clientY, rect)
  if (!isPointInStage(point, { width: rect.width, height: rect.height })) return undefined
  return point
}

function selectedCellIndexFromEvent(event: Event): number | null {
  const idx = collage.selectedCellIndex
  if (idx === null) return null
  if (!(event.target instanceof Element)) return null
  const host = event.target.closest('[data-cell-index]') as HTMLElement | null
  if (!host) return null
  const raw = host.dataset.cellIndex
  if (raw === undefined || raw === '') return null
  return Number(raw) === idx ? idx : null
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
  const cellIndex = selectedCellIndexFromEvent(event)
  if (cellIndex !== null && cellHasImage(cellIndex)) {
    event.preventDefault()
    onCellWheel(event, cellIndex)
    return
  }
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
  cancelCellPointer()
  cancelGutterDrag()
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
  if (pinchPointers.size < 2) pinch = null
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

watch(gridEl, (el, _prev, onCleanup) => {
  if (!gridObserver) return
  gridObserver.disconnect()
  if (el) {
    gridObserver.observe(el)
    gridBox.value = { width: el.clientWidth, height: el.clientHeight }
  }
  onCleanup(() => {
    gridObserver?.disconnect()
  })
})

onMounted(() => {
  if (typeof ResizeObserver !== 'undefined' && stageEl.value) {
    stageObserver = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (!entry) return
      const { width, height } = entry.contentRect
      stageSize.value = { width, height }
    })
    stageObserver.observe(stageEl.value)
  }
  if (typeof ResizeObserver !== 'undefined') {
    gridObserver = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (!entry) return
      const { width, height } = entry.contentRect
      gridBox.value = { width, height }
    })
    if (gridEl.value) gridObserver.observe(gridEl.value)
  }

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

  if (typeof window !== 'undefined') {
    hoverPointerMql = window.matchMedia(HOVER_POINTER_QUERY)
    canHoverZoomControls.value = hoverPointerMql.matches
    hoverPointerMql.addEventListener('change', onHoverPointerMqlChange)
  }
})
onUnmounted(() => {
  stageObserver?.disconnect()
  stageObserver = null
  gridObserver?.disconnect()
  gridObserver = null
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
  hoverPointerMql?.removeEventListener('change', onHoverPointerMqlChange)
  hoverPointerMql = null
})
</script>
<template>
  <div class="flex h-full min-h-0 flex-col gap-2">
    <input
      ref="cellFileInput"
      type="file"
      accept="image/*"
      multiple
      class="hidden"
      @change="onCellFilesSelected"
    />
    <div class="flex shrink-0 items-center justify-end gap-2 px-2 pt-1">
      <button
        type="button"
        class="rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:bg-rose-500/10 hover:text-rose-600 disabled:opacity-40"
        :disabled="!hasAnyCellImage"
        :title="t('collage.clearAllImages')"
        :aria-label="t('collage.clearAllImages')"
        @click="clearAllImages"
      >
        {{ t('collage.clearAllImages') }}
      </button>
    </div>
    <div
      ref="stageEl"
      data-workspace-stage
      class="relative min-h-0 flex-1 overflow-hidden touch-none"
      :class="panningBoard ? 'cursor-grabbing' : isOverflowing ? 'cursor-grab' : ''"
      @click="onStageClick"
      @pointerdown="onMatPointerDown"
      @pointermove="onMatPointerMove"
      @pointerup="endBoardDrag"
      @pointercancel="endBoardDrag"
    >
      <div
        v-if="layout"
        data-workspace-zoom-controls
        class="pointer-events-auto absolute bottom-1 left-1 z-30 cursor-default p-2 pointer-coarse:bottom-2 pointer-coarse:left-2"
        @click.stop
        @pointerdown.stop
        @pointerenter="zoomControlsHover = true"
        @pointerleave="zoomControlsHover = false"
      >
        <div
          class="flex items-center gap-0.5 rounded-lg border border-border bg-surface/95 p-1 shadow-md backdrop-blur-sm transition-opacity duration-150"
          :class="showWorkspaceZoomControls ? 'opacity-100' : 'pointer-events-none opacity-0'"
          role="group"
          :aria-label="t('collage.workspaceZoomGroup')"
          :aria-hidden="!showWorkspaceZoomControls || undefined"
          :inert="!showWorkspaceZoomControls || undefined"
        >
          <IconToolbarButton
            :label="t('collage.workspaceZoomOut')"
            :disabled="!canZoomOut"
            @click="zoomStep(-1)"
          >
            <ZoomOut class="h-4 w-4" />
          </IconToolbarButton>
          <button
            type="button"
            class="inline-flex min-w-14 items-center justify-center self-stretch rounded border border-border bg-surface px-1.5 text-center text-xs leading-none tabular-nums text-ink-muted hover:bg-brand/10 hover:text-brand-fg"
            :title="t('collage.workspaceZoomLevelHint', { percent: zoomPercent })"
            :aria-label="t('collage.workspaceZoomLevelHint', { percent: zoomPercent })"
            @click="fitToWindow"
          >
            {{ t('collage.workspaceZoomLevel', { percent: zoomPercent }) }}
          </button>
          <IconToolbarButton
            :label="t('collage.workspaceZoomIn')"
            :disabled="!canZoomIn"
            @click="zoomStep(1)"
          >
            <ZoomIn class="h-4 w-4" />
          </IconToolbarButton>
        </div>
      </div>
      <div v-if="layout" data-workspace-mat class="relative shadow-lg" :style="canvasBoxStyle">
        <div
          class="absolute inset-0"
          :style="{
            padding: `${previewBorders.top}px ${previewBorders.right}px ${previewBorders.bottom}px ${previewBorders.left}px`,
          }"
        >
          <div class="relative h-full w-full">
            <div ref="gridEl" class="grid h-full w-full" :style="gridTemplateStyle">
              <div
                v-for="(cell, index) in layout.cells"
                :key="index"
                class="group relative min-h-0 min-w-0 touch-none overflow-hidden bg-slate-200 transition [container-type:size]"
                :class="panMode && cellHasImage(index) ? 'cursor-move' : 'cursor-pointer'"
                :data-cell-index="index"
                :style="{
                  ...cellGridStyle(cell),
                  borderRadius: `${previewRadiusPx}px`,
                }"
                @click.stop="onCellClick(index)"
                @pointerdown="onPointerDown($event, index)"
                @pointermove="onPointerMove"
                @pointerup="onPointerUp($event, index)"
                @pointercancel="onPointerCancel"
                @dragover="onCellDragOver"
                @drop="onCellDrop($event, index)"
              >
                <img
                  v-if="cellHasImage(index)"
                  :src="registry.get(collage.cellImages[index]!.imageId!)!.objectUrl"
                  alt=""
                  draggable="false"
                  class="pointer-events-none h-full w-full select-none object-cover"
                  :style="imagePreviewStyle(index)"
                />
                <div
                  v-else
                  class="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
                >
                  <!-- Explicit stroke; title only on icon so blank cell area has no tooltip -->
                  <div
                    class="pointer-events-auto flex items-center justify-center"
                    :style="emptyCellPlusHitStyle"
                    :title="t('collage.emptyCellAdd')"
                    :aria-label="t('collage.emptyCellAdd')"
                    role="img"
                  >
                    <svg
                      :width="emptyCellPlus.iconPx"
                      :height="emptyCellPlus.iconPx"
                      :style="emptyCellPlusIconStyle"
                      viewBox="0 0 24 24"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                      aria-hidden="true"
                    >
                      <circle cx="12" cy="12" r="10" stroke="#94a3b8" stroke-width="2.5" />
                      <path
                        d="M8 12h8"
                        stroke="#94a3b8"
                        stroke-width="2.5"
                        stroke-linecap="round"
                      />
                      <path
                        d="M12 8v8"
                        stroke="#94a3b8"
                        stroke-width="2.5"
                        stroke-linecap="round"
                      />
                    </svg>
                  </div>
                </div>
                <!-- Above scaled img (transform stacking covers ancestor outline); below CellChrome z-20 -->
                <div
                  class="pointer-events-none absolute inset-0 z-[15] rounded-[inherit] ring-inset transition"
                  :class="
                    collage.selectedCellIndex === index
                      ? 'ring-2 ring-brand'
                      : 'ring-1 ring-transparent group-hover:ring-brand'
                  "
                  aria-hidden="true"
                />
                <CellChrome
                  v-if="cellHasImage(index)"
                  :selected="collage.selectedCellIndex === index"
                  :pan-mode="panMode"
                  :scale-percent="Math.round(scaleFor(index) * 100)"
                  @select="collage.selectCell(index)"
                  @pan-toggle="togglePanMode"
                  @rotate="rotateCw($event, index)"
                  @flip-horizontal="flipHorizontal($event, index)"
                  @flip-vertical="flipVertical($event, index)"
                  @remove="clearCellImage($event, index)"
                  @zoom-in="zoomIn($event, index)"
                  @zoom-out="zoomOut($event, index)"
                  @zoom-reset="zoomReset($event, index)"
                />
              </div>
            </div>
            <!-- Sibling overlay so gutters are not CSS-grid items -->
            <div class="pointer-events-none absolute inset-0 z-10">
              <div
                v-for="g in measuredGutters"
                :key="g.key"
                data-gutter
                class="pointer-events-auto absolute touch-none bg-transparent hover:bg-brand/30 active:bg-brand/30"
                :class="
                  gutterDrag && gutterDrag.axis === g.axis && gutterDrag.gutterIndex === g.index
                    ? '!bg-brand/30'
                    : ''
                "
                :style="g.style"
                @pointerdown="onGutterPointerDown($event, g.axis, g.index)"
                @pointermove="onPointerMove"
                @pointerup="finishGutterDrag"
                @pointercancel="onPointerCancel"
              />
            </div>
          </div>
        </div>
        <!-- Watermark preview (placements match export drawWatermark) -->
        <div
          v-if="watermarkPreview.items.length"
          class="pointer-events-none absolute inset-0 overflow-hidden"
          aria-hidden="true"
        >
          <!-- Tile: rotate whole lattice about center (export parity) -->
          <div
            v-if="watermarkPreview.mode === 'tile'"
            class="absolute top-1/2 left-1/2"
            :style="{
              opacity: style.watermark.opacity,
              transform: `rotate(${style.watermark.rotation}deg)`,
              fontFamily: WATERMARK_FONT_FAMILY,
              fontSize: `${previewWatermarkFontPx}px`,
              color: '#000',
            }"
          >
            <span
              v-for="(item, i) in watermarkPreview.items"
              :key="i"
              class="absolute whitespace-nowrap"
              :style="{
                left: `${item.x}px`,
                top: `${item.y}px`,
                transform: 'translate(-50%, -50%)',
              }"
            >
              {{ style.watermark.text }}
            </span>
          </div>
          <!-- Single: one anchored label -->
          <template v-else>
            <div
              v-for="(item, i) in watermarkPreview.items"
              :key="'s-' + i"
              class="absolute whitespace-nowrap"
              :style="{
                left: `${item.x}px`,
                top: `${item.y}px`,
                transform: `translate(-50%, -50%) rotate(${style.watermark.rotation}deg)`,
                fontFamily: WATERMARK_FONT_FAMILY,
                fontSize: `${previewWatermarkFontPx}px`,
                opacity: style.watermark.opacity,
                color: '#000',
              }"
            >
              {{ style.watermark.text }}
            </div>
          </template>
        </div>
      </div>
      <div v-else class="absolute inset-0 flex items-center justify-center">
        <div
          class="rounded-xl border border-dashed border-border bg-surface px-8 py-16 text-center text-ink-muted"
        >
          {{ t('collage.pickLayout') }}
        </div>
      </div>
    </div>
  </div>
</template>
