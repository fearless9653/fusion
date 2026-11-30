import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { LayoutDefinition } from '@/entities/layout'
import { isFullCoverage, parseLayoutDefinition } from '@/entities/layout'
import type {
  AspectSource,
  CellImageAssignment,
  CellImagePosition,
  CellImageTransform,
  CollageSessionState,
  CollageStyle,
  DownloadQuality,
} from '@/entities/session'
import {
  DEFAULT_STYLE,
  WATERMARK_TEXT_MAX_LENGTH,
  clampAspectSide,
  clampStyleLength,
  sanitizeBackgroundColor,
  clampWatermarkDensity,
  clampWatermarkFontSize,
  clampWatermarkRotation,
  createDefaultSessionState,
  clampCellScale,
  createEmptyCellImages,
  createEqualFractions,
  resetCellVisualConfig,
  DEFAULT_CELL_POSITION,
  DEFAULT_CELL_ROTATION,
  DEFAULT_CELL_SCALE,
  cellTransformsEqual,
  isIdentityCellTransform,
  normalizeCellRotation,
  resolveCellTransform,
  flipCellHorizontalScreen,
  flipCellVerticalScreen,
  rotateCellCw,
  toCanonicalCellTransform,
} from '@/entities/session'
import { useImageRegistry } from '@/features/images'
import { computeArtboardSize, normalizeFractions, redistributeAdjacent } from '@/shared/lib'
import { showToastKey } from '@/shared/ui'
import { rememberAppliedCustomLayout } from '@/features/custom-layouts'
import { writeSelectedLayoutId } from './layoutSelectionStorage'
import {
  STYLE_BG_MARKER,
  clearPersistedStyleAndBackground,
  loadPersistedBackgroundBlob,
  persistFullStyle,
  readPersistedStyle,
  writePersistedStyleJson,
} from './stylePersistence'

function cloneSession(state: CollageSessionState): CollageSessionState {
  // JSON round-trip: session is serializable and may be a Vue reactive proxy.
  return JSON.parse(JSON.stringify(state)) as CollageSessionState
}

function normalizeCellAssignment(cell: CellImageAssignment): CellImageAssignment {
  const next = structuredClone(cell)
  next.scale = clampCellScale(next.scale)
  next.rotation = normalizeCellRotation(next.rotation)
  next.flipX = Boolean(next.flipX)
  next.flipY = Boolean(next.flipY)
  // Migrate older snapshots that only had imageId.
  if (next.sourceImageId == null && next.imageId != null) {
    next.sourceImageId = next.imageId
  }
  if (next.sourceImageId === undefined) next.sourceImageId = null
  return next
}

/**
 * Remap cell images by index onto a new slot count.
 * Keeps source/display image ids only; visual config (pan/scale/rotate/flip) resets to defaults.
 * When orientation had a bake, display returns to source and the bake id is returned for cleanup.
 */
function resizeCellImages(
  previous: CollageSessionState['cellImages'],
  count: number,
): { cells: CollageSessionState['cellImages']; orphanBakeIds: string[] } {
  const next = createEmptyCellImages(count)
  const orphanBakeIds: string[] = []
  const keep = Math.min(previous.length, count)
  for (let i = 0; i < keep; i += 1) {
    const prev = normalizeCellAssignment(previous[i]!)
    const bakeId = cellBakeId(prev)
    if (bakeId) orphanBakeIds.push(bakeId)
    const cell = next[i]!
    cell.sourceImageId = prev.sourceImageId
    // Identity visual config → display the source (drop any orientation bake).
    cell.imageId = prev.sourceImageId
    resetCellVisualConfig(cell)
  }
  for (let i = count; i < previous.length; i += 1) {
    const bakeId = cellBakeId(previous[i]!)
    if (bakeId) orphanBakeIds.push(bakeId)
  }
  return { cells: next, orphanBakeIds }
}

function resetFractionsForLayout(draft: CollageSessionState, layout: LayoutDefinition): void {
  draft.rowFractions = createEqualFractions(layout.grid.rows)
  draft.colFractions = createEqualFractions(layout.grid.cols)
}

function cellBakeId(cell: CellImageAssignment): string | null {
  if (cell.imageId && cell.sourceImageId && cell.imageId !== cell.sourceImageId) {
    return cell.imageId
  }
  return null
}

