/**
 * Camera on top of the contain-fitted collage preview.
 *
 * Scale 1 is "fit to window": the artboard is contained in the stage with a
 * fixed breathing margin. User zoom multiplies that fitted size; pan is the
 * offset of the visual center from the stage center (CSS pixels). Artboard
 * units and export are not affected — the DOM preview stays at the fitted
 * size and is CSS-transformed, so tiled watermark node counts stay constant.
 */

import { fitAspectRect } from '@/shared/lib'

export const WORKSPACE_FIT_PADDING_PX = 20
/** Floor relative to the fit-to-window scale (25%). */
export const WORKSPACE_ZOOM_MIN = 0.25
/** Fit-to-window scale. The percent label treats this as 100%. */
export const WORKSPACE_ZOOM_FIT = 1
export const WORKSPACE_ZOOM_MAX = 10
export const WORKSPACE_ZOOM_STEP = 1.2
/** Exponential intensity for pixel-normalized wheel deltas. */
export const WORKSPACE_ZOOM_WHEEL_INTENSITY = 0.0018
/** CSS pixels per inch used to approximate paper size on screen. Not a calibrated ruler. */
export const WORKSPACE_PRINT_PREVIEW_CSS_PPI = 96
/** Safety floor for locked print-size preview only (5%). The editing floor stays 25%. */
export const WORKSPACE_PRINT_PREVIEW_ZOOM_MIN = 0.05

export type Size = { width: number; height: number }
export type Point = { x: number; y: number }
export type WorkspaceCamera = { scale: number; panX: number; panY: number }

export const FIT_WORKSPACE_CAMERA: WorkspaceCamera = { scale: WORKSPACE_ZOOM_FIT, panX: 0, panY: 0 }

export function clampWorkspaceScale(scale: number, min: number = WORKSPACE_ZOOM_MIN): number {
  const floor = Number.isFinite(min) ? min : WORKSPACE_ZOOM_MIN
  if (!Number.isFinite(scale)) return floor
  return Math.min(WORKSPACE_ZOOM_MAX, Math.max(floor, scale))
}

export function clampPrintPreviewScale(scale: number): number {
  return clampWorkspaceScale(scale, WORKSPACE_PRINT_PREVIEW_ZOOM_MIN)
}

/**
 * Camera scale that makes the fitted preview's CSS size approximate the
 * paper's physical size: mm / 25.4 * 96 CSS px per inch. Width is enough
 * because the fitted box already matches the preset aspect. The result is
 * clamped to the print-preview range [5%, 10x]. The result may sit below
 * the 25% editing floor. This is an approximation, not a calibrated ruler.
 */
export function workspaceScaleForPrintSize(widthMm: number, fit: Size): number {
  if (!Number.isFinite(widthMm) || widthMm <= 0 || !Number.isFinite(fit.width) || fit.width <= 0) {
    return WORKSPACE_ZOOM_FIT
  }
  const targetCssPx = (widthMm / 25.4) * WORKSPACE_PRINT_PREVIEW_CSS_PPI
  return clampPrintPreviewScale(targetCssPx / fit.width)
}

export function fitWorkspaceSize(
  stage: Size,
  ratioW: number,
  ratioH: number,
  padding: number = WORKSPACE_FIT_PADDING_PX,
): Size {
  return fitAspectRect(
    Math.max(0, stage.width - padding * 2),
    Math.max(0, stage.height - padding * 2),
    ratioW,
    ratioH,
  )
}

export function isWorkspaceOverflowing(
  fit: Size,
  scale: number,
  stage: Size,
  padding: number = WORKSPACE_FIT_PADDING_PX,
): boolean {
  const viewW = Math.max(0, stage.width - padding * 2)
  const viewH = Math.max(0, stage.height - padding * 2)
  return fit.width * scale > viewW + 0.5 || fit.height * scale > viewH + 0.5
}

/**
 * Clamp pan so a fitted board stays centered, and a zoomed board can be
 * dragged until an edge meets the breathing margin — never both axes freely
 * past empty space.
 */
