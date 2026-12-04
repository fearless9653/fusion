/**
 * Sticky print-size preview lock for the workspace camera.
 *
 * This is an in-memory toggle on top of the existing camera, not a second
 * view-mode system. Switching to a print size locks the preview and snaps
 * to that paper size, which may sit below the 25% editing floor (down to a
 * 5% safety floor). Switching to a common aspect ratio, clicking the
 * already-selected ruler, or fitting the workspace to 100% releases the
 * lock and fits to the window.
 *
 * While locked below the editing floor, zoom-in jumps to 25% and unlocks;
 * zoom-out leaves the locked preview unchanged. User zoom at or above 25%
 * unlocks and applies the requested scale, which cannot go back below 25%.
 */

import { WORKSPACE_ZOOM_MIN } from '@/features/canvas/workspaceCamera'

export type PrintSizePreviewAction =
  | { type: 'ruler-click' }
  | { type: 'user-zoom'; currentScale: number; intent: 'in' | 'out' }
  | { type: 'fit-to-window' }
  | { type: 'aspect-change'; hasPrintPreset: boolean }
  | { type: 'stage-resize' }

export type PrintSizePreviewCamera = 'keep' | 'snap' | 'fit' | 'edit-floor' | 'apply-zoom'

export type PrintSizePreviewTransition = {
  selected: boolean
  camera: PrintSizePreviewCamera
}

/** Idle gap that ends a wheel burst after the last wheel event. */
export const PRINT_PREVIEW_ZOOM_GESTURE_IDLE_MS = 150

export function isBelowWorkspaceEditFloor(scale: number): boolean {
  return Number.isFinite(scale) && scale < WORKSPACE_ZOOM_MIN - 1e-6
}

export function reducePrintSizePreview(
  selected: boolean,
  action: PrintSizePreviewAction,
): PrintSizePreviewTransition {
  switch (action.type) {
    case 'ruler-click':
      if (selected) return { selected: false, camera: 'fit' }
      return { selected: true, camera: 'snap' }
    case 'user-zoom':
      if (selected && isBelowWorkspaceEditFloor(action.currentScale)) {
        if (action.intent === 'in') return { selected: false, camera: 'edit-floor' }
        return { selected: true, camera: 'keep' }
      }
      return { selected: false, camera: 'apply-zoom' }
    case 'fit-to-window':
      return { selected: false, camera: 'fit' }
    case 'aspect-change':
      if (action.hasPrintPreset) return { selected: true, camera: 'snap' }
      return { selected: false, camera: 'fit' }
    case 'stage-resize':
      if (selected) return { selected: true, camera: 'snap' }
      return { selected: false, camera: 'keep' }
  }
}

/**
 * Resolve a user zoom, including a gesture already held at the 25% detent.
 * A held gesture stays at the current selection and camera; it does not
 * apply more zoom until the gesture ends.
 */
export function resolvePrintPreviewUserZoom(
  selected: boolean,
  currentScale: number,
  intent: 'in' | 'out',
  gestureHeld: boolean,
): PrintSizePreviewTransition {
  if (gestureHeld) return { selected, camera: 'keep' }
  return reducePrintSizePreview(selected, {
    type: 'user-zoom',
    currentScale,
    intent,
  })
}