/** Coalesce window for rapid rotate/flip — bake only the latest pending target. */
export const ORIENTATION_BAKE_COALESCE_MS = 120

let orientationBakeCoalesceMsForTests: number | null = null

/** Test helper: set coalesce delay (null restores default). */
export function setOrientationBakeCoalesceMsForTests(ms: number | null): void {
  orientationBakeCoalesceMsForTests = ms
}

function orientationBakeCoalesceMs(): number {
  return orientationBakeCoalesceMsForTests ?? ORIENTATION_BAKE_COALESCE_MS
}

/** Debounce window for writing collage style to localStorage / IDB. */
export const STYLE_PERSIST_DEBOUNCE_MS = 300

let stylePersistDebounceMsForTests: number | null = null

/** Test helper: set style persist debounce (null restores default). */
export function setStylePersistDebounceMsForTests(ms: number | null): void {
  stylePersistDebounceMsForTests = ms
}

function stylePersistDebounceMs(): number {
  return stylePersistDebounceMsForTests ?? STYLE_PERSIST_DEBOUNCE_MS
}

export const useCollageStore = defineStore('collage', () => {
  const sessionState = ref<CollageSessionState>(createDefaultSessionState())

  /** Serialize orientation bakes so rapid clicks do not race. */
  let bakeChain: Promise<void> = Promise.resolve()

  let stylePersistTimer: ReturnType<typeof setTimeout> | null = null
  let stylePersistChain: Promise<void> = Promise.resolve()
  let suppressStylePersist = false
  let styleHydrated = false

  function clearStylePersistTimer(): void {
    if (stylePersistTimer) {
      clearTimeout(stylePersistTimer)
      stylePersistTimer = null
    }
  }

  async function resolveStyleBackgroundBlob(imageId: string): Promise<Blob | null> {
    const entry = useImageRegistry().get(imageId)
    if (!entry) return null
    try {
      const res = await fetch(entry.objectUrl)
      if (!res.ok) return null
      return await res.blob()
    } catch {
      return null
    }
  }

  async function flushPersistStyle(): Promise<void> {
    if (suppressStylePersist) return
    const current = session.value.style
    const result = await persistFullStyle(current, resolveStyleBackgroundBlob)
    if (!result.ok && result.reason === 'quota') {
      showToastKey('collage.stylePersistFailed', 'error')
    }
  }

  function schedulePersistStyle(immediate = false): void {
    if (suppressStylePersist) return
    clearStylePersistTimer()
    const run = (): void => {
      stylePersistTimer = null
      stylePersistChain = stylePersistChain.then(() => flushPersistStyle()).catch(() => {})
    }
    if (immediate || stylePersistDebounceMs() <= 0) {
      run()
      return
    }
    stylePersistTimer = setTimeout(run, stylePersistDebounceMs())
  }

  /** Test helper: flush pending debounced style persistence. */
  async function flushStylePersistForTests(): Promise<void> {
    clearStylePersistTimer()
    stylePersistChain = stylePersistChain.then(() => flushPersistStyle()).catch(() => {})
    await stylePersistChain
  }

  /** Latest pending canonical orientation per cell (coalesce rapid clicks). */
  const pendingOrientationByCell = new Map<number, CellImageTransform>()
  /** Target currently being baked (so mid-flight clicks compose from it, not stale session). */
  const inflightOrientationByCell = new Map<number, CellImageTransform>()
  let coalesceTimer: ReturnType<typeof setTimeout> | null = null
  let coalesceWaiters: Array<{
    resolve: () => void
    reject: (reason?: unknown) => void
  }> = []

  function bakeIdUsedByAnyCell(bakeId: string, draft?: CollageSessionState): boolean {
    const cells = draft?.cellImages ?? session.value.cellImages
    return cells.some((c) => c.imageId === bakeId)
  }

  const session = computed(() => sessionState.value)
  const layout = computed(() => session.value.layout)
  const style = computed(() => session.value.style)
  /**
   * Stable artboard size in style-coordinate pixels.
   * Style lengths are authored in this space; export scales by exportWidth / artboardWidth.
   * This is not the on-screen contain-fitted box.
   */
  const previewFrameSize = computed(() =>
    computeArtboardSize(style.value.aspectRatio.width, style.value.aspectRatio.height),
  )
  const cellImages = computed(() => session.value.cellImages)
  const rowFractions = computed(() => session.value.rowFractions)
  const colFractions = computed(() => session.value.colFractions)
  const selectedCellIndex = computed(() => session.value.selectedCellIndex)

  function collectReferencedImageIds(state: CollageSessionState): Set<string> {
    const ids = new Set<string>()
    const add = (id: string | null | undefined): void => {
      if (id) ids.add(id)
    }
    for (const cell of state.cellImages) {
      add(cell.imageId)
      add(cell.sourceImageId)
    }
    add(state.style.background.imageId)
    const registry = useImageRegistry()
    for (const id of [...ids]) {
      const entry = registry.get(id)
      if (entry?.derivedFromId) ids.add(entry.derivedFromId)
    }
    return ids
  }

  /** Drop registry entries that the current session no longer references. */
  function releaseUnreferencedImages(): void {
    const keep = collectReferencedImageIds(sessionState.value)
    const registry = useImageRegistry()
    for (const entry of [...registry.list]) {
      if (!keep.has(entry.id)) registry.remove(entry.id)
    }
  }

  // Run after the current synchronous turn so a batch of assignImage (upload fill)
  // can place every id before leftovers are released.
  let releaseQueued = false
  function scheduleReleaseUnreferencedImages(): void {
    if (releaseQueued) return
    releaseQueued = true
    queueMicrotask(() => {
      releaseQueued = false
      releaseUnreferencedImages()
    })
  }

  function commit(next: CollageSessionState): void {
    sessionState.value = cloneSession(next)
    scheduleReleaseUnreferencedImages()
  }

  function patchPresent(mutator: (draft: CollageSessionState) => void): void {
    const draft = cloneSession(session.value)
    mutator(draft)
    commit(draft)
  }

  /** Run the next bake whether the previous task fulfilled or rejected. */
  function enqueueBake(task: () => Promise<void>): Promise<void> {
    bakeChain = bakeChain.then(task, task)
    return bakeChain
  }

  function setLayout(definition: LayoutDefinition): void {
    const parsed = parseLayoutDefinition(definition)
    pendingOrientationByCell.clear()
    inflightOrientationByCell.clear()
    patchPresent((draft) => {
      draft.layout = parsed
      const { cells, orphanBakeIds } = resizeCellImages(draft.cellImages, parsed.cells.length)
      draft.cellImages = cells
      resetFractionsForLayout(draft, parsed)
      if (draft.selectedCellIndex !== null && draft.selectedCellIndex >= parsed.cells.length) {
        draft.selectedCellIndex = null
      }
      if (orphanBakeIds.length > 0) {
        const registry = useImageRegistry()
        for (const bakeId of new Set(orphanBakeIds)) {
          if (!bakeIdUsedByAnyCell(bakeId, draft)) registry.remove(bakeId)
        }
      }
    })
    // UI preference — not cleared by resetStyles.
    writeSelectedLayoutId(parsed.id)
  }

  /**
   * Apply a custom layout after editor handoff.
   * Requires full coverage (SPEC §4.2).
   */
  function applyCustomLayout(definition: LayoutDefinition): void {
    const parsed = parseLayoutDefinition(definition)
    if (!isFullCoverage(parsed)) {
      throw new Error('Custom layout must fully cover the grid before use')
    }
    const remembered = rememberAppliedCustomLayout(parsed)
    if (!remembered.ok) {
      showToastKey('customLayout.persistFailed', 'error')
    }
    setLayout(parsed)
  }

  function setStyle(partial: Partial<CollageStyle>): void {
    patchPresent((draft) => {
      draft.style = { ...draft.style, ...structuredClone(partial) }
      if (partial.spacing !== undefined) {
        draft.style.spacing = clampStyleLength(draft.style.spacing)
      }
      if (partial.radius !== undefined) {
        draft.style.radius = clampStyleLength(draft.style.radius)
      }
      if (partial.borders) {
        const borders = { ...draft.style.borders, ...partial.borders }
        draft.style.borders = {
          top: clampStyleLength(borders.top),
          right: clampStyleLength(borders.right),
          bottom: clampStyleLength(borders.bottom),
          left: clampStyleLength(borders.left),
        }
      }
      if (partial.background) {
        draft.style.background = {
          ...draft.style.background,
          ...partial.background,
        }
        if (partial.background.color !== undefined) {
          draft.style.background.color = sanitizeBackgroundColor(draft.style.background.color)
        }
      }
      if (partial.watermark) {
        const watermark = {
          ...draft.style.watermark,
          ...partial.watermark,
        }
        if (typeof watermark.text === 'string') {
          watermark.text = watermark.text.slice(0, WATERMARK_TEXT_MAX_LENGTH)
        }
        watermark.fontSize = clampWatermarkFontSize(watermark.fontSize)
        watermark.rotation = clampWatermarkRotation(watermark.rotation)
        watermark.density = clampWatermarkDensity(watermark.density)
        draft.style.watermark = watermark
      }
      if (partial.aspectRatio) {
        draft.style.aspectRatio = {
          width: clampAspectSide(partial.aspectRatio.width),
          height: clampAspectSide(partial.aspectRatio.height),
        }
      }
    })
    schedulePersistStyle()
  }

  function setAspectRatio(
    width: number,
    height: number,
    printSizeId: string | null = null,
    aspectSource: AspectSource = printSizeId ? 'print' : 'common',
    /** When aspectSource is common, omit to keep the current id (swap). */
    commonAspectId?: string | null,
  ): void {
    const nextCommonId =
      aspectSource === 'common'
        ? commonAspectId !== undefined
          ? commonAspectId
          : session.value.style.commonAspectId
        : null
    setStyle({
      aspectRatio: { width, height },
      printSizeId: aspectSource === 'print' ? printSizeId : null,
      aspectSource,
      commonAspectId: nextCommonId,
    })
  }

  function setDownloadQuality(quality: DownloadQuality): void {
    setStyle({ downloadQuality: quality })
  }

  /**
   * Ensure display imageId matches logical orientation vs sourceImageId.
   * Canonicalizes transform (≤8), reuses existing derived for same source+canonical,
   * identity → display === source and prior bake removed.
   */
  async function applyOrientationToCell(
    draft: CellImageAssignment,
    transform: CellImageTransform,
    options?: { previousBakeId?: string | null; sessionDraft?: CollageSessionState },
  ): Promise<void> {
    const registry = useImageRegistry()
    const canonical = toCanonicalCellTransform(transform)
    const sourceId = draft.sourceImageId
    draft.rotation = canonical.rotation
    draft.flipX = canonical.flipX
    draft.flipY = canonical.flipY
    if (!sourceId) {
      draft.imageId = null
      return
    }
    const dropBake = (bakeId: string | null | undefined) => {
      if (!bakeId || bakeId === sourceId) return
      // Ignore the cell we are retargeting — its imageId still points at the old bake.
      if (options?.sessionDraft) {
        const usedElsewhere = options.sessionDraft.cellImages.some(
          (c) => c !== draft && c.imageId === bakeId,
        )
        if (usedElsewhere) return
      }
      registry.remove(bakeId)
    }
    if (isIdentityCellTransform(canonical)) {
      dropBake(options?.previousBakeId)
      if (draft.imageId && draft.imageId !== sourceId) dropBake(draft.imageId)
      draft.imageId = sourceId
      return
    }
    const source = registry.get(sourceId)
    if (!source) {
      // Stub / missing registry entry (tests): keep logical params, display source id.
      draft.imageId = sourceId
      return
    }
    // Reuse in-place bake when display already matches source+canonical.
    if (
      draft.imageId &&
      draft.imageId !== sourceId &&
      registry.get(draft.imageId)?.bakeTransform &&
      cellTransformsEqual(registry.get(draft.imageId)!.bakeTransform, canonical)
    ) {
      return
    }
    const baked = await registry.addBakedFrom(sourceId, canonical)
    if (options?.previousBakeId && options.previousBakeId !== baked.id) {
      dropBake(options.previousBakeId)
    } else if (draft.imageId && draft.imageId !== sourceId && draft.imageId !== baked.id) {
      dropBake(draft.imageId)
    }
    draft.imageId = baked.id
  }

  function assignImage(cellIndex: number, imageId: string | null): void {
    const previous = session.value.cellImages[cellIndex]
    if (!previous) return
    pendingOrientationByCell.delete(cellIndex)
    inflightOrientationByCell.delete(cellIndex)
    const previousBakeId = cellBakeId(previous)
    const logical = toCanonicalCellTransform(previous)
    // Common path: no orientation bake — commit synchronously for UI/tests.
    if (!imageId || isIdentityCellTransform(logical)) {
      patchPresent((draft) => {
        const cell = draft.cellImages[cellIndex]
        if (!cell) return
        if (previousBakeId) useImageRegistry().remove(previousBakeId)
        cell.sourceImageId = imageId
        cell.imageId = imageId
      })
      return
    }
    // Replacing an oriented cell: re-bake from the new source; queue to avoid races.
    void enqueueBake(async () => {
      const draft = cloneSession(session.value)
      const cell = draft.cellImages[cellIndex]
      if (!cell) return
      if (previousBakeId) useImageRegistry().remove(previousBakeId)
      cell.sourceImageId = imageId
      cell.imageId = imageId
      try {
        await applyOrientationToCell(cell, logical, { sessionDraft: draft })
      } catch {
        cell.imageId = imageId
        showToastKey('collage.orientationBakeFailed', 'error')
      }
      commit(draft)
    })
  }

  /** Clear image assignment; reset pan/scale/rotate/flip to defaults. */
  function clearCellImage(cellIndex: number): void {
    pendingOrientationByCell.delete(cellIndex)
    inflightOrientationByCell.delete(cellIndex)
    patchPresent((draft) => {
      const cell = draft.cellImages[cellIndex]
      if (!cell) return
      const bakeId = cellBakeId(cell)
      cell.sourceImageId = null
      cell.imageId = null
      resetCellVisualConfig(cell)
      if (bakeId && !bakeIdUsedByAnyCell(bakeId, draft)) {
        useImageRegistry().remove(bakeId)
      }
    })
  }

  /** Clear image assignments on every cell; reset pan/scale/rotate/flip (layout/style kept). */
  function clearAllCellImages(): void {
    if (
      !session.value.cellImages.some(
        (c) =>
          c.imageId !== null ||
          c.sourceImageId !== null ||
          c.rotation !== DEFAULT_CELL_ROTATION ||
          c.flipX ||
          c.flipY ||
          c.scale !== DEFAULT_CELL_SCALE ||
          c.position.x !== DEFAULT_CELL_POSITION.x ||
          c.position.y !== DEFAULT_CELL_POSITION.y,
      )
    ) {
      return
    }
    pendingOrientationByCell.clear()
    inflightOrientationByCell.clear()
    patchPresent((draft) => {
      const bakeIds = new Set<string>()
      for (const cell of draft.cellImages) {
        const bakeId = cellBakeId(cell)
        if (bakeId) bakeIds.add(bakeId)
        cell.sourceImageId = null
        cell.imageId = null
        resetCellVisualConfig(cell)
      }
      const registry = useImageRegistry()
      for (const bakeId of bakeIds) registry.remove(bakeId)
    })
  }

  function swapCells(a: number, b: number): void {
    patchPresent((draft) => {
      if (a < 0 || b < 0 || a >= draft.cellImages.length || b >= draft.cellImages.length) {
        return
      }
      const tmp = draft.cellImages[a]!
      draft.cellImages[a] = draft.cellImages[b]!
      draft.cellImages[b] = tmp
    })
  }

  function panCell(cellIndex: number, position: CellImagePosition): void {
    patchPresent((draft) => {
      const cell = draft.cellImages[cellIndex]
      if (!cell) return
      cell.position = {
        x: Math.min(100, Math.max(0, position.x)),
        y: Math.min(100, Math.max(0, position.y)),
      }
    })
  }

  function setCellScale(cellIndex: number, scale: number): void {
    patchPresent((draft) => {
      const cell = draft.cellImages[cellIndex]
      if (!cell) return
      cell.scale = clampCellScale(scale)
    })
  }

  /** Relative zoom (e.g. wheel ±0.1 or button). */
  function scaleCell(cellIndex: number, delta: number): void {
    const cell = session.value.cellImages[cellIndex]
    if (!cell) return
    setCellScale(cellIndex, clampCellScale(cell.scale) + delta)
  }

  async function flushPendingOrientations(): Promise<void> {
    while (pendingOrientationByCell.size > 0) {
      const batch = new Map(pendingOrientationByCell)
      pendingOrientationByCell.clear()
      for (const [cellIndex, transform] of batch) {
        // A newer click may have re-queued this cell while we baked others.
        if (pendingOrientationByCell.has(cellIndex)) continue
        const current = session.value.cellImages[cellIndex]
        if (!current) {
          inflightOrientationByCell.delete(cellIndex)
          continue
        }
        const previousBakeId = cellBakeId(current)
        const draft = cloneSession(session.value)
        const cell = draft.cellImages[cellIndex]
        if (!cell) {
          inflightOrientationByCell.delete(cellIndex)
          continue
        }
        if (!cell.sourceImageId && cell.imageId) cell.sourceImageId = cell.imageId
        inflightOrientationByCell.set(cellIndex, transform)
        try {
          await applyOrientationToCell(cell, transform, {
            previousBakeId,
            sessionDraft: draft,
          })
          commit(draft)
        } catch {
          const fallback = cloneSession(session.value)
          const fallbackCell = fallback.cellImages[cellIndex]
          if (fallbackCell?.sourceImageId) {
            const display = fallbackCell.imageId
            const displayOk = Boolean(display && useImageRegistry().get(display))
            if (!displayOk) {
              fallbackCell.imageId = fallbackCell.sourceImageId
              commit(fallback)
            }
          }
          showToastKey('collage.orientationBakeFailed', 'error')
        } finally {
          inflightOrientationByCell.delete(cellIndex)
        }
      }
    }
  }

  function scheduleCoalescedOrientationBake(): Promise<void> {
    return new Promise((resolve, reject) => {
      coalesceWaiters.push({ resolve, reject })
      if (coalesceTimer) clearTimeout(coalesceTimer)
      const delay = orientationBakeCoalesceMs()
      coalesceTimer = setTimeout(() => {
        coalesceTimer = null
        const waiters = coalesceWaiters
        coalesceWaiters = []
        void enqueueBake(flushPendingOrientations).then(
          () => {
            for (const w of waiters) w.resolve()
          },
          (err) => {
            for (const w of waiters) w.reject(err)
          },
        )
      }, delay)
    })
  }

  /**
   * Queue a canonical orientation target for a cell.
   * Rapid clicks only keep the latest pending target (coalesce); a light
   * coalesce window (~120ms) avoids flooding bakes — coalesce is primary.
   */
  function queueCellOrientation(
    cellIndex: number,
    updater: (current: CellImageTransform) => CellImageTransform,
  ): Promise<void> {
    const cell = session.value.cellImages[cellIndex]
    if (!cell?.sourceImageId && !cell?.imageId) return Promise.resolve()
    const base =
      pendingOrientationByCell.get(cellIndex) ??
      inflightOrientationByCell.get(cellIndex) ??
      toCanonicalCellTransform(resolveCellTransform(cell))
    const next = toCanonicalCellTransform(updater(base))
    pendingOrientationByCell.set(cellIndex, next)
    return scheduleCoalescedOrientationBake()
  }

  /** Clockwise 90° logical rotation; eager-bakes display from source. */
  async function rotateCellImageCw(cellIndex: number): Promise<void> {
    await queueCellOrientation(cellIndex, (current) => ({
      ...current,
      rotation: rotateCellCw(current.rotation),
    }))
  }

  /** Toggle screen-space horizontal mirror (左右 / left-right on screen); eager-bake. */
  async function flipCellImageX(cellIndex: number): Promise<void> {
    await queueCellOrientation(cellIndex, (current) => flipCellHorizontalScreen(current))
  }

  /** Toggle screen-space vertical mirror (上下 / up-down on screen); eager-bake. */
  async function flipCellImageY(cellIndex: number): Promise<void> {
    await queueCellOrientation(cellIndex, (current) => flipCellVerticalScreen(current))
  }

  function setRowFractions(fractions: number[]): void {
    const rows = session.value.layout?.grid.rows ?? fractions.length
    patchPresent((draft) => {
      draft.rowFractions = normalizeFractions(rows, fractions)
    })
  }

  function setColFractions(fractions: number[]): void {
    const cols = session.value.layout?.grid.cols ?? fractions.length
    patchPresent((draft) => {
      draft.colFractions = normalizeFractions(cols, fractions)
    })
  }

  /** Apply a gutter redistribute (pointerup / tests). Live drag should use local preview + set*Fractions. */
  function redistributeRowGutter(
    gutterIndex: number,
    deltaNormalized: number,
    minFraction?: number,
  ): void {
    const rows = session.value.layout?.grid.rows ?? session.value.rowFractions.length
    patchPresent((draft) => {
      draft.rowFractions = redistributeAdjacent(
        normalizeFractions(rows, draft.rowFractions),
        gutterIndex,
        deltaNormalized,
        minFraction,
      )
    })
  }

  function redistributeColGutter(
    gutterIndex: number,
    deltaNormalized: number,
    minFraction?: number,
  ): void {
    const cols = session.value.layout?.grid.cols ?? session.value.colFractions.length
    patchPresent((draft) => {
      draft.colFractions = redistributeAdjacent(
        normalizeFractions(cols, draft.colFractions),
        gutterIndex,
        deltaNormalized,
        minFraction,
      )
    })
  }

  function selectCell(index: number | null): void {
    patchPresent((draft) => {
      if (index === null) {
        draft.selectedCellIndex = null
        return
      }
      if (index < 0 || index >= draft.cellImages.length) {
        draft.selectedCellIndex = null
        return
      }
      draft.selectedCellIndex = index
    })
  }

  function resetStyles(): void {
    // Clear LS + IDB immediately so refresh stays at defaults.
    clearStylePersistTimer()
    patchPresent((draft) => {
      draft.style = structuredClone(DEFAULT_STYLE)
    })
    void clearPersistedStyleAndBackground().catch(() => {})
  }

  /**
   * Load persisted style into the session (once).
   * Safe to call from App bootstrap so Collage + editor routes share hydrate.
   */
  async function hydrateStyleFromStorage(): Promise<void> {
    if (styleHydrated) return
    styleHydrated = true
    const stored = readPersistedStyle()
    if (!stored) return

    suppressStylePersist = true
    try {
      const wantsBg = stored.background.imageId === STYLE_BG_MARKER
      const base = structuredClone(stored)
      base.background.imageId = null
      sessionState.value = {
        ...cloneSession(session.value),
        style: base,
      }

      if (!wantsBg) return

      const blob = await loadPersistedBackgroundBlob()
      if (!blob) {
        // IDB miss → keep imageId null; rewrite LS without marker.
        writePersistedStyleJson({
          ...stored,
          background: { ...stored.background, imageId: null },
        })
        return
      }

      const file = new File([blob], 'background', { type: blob.type || 'image/*' })
      try {
        const entry = await useImageRegistry().addFile(file, { bypassLimits: true })
        const next = cloneSession(session.value)
        next.style.background.imageId = entry.id
        sessionState.value = next
      } catch {
        writePersistedStyleJson({
          ...stored,
          background: { ...stored.background, imageId: null },
        })
      }
    } finally {
      suppressStylePersist = false
    }
  }

  /** Replace the session with a fresh default (tests / hard reset). */
  function resetSession(): void {
    pendingOrientationByCell.clear()
    inflightOrientationByCell.clear()
    if (coalesceTimer) {
      clearTimeout(coalesceTimer)
      coalesceTimer = null
    }
    coalesceWaiters = []
    clearStylePersistTimer()
    styleHydrated = false
    sessionState.value = createDefaultSessionState()
  }

  return {
    session,
    previewFrameSize,
    layout,
    style,
    cellImages,
    rowFractions,
    colFractions,
    selectedCellIndex,
    setLayout,
    applyCustomLayout,
    setStyle,
    setAspectRatio,
    setDownloadQuality,
    assignImage,
    clearCellImage,
    clearAllCellImages,
    swapCells,
    panCell,
    setCellScale,
    scaleCell,
    rotateCellImageCw,
    flipCellImageX,
    flipCellImageY,
    setRowFractions,
    setColFractions,
    redistributeRowGutter,
    redistributeColGutter,
    selectCell,
    resetStyles,
    hydrateStyleFromStorage,
    flushStylePersistForTests,
    resetSession,
  }
})
