<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Ruler, ZoomIn, ZoomOut } from '@lucide/vue'
import CellChrome from '@/features/canvas/components/CellChrome.vue'
import WatermarkPreview from '@/features/canvas/components/WatermarkPreview.vue'
import { useGutterDrag } from '@/features/canvas/composables/useGutterDrag'
import { useCellFileAssign } from '@/features/canvas/composables/useCellFileAssign'
import { useCellPointerInteractions } from '@/features/canvas/composables/useCellPointerInteractions'
import { useWatermarkPreview } from '@/features/canvas/composables/useWatermarkPreview'
import { usePrintSizePreview } from '@/features/canvas/composables/usePrintSizePreview'
import { useWorkspaceGestures } from '@/features/canvas/composables/useWorkspaceGestures'
import { useWorkspaceViewport } from '@/features/canvas/composables/useWorkspaceViewport'
import { useCollageStore } from '../collageStore'
import { emptyCellPlusSize } from '@/features/canvas/emptyCellPlusSize'
import {
  isWorkspaceAtFit,
  isWorkspacePanTarget,
  shouldShowWorkspaceZoomControls,
} from '@/features/canvas/workspaceCamera'
import { getPrintSizePreset } from '@/features/export'
import { useImageRegistry } from '@/features/images'
import { artboardScale, fractionsToCssTemplate, STAGE_GAP_FILL } from '@/shared/lib'
import { IconToolbarButton, showToast } from '@/shared/ui'

const { t } = useI18n()
const collage = useCollageStore()
const registry = useImageRegistry()
const cellFileInput = ref<HTMLInputElement | null>(null)
const {
  openCellPicker,
  onCellFilesSelected,
  onCellDragOver,
  onCellDrop,
  isFilePickerDismissGuardActive,
} = useCellFileAssign(collage, registry, cellFileInput)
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
  fitToWindow: fitToWindowRaw,
  zoomStep: zoomStepRaw,
  zoomTo: zoomToRaw,
  zoomWheel: zoomWheelRaw,
  snapZoomTo,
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

const printSizePreset = computed(() => {
  const id = style.value.printSizeId
  return id ? (getPrintSizePreset(id) ?? null) : null
})

const printPreview = usePrintSizePreview({
  printPreset: printSizePreset,
  aspectRatio: computed(() => style.value.aspectRatio),
  fitSize,
  viewport: {
    camera,
    zoomTo: zoomToRaw,
    zoomStep: zoomStepRaw,
    zoomWheel: zoomWheelRaw,
    fitToWindow: fitToWindowRaw,
    snapZoomTo,
  },
})
const {
  selected: printSizePreviewSelected,
  onRulerClick,
  zoomStep,
  zoomTo,
  zoomWheel,
  fitToWindow,
  endZoomGesture,
} = printPreview

const printSizeSnapLabel = computed(() => {
  const preset = printSizePreset.value
  if (!preset) return ''
  const name = t(`collage.printSize.${preset.labelKey}`)
  return t(
    printSizePreviewSelected.value
      ? 'collage.workspaceZoomPrintSizeActive'
      : 'collage.workspaceZoomPrintSize',
    { name },
  )
})

/** Fitted preview size; camera zoom is a CSS transform on top of this box. */
const canvasSize = computed(() => fitSize.value)

