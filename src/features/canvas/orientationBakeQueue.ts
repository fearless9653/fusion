import type {
  CellImageAssignment,
  CellImageTransform,
  CollageSessionState,
} from '@/entities/session'
import {
  cellTransformsEqual,
  isIdentityCellTransform,
  resolveCellTransform,
  toCanonicalCellTransform,
} from '@/entities/session'
import { useImageRegistry } from '@/features/images'
import { showToastKey } from '@/shared/ui'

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

export function cellBakeId(cell: CellImageAssignment): string | null {
  if (cell.imageId && cell.sourceImageId && cell.imageId !== cell.sourceImageId) {
    return cell.imageId
  }
  return null
}

export function bakeIdUsedByAnyCell(
  bakeId: string,
  cells: ReadonlyArray<CellImageAssignment>,
): boolean {
  return cells.some((c) => c.imageId === bakeId)
}

export type OrientationBakeHost = {
  getSession: () => CollageSessionState
  commit: (next: CollageSessionState) => void
  cloneSession: (state: CollageSessionState) => CollageSessionState
}

/**
 * Orientation bake queue used by the collage store.
 * The store keeps session commands; this module owns coalesce, serialization, and bake IO.
 */
export function createOrientationBakeQueue(host: OrientationBakeHost) {
  let bakeChain: Promise<void> = Promise.resolve()
  const pendingOrientationByCell = new Map<number, CellImageTransform>()
  const inflightOrientationByCell = new Map<number, CellImageTransform>()
  let coalesceTimer: ReturnType<typeof setTimeout> | null = null
  let coalesceWaiters: Array<{
    resolve: () => void
    reject: (reason?: unknown) => void
  }> = []

  /** Run the next bake whether the previous task fulfilled or rejected. */
  function enqueueBake(task: () => Promise<void>): Promise<void> {
    bakeChain = bakeChain.then(task, task)
    return bakeChain
  }

  function clearPendingForCell(cellIndex: number): void {
    pendingOrientationByCell.delete(cellIndex)
    inflightOrientationByCell.delete(cellIndex)
  }

  function clearPendingMaps(): void {
    pendingOrientationByCell.clear()
    inflightOrientationByCell.clear()
  }

  function resetPending(): void {
    clearPendingMaps()
    if (coalesceTimer) {
      clearTimeout(coalesceTimer)
      coalesceTimer = null
    }
    coalesceWaiters = []
  }

  /**
   * Ensure display imageId matches logical orientation vs sourceImageId.
   * Canonicalizes transform (<=8), reuses existing derived for same source+canonical,
   * identity -> display === source and prior bake removed.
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

  async function flushPendingOrientations(): Promise<void> {
    while (pendingOrientationByCell.size > 0) {
      const batch = new Map(pendingOrientationByCell)
      pendingOrientationByCell.clear()
      for (const [cellIndex, transform] of batch) {
        // A newer click may have re-queued this cell while we baked others.
        if (pendingOrientationByCell.has(cellIndex)) continue
        const current = host.getSession().cellImages[cellIndex]
        if (!current) {
          inflightOrientationByCell.delete(cellIndex)
          continue
        }
        const previousBakeId = cellBakeId(current)
        const draft = host.cloneSession(host.getSession())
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
          host.commit(draft)
        } catch {
          const fallback = host.cloneSession(host.getSession())
          const fallbackCell = fallback.cellImages[cellIndex]
          if (fallbackCell?.sourceImageId) {
            const display = fallbackCell.imageId
            const displayOk = Boolean(display && useImageRegistry().get(display))
            if (!displayOk) {
              fallbackCell.imageId = fallbackCell.sourceImageId
              host.commit(fallback)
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
    const cell = host.getSession().cellImages[cellIndex]
    if (!cell?.sourceImageId && !cell?.imageId) return Promise.resolve()
    const base =
      pendingOrientationByCell.get(cellIndex) ??
      inflightOrientationByCell.get(cellIndex) ??
      toCanonicalCellTransform(resolveCellTransform(cell))
    const next = toCanonicalCellTransform(updater(base))
    pendingOrientationByCell.set(cellIndex, next)
    return scheduleCoalescedOrientationBake()
  }

  return {
    enqueueBake,
    applyOrientationToCell,
    queueCellOrientation,
    clearPendingForCell,
    clearPendingMaps,
    resetPending,
  }
}