export function clampWorkspacePan(
  fit: Size,
  scale: number,
  stage: Size,
  panX: number,
  panY: number,
  padding: number = WORKSPACE_FIT_PADDING_PX,
): Point {
  const visW = fit.width * scale
  const visH = fit.height * scale
  const viewW = Math.max(0, stage.width - padding * 2)
  const viewH = Math.max(0, stage.height - padding * 2)
  const maxX = Math.max(0, (visW - viewW) / 2)
  const maxY = Math.max(0, (visH - viewH) / 2)
  const x = Number.isFinite(panX) ? panX : 0
  const y = Number.isFinite(panY) ? panY : 0
  const nextX = Math.min(maxX, Math.max(-maxX, x))
  const nextY = Math.min(maxY, Math.max(-maxY, y))
  return { x: nextX === 0 ? 0 : nextX, y: nextY === 0 ? 0 : nextY }
}

export function zoomWorkspaceAt(args: {
  camera: WorkspaceCamera
  fit: Size
  stage: Size
  nextScale: number
  /** Stage-local point to keep fixed; defaults to the stage center. */
  origin?: Point
  padding?: number
  /** Inclusive scale floor; defaults to the 25% editing minimum. */
  minScale?: number
}): WorkspaceCamera {
  const scale = clampWorkspaceScale(args.nextScale, args.minScale)
  const prev = args.camera
  const origin = args.origin ?? { x: args.stage.width / 2, y: args.stage.height / 2 }
  const relX = origin.x - (args.stage.width / 2 + prev.panX)
  const relY = origin.y - (args.stage.height / 2 + prev.panY)
  const k = prev.scale > 0 ? scale / prev.scale : 1
  const panX = origin.x - args.stage.width / 2 - relX * k
  const panY = origin.y - args.stage.height / 2 - relY * k
  const clamped = clampWorkspacePan(args.fit, scale, args.stage, panX, panY, args.padding)
  return { scale, panX: clamped.x, panY: clamped.y }
}

export function panWorkspaceBy(
  camera: WorkspaceCamera,
  fit: Size,
  stage: Size,
  dx: number,
  dy: number,
  padding?: number,
): WorkspaceCamera {
  const clamped = clampWorkspacePan(
    fit,
    camera.scale,
    stage,
    camera.panX + dx,
    camera.panY + dy,
    padding,
  )
  return { scale: camera.scale, panX: clamped.x, panY: clamped.y }
}

export function nextScaleFromStep(
  current: number,
  direction: 1 | -1,
  step: number = WORKSPACE_ZOOM_STEP,
): number {
  const base = clampWorkspaceScale(current)
  const factor = step > 1 ? step : WORKSPACE_ZOOM_STEP
  return clampWorkspaceScale(direction > 0 ? base * factor : base / factor)
}

export function scaleAfterWheelDelta(
  current: number,
  deltaY: number,
  deltaMode = 0,
  intensity: number = WORKSPACE_ZOOM_WHEEL_INTENSITY,
): number {
  let dy = deltaY
  if (deltaMode === 1) dy *= 16
  if (deltaMode === 2) dy *= 400
  if (!Number.isFinite(dy)) dy = 0
  dy = Math.max(-160, Math.min(160, dy))
  const gain =
    Number.isFinite(intensity) && intensity > 0 ? intensity : WORKSPACE_ZOOM_WHEEL_INTENSITY
  return clampWorkspaceScale(current * Math.exp(-dy * gain))
}

/**
 * Keep the artboard point that was at the stage center after the fitted
 * box (or stage) changes — used when sidebars or the window resize.
 */
export function retainWorkspaceFocus(args: {
  camera: WorkspaceCamera
  prevFit: Size
  nextFit: Size
  nextStage: Size
  padding?: number
}): WorkspaceCamera {
  const { camera, prevFit, nextFit, nextStage } = args
  if (prevFit.width <= 0 || prevFit.height <= 0) {
    const clamped = clampWorkspacePan(nextFit, camera.scale, nextStage, 0, 0, args.padding)
    return { scale: camera.scale, panX: clamped.x, panY: clamped.y }
  }
  const panX = camera.panX * (nextFit.width / prevFit.width)
  const panY = camera.panY * (nextFit.height / prevFit.height)
  const clamped = clampWorkspacePan(nextFit, camera.scale, nextStage, panX, panY, args.padding)
  return { scale: camera.scale, panX: clamped.x, panY: clamped.y }
}