/** visibleWidth / artboardWidth; style CSS px are artboard lengths times this scale. */
const previewCssScaleValue = computed(() =>
  artboardScale(canvasSize.value.width, collage.previewFrameSize.width),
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

const {
  panningBoard,
  consumeBoardClickSuppression,
  onMatPointerDown,
  onMatPointerMove,
  endBoardDrag,
} = useWorkspaceGestures({
  stageEl,
  stageSize,
  viewport: {
    ...viewport,
    zoomTo,
    zoomStep,
    zoomWheel,
    fitToWindow,
  },
  onZoomGestureEnd: endZoomGesture,
  cancelCellPointer,
  cancelGutterDrag,
  trySelectedCellWheel(event) {
    const cellIndex = selectedCellIndexFromEvent(event)
    if (cellIndex !== null && cellHasImage(cellIndex)) {
      event.preventDefault()
      onCellWheel(event, cellIndex)
      return true
    }
    return false
  },
})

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

function isWorkspaceBackgroundTarget(event: Event): boolean {
  return event.target === event.currentTarget || isWorkspacePanTarget(event.target)
}

function onStagePointerDown(event: PointerEvent): void {
  // Clear on press, not click: the leftover event after an OS file dialog is
  // typically a click without a pointerdown on the page.
  if (
    !isFilePickerDismissGuardActive() &&
    event.isPrimary !== false &&
    (typeof event.button !== 'number' || event.button === 0) &&
    isWorkspaceBackgroundTarget(event)
  ) {
    clearCellSelection()
  }
  onMatPointerDown(event)
}

function onStageClick(): void {
  // Selection is cleared in onStagePointerDown. Drain pan suppression only.
  consumeBoardClickSuppression()
}

function openCellPickerFromWorkspace(index: number): void {
  openCellPicker(index)
  stageEl.value?.focus({ preventScroll: true })
}

function onCellClick(index: number): void {
  // After a pan/swap drag, pointerup is followed by click on the capture target —
  // do not open the empty-cell file picker in that case.
  if (consumeClickSuppression()) return
  collage.selectCell(index)
  // Empty cell → file picker (multi fills forward through empties)
  if (!cellHasImage(index)) {
    openCellPickerFromWorkspace(index)
  }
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
        class="rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:bg-danger-solid/10 hover:text-danger-solid disabled:opacity-40"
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
      tabindex="-1"
      class="relative min-h-0 flex-1 overflow-hidden touch-none focus:outline-none"
      :class="panningBoard ? 'cursor-grabbing' : isOverflowing ? 'cursor-grab' : ''"
      @click="onStageClick"
      @pointerdown="onStagePointerDown"
      @pointermove="onMatPointerMove"
      @pointerup="endBoardDrag"
      @pointercancel="endBoardDrag"
    >
      <div
        v-if="layout"
        data-workspace-zoom-controls
        class="pointer-events-auto absolute bottom-1 left-1 z-controls cursor-default p-2 pointer-coarse:bottom-2 pointer-coarse:left-2"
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
          <IconToolbarButton
            v-if="printSizePreset"
            :label="printSizeSnapLabel"
            :pressed="printSizePreviewSelected"
            @click="onRulerClick"
          >
            <Ruler class="h-4 w-4" />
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
                class="group relative min-h-0 min-w-0 touch-none overflow-hidden transition [container-type:size]"
                :class="panMode && cellHasImage(index) ? 'cursor-move' : 'cursor-pointer'"
                :data-cell-index="index"
                :style="{
                  ...cellGridStyle(cell),
                  borderRadius: `${previewRadiusPx}px`,
                  backgroundColor: STAGE_GAP_FILL,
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
                  class="pointer-events-none absolute inset-0 z-raised flex items-center justify-center"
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
                <!-- Above scaled img (transform stacking covers ancestor outline); below CellChrome z-overlay -->
                <div
                  class="pointer-events-none absolute inset-0 z-cell-ring rounded-[inherit] ring-inset transition"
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
            <div class="pointer-events-none absolute inset-0 z-raised">
              <div
                v-for="g in measuredGutters"
                :key="g.key"
                data-gutter
                class="group pointer-events-auto absolute touch-none"
                :style="g.style"
                @pointerdown="onGutterPointerDown($event, g.axis, g.index)"
                @pointermove="onPointerMove"
                @pointerup="finishGutterDrag"
                @pointercancel="onPointerCancel"
              >
                <div
                  class="pointer-events-none absolute bg-transparent group-hover:bg-brand/30 group-active:bg-brand/30"
                  :class="
                    gutterDrag && gutterDrag.axis === g.axis && gutterDrag.gutterIndex === g.index
                      ? '!bg-brand/30'
                      : ''
                  "
                  :style="g.visualStyle"
                />
              </div>
            </div>
          </div>
        </div>
        <WatermarkPreview
          v-if="watermarkPreview.items.length"
          :mode="watermarkPreview.mode"
          :items="watermarkPreview.items"
          :text="style.watermark.text"
          :opacity="style.watermark.opacity"
          :rotation="style.watermark.rotation"
          :font-size-px="previewWatermarkFontPx"
        />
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