export function workspaceCanvasStyle(
  fit: Size,
  camera: WorkspaceCamera,
  stage: Size,
): { left: number; top: number; scale: number } {
  const visW = fit.width * camera.scale
  const visH = fit.height * camera.scale
  return {
    left: stage.width / 2 + camera.panX - visW / 2,
    top: stage.height / 2 + camera.panY - visH / 2,
    scale: camera.scale,
  }
}

export function stagePointFromClient(
  clientX: number,
  clientY: number,
  stageRect: { left: number; top: number; width: number; height: number },
): Point {
  return { x: clientX - stageRect.left, y: clientY - stageRect.top }
}

export function isPointInStage(point: Point, stage: Size): boolean {
  return point.x >= 0 && point.y >= 0 && point.x <= stage.width && point.y <= stage.height
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  const el = target.closest('input, textarea, select, [contenteditable="true"]')
  if (!el) return false
  if (el instanceof HTMLInputElement) {
    const type = el.type
    if (
      type === 'button' ||
      type === 'checkbox' ||
      type === 'radio' ||
      type === 'range' ||
      type === 'file' ||
      type === 'submit' ||
      type === 'reset' ||
      type === 'color' ||
      type === 'hidden'
    ) {
      return false
    }
  }
  return true
}

export function isFusionSidebarTarget(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest('[data-fusion-sidebar]'))
}

export function isWorkspaceZoomControlsTarget(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest('[data-workspace-zoom-controls]'))
}

export function isWorkspacePanTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  if (isWorkspaceZoomControlsTarget(target)) return false
  if (
    target.closest(
      '[data-cell-index], [data-gutter], button, a, input, textarea, select, [role="menu"]',
    )
  ) {
    return false
  }
  return Boolean(target.closest('[data-workspace-mat], [data-workspace-stage]'))
}

export function workspaceShortcut(event: {
  key: string
  code: string
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  shiftKey: boolean
}): 'in' | 'out' | 'zero' | null {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return null
  const { key, code, shiftKey } = event
  if (code === 'Digit0' || code === 'Numpad0' || key === '0') {
    return shiftKey ? null : 'zero'
  }
  if (code === 'Equal' || code === 'NumpadAdd' || key === '+' || key === '=') {
    return 'in'
  }
  if (code === 'Minus' || code === 'NumpadSubtract' || key === '-' || key === '_') {
    return 'out'
  }
  return null
}

/** True when the camera is at the fit-to-window scale (100%). */
export function isWorkspaceAtFit(scale: number): boolean {
  return Math.abs(clampWorkspaceScale(scale) - WORKSPACE_ZOOM_FIT) <= 1e-6
}

/**
 * Visibility of the floating workspace zoom cluster.
 * Away from 100% fit: always shown. At 100% fit: hidden on hover-capable
 * pointers unless the corner hit area is hovered; kept visible on coarse
 * or no-hover pointers so there is still a tappable control to zoom in.
 */
export function shouldShowWorkspaceZoomControls(options: {
  atFit: boolean
  pointerHover: boolean
  canHover: boolean
}): boolean {
  if (!options.atFit) return true
  if (!options.canHover) return true
  return options.pointerHover
}

export function wheelPanDelta(event: {
  deltaX: number
  deltaY: number
  deltaMode: number
  shiftKey: boolean
}): Point {
  let dx = event.deltaX
  let dy = event.deltaY
  if (event.deltaMode === 1) {
    dx *= 16
    dy *= 16
  } else if (event.deltaMode === 2) {
    dx *= 400
    dy *= 400
  }
  if (!Number.isFinite(dx)) dx = 0
  if (!Number.isFinite(dy)) dy = 0
  if (event.shiftKey && Math.abs(dx) < 0.5 && Math.abs(dy) >= 0.5) {
    return { x: dy, y: 0 }
  }
  return { x: dx, y: dy }
}
