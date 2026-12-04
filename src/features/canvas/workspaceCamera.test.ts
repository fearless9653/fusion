import { describe, expect, it } from 'vitest'
import {
  FIT_WORKSPACE_CAMERA,
  WORKSPACE_FIT_PADDING_PX,
  WORKSPACE_PRINT_PREVIEW_CSS_PPI,
  WORKSPACE_PRINT_PREVIEW_ZOOM_MIN,
  WORKSPACE_ZOOM_FIT,
  WORKSPACE_ZOOM_MAX,
  WORKSPACE_ZOOM_MIN,
  clampWorkspacePan,
  clampWorkspaceScale,
  fitWorkspaceSize,
  isEditableTarget,
  isFusionSidebarTarget,
  isPointInStage,
  isWorkspaceOverflowing,
  isWorkspaceAtFit,
  isWorkspacePanTarget,
  isWorkspaceZoomControlsTarget,
  nextScaleFromStep,
  shouldShowWorkspaceZoomControls,
  panWorkspaceBy,
  retainWorkspaceFocus,
  scaleAfterWheelDelta,
  stagePointFromClient,
  wheelPanDelta,
  workspaceCanvasStyle,
  workspaceScaleForPrintSize,
  workspaceShortcut,
  zoomWorkspaceAt,
} from './workspaceCamera'

const stage = { width: 800, height: 600 }

describe('fitWorkspaceSize', () => {
  it('contains a square with breathing room on a wider stage', () => {
    const fit = fitWorkspaceSize(stage, 1, 1)
    const inner = 600 - WORKSPACE_FIT_PADDING_PX * 2
    expect(fit.width).toBeCloseTo(inner)
    expect(fit.height).toBeCloseTo(inner)
  })

  it('contains a tall strip without using the full stage width at scale 1', () => {
    const fit = fitWorkspaceSize(stage, 1, 20)
    expect(fit.height).toBeCloseTo(600 - WORKSPACE_FIT_PADDING_PX * 2)
    expect(fit.width).toBeCloseTo(fit.height / 20)
    expect(fit.width).toBeLessThan(200)
  })

  it('does not unconstrain both axes — a 20:1 strip is width-limited', () => {
    const fit = fitWorkspaceSize(stage, 20, 1)
    expect(fit.width).toBeCloseTo(800 - WORKSPACE_FIT_PADDING_PX * 2)
    expect(fit.height).toBeCloseTo(fit.width / 20)
  })
})

describe('clampWorkspaceScale', () => {
  it('clamps to the named min and max and rejects non-finite values', () => {
    expect(WORKSPACE_ZOOM_MIN).toBe(0.25)
    expect(clampWorkspaceScale(0.2)).toBe(0.25)
    expect(clampWorkspaceScale(0.2)).toBe(WORKSPACE_ZOOM_MIN)
    expect(clampWorkspaceScale(0.2)).not.toBe(1)
    expect(clampWorkspaceScale(1)).toBe(WORKSPACE_ZOOM_FIT)
    expect(clampWorkspaceScale(99)).toBe(WORKSPACE_ZOOM_MAX)
    expect(clampWorkspaceScale(Number.NaN)).toBe(WORKSPACE_ZOOM_MIN)
    expect(clampWorkspaceScale(2)).toBe(2)
  })
})

describe('isWorkspaceOverflowing', () => {
  it('is false at fit scale and true once the short side exceeds the padded view', () => {
    const fit = fitWorkspaceSize(stage, 1, 1)
    expect(isWorkspaceOverflowing(fit, 1, stage)).toBe(false)
    expect(isWorkspaceOverflowing(fit, 1.2, stage)).toBe(true)
  })
})

describe('clampWorkspacePan', () => {
  it('forces pan to zero when the board still fits', () => {
    const fit = fitWorkspaceSize(stage, 1, 1)
    expect(clampWorkspacePan(fit, 1, stage, 40, -30)).toEqual({ x: 0, y: 0 })
  })

  it('keeps the board centered when zoomed out below fit', () => {
    const fit = fitWorkspaceSize(stage, 1, 1)
    expect(clampWorkspacePan(fit, 0.5, stage, 40, -30)).toEqual({ x: 0, y: 0 })
    expect(clampWorkspacePan(fit, WORKSPACE_ZOOM_MIN, stage, 500, -400)).toEqual({ x: 0, y: 0 })
  })

  it('limits pan to the overflow on the long axis only', () => {
    const fit = { width: 100, height: 400 }
    const smallStage = { width: 200, height: 200 }
    const clamped = clampWorkspacePan(fit, 1, smallStage, 500, 500)
    // visual 100x400 vs padded 160x160 → maxX=0, maxY=(400-160)/2=120
    expect(clamped.x).toBe(0)
    expect(clamped.y).toBeCloseTo(120)
  })
})

describe('zoomWorkspaceAt', () => {
  it('zooms about the stage center without introducing pan', () => {
    const fit = fitWorkspaceSize(stage, 1, 1)
    const next = zoomWorkspaceAt({
      camera: FIT_WORKSPACE_CAMERA,
      fit,
      stage,
      nextScale: 2,
    })
    expect(next.scale).toBe(2)
    expect(next.panX).toBeCloseTo(0)
    expect(next.panY).toBeCloseTo(0)
  })

  it('keeps the point under the cursor fixed when zooming in', () => {
    const tightStage = { width: 500, height: 500 }
    const fit = { width: 400, height: 400 }
    const origin = { x: 300, y: 250 }
    const next = zoomWorkspaceAt({
      camera: FIT_WORKSPACE_CAMERA,
      fit,
      stage: tightStage,
      nextScale: 2,
      origin,
    })
    expect(next.scale).toBe(2)
    const style1 = workspaceCanvasStyle(fit, FIT_WORKSPACE_CAMERA, tightStage)
    const style2 = workspaceCanvasStyle(fit, next, tightStage)
    const localX = (origin.x - style1.left) / style1.scale
    const localY = (origin.y - style1.top) / style1.scale
    expect(style2.left + localX * style2.scale).toBeCloseTo(origin.x)
    expect(style2.top + localY * style2.scale).toBeCloseTo(origin.y)
  })

  it('clamps scale to the max', () => {
    const fit = fitWorkspaceSize(stage, 1, 1)
    const next = zoomWorkspaceAt({
      camera: { scale: WORKSPACE_ZOOM_MAX, panX: 0, panY: 0 },
      fit,
      stage,
      nextScale: 20,
    })
    expect(next.scale).toBe(WORKSPACE_ZOOM_MAX)
  })

  it('keeps the 25% editing floor unless a lower print-preview min is provided', () => {
    const fit = fitWorkspaceSize(stage, 1, 1)
    const limited = zoomWorkspaceAt({
      camera: { scale: 1, panX: 0, panY: 0 },
      fit,
      stage,
      nextScale: 0.1,
    })
    expect(limited.scale).toBe(WORKSPACE_ZOOM_MIN)
    const preview = zoomWorkspaceAt({
      camera: { scale: 1, panX: 0, panY: 0 },
      fit,
      stage,
      nextScale: 0.1,
      minScale: WORKSPACE_PRINT_PREVIEW_ZOOM_MIN,
    })
    expect(preview.scale).toBeCloseTo(0.1)
  })

  it('clamps scale to the 25% floor and recenters when zooming out about a corner', () => {
    const fit = fitWorkspaceSize(stage, 1, 1)
    const next = zoomWorkspaceAt({
      camera: FIT_WORKSPACE_CAMERA,
      fit,
      stage,
      nextScale: 0.1,
      origin: { x: 40, y: 20 },
    })
    expect(next.scale).toBe(WORKSPACE_ZOOM_MIN)
    expect(next.panX).toBe(0)
    expect(next.panY).toBe(0)
  })
})

describe('panWorkspaceBy and retainWorkspaceFocus', () => {
  it('applies a delta then clamps', () => {
    const fit = fitWorkspaceSize(stage, 1, 1)
    const zoomed = zoomWorkspaceAt({
      camera: FIT_WORKSPACE_CAMERA,
      fit,
      stage,
      nextScale: 3,
    })
    const moved = panWorkspaceBy(zoomed, fit, stage, 10_000, 0)
    const max = clampWorkspacePan(fit, 3, stage, 10_000, 0)
    expect(moved.panX).toBeCloseTo(max.x)
    expect(moved.panY).toBeCloseTo(0)
  })

  it('keeps the focused artboard point after the fitted size changes', () => {
    const prevFit = { width: 400, height: 400 }
    const nextFit = { width: 200, height: 200 }
    const nextStage = { width: 400, height: 400 }
    const camera = { scale: 4, panX: 80, panY: -40 }
    const retained = retainWorkspaceFocus({ camera, prevFit, nextFit, nextStage })
    expect(retained.scale).toBe(4)
    expect(retained.panX).toBeCloseTo(40)
    expect(retained.panY).toBeCloseTo(-20)
  })

  it('drops pan when the previous fit size was empty', () => {
    const retained = retainWorkspaceFocus({
      camera: { scale: 2, panX: 80, panY: 40 },
      prevFit: { width: 0, height: 0 },
      nextFit: { width: 200, height: 200 },
      nextStage: { width: 400, height: 400 },
    })
    expect(retained.scale).toBe(2)
    expect(retained.panX).toBe(0)
    expect(retained.panY).toBe(0)
  })
})

describe('scaleAfterWheelDelta and nextScaleFromStep', () => {
  it('zooms in for a negative wheel delta and out for a positive one', () => {
    expect(scaleAfterWheelDelta(1, -100)).toBeGreaterThan(1)
    expect(scaleAfterWheelDelta(2, 100)).toBeLessThan(2)
  })

  it('clamps a large mouse-wheel burst', () => {
    expect(scaleAfterWheelDelta(1, -10_000)).toBeLessThanOrEqual(WORKSPACE_ZOOM_MAX)
    expect(scaleAfterWheelDelta(2, 10_000)).toBeLessThan(2)
    let scale = WORKSPACE_ZOOM_MAX
    for (let i = 0; i < 50; i += 1) scale = scaleAfterWheelDelta(scale, 200)
    expect(scale).toBe(WORKSPACE_ZOOM_MIN)
  })

  it('steps toward the limits', () => {
    expect(nextScaleFromStep(1, 1)).toBeCloseTo(1.2)
    expect(nextScaleFromStep(1, -1)).toBeCloseTo(1 / 1.2)
    expect(nextScaleFromStep(WORKSPACE_ZOOM_MIN, -1)).toBe(WORKSPACE_ZOOM_MIN)
    expect(nextScaleFromStep(WORKSPACE_ZOOM_MAX, 1)).toBe(WORKSPACE_ZOOM_MAX)
  })
})

describe('workspaceShortcut', () => {
  const base = { ctrlKey: true, metaKey: false, altKey: false, shiftKey: false }

  it('maps Ctrl/Cmd plus, minus, and zero', () => {
    expect(workspaceShortcut({ ...base, key: '=', code: 'Equal' })).toBe('in')
    expect(workspaceShortcut({ ...base, key: '+', code: 'Equal', shiftKey: true })).toBe('in')
    expect(workspaceShortcut({ ...base, key: '-', code: 'Minus' })).toBe('out')
    expect(workspaceShortcut({ ...base, key: '0', code: 'Digit0' })).toBe('zero')
    expect(workspaceShortcut({ ...base, key: '0', code: 'Numpad0' })).toBe('zero')
  })

  it('ignores shortcuts without Ctrl/Cmd, with Alt, or Shift+0', () => {
    expect(workspaceShortcut({ ...base, ctrlKey: false, key: '=', code: 'Equal' })).toBeNull()
    expect(workspaceShortcut({ ...base, altKey: true, key: '=', code: 'Equal' })).toBeNull()
    expect(workspaceShortcut({ ...base, shiftKey: true, key: '0', code: 'Digit0' })).toBeNull()
  })
})

describe('wheelPanDelta and stage helpers', () => {
  it('maps shift+vertical wheel to a horizontal pan delta', () => {
    expect(wheelPanDelta({ deltaX: 0, deltaY: 40, deltaMode: 0, shiftKey: true })).toEqual({
      x: 40,
      y: 0,
    })
  })

  it('converts line-mode deltas', () => {
    expect(wheelPanDelta({ deltaX: 0, deltaY: 1, deltaMode: 1, shiftKey: false })).toEqual({
      x: 0,
      y: 16,
    })
  })

  it('converts client coordinates into the stage box', () => {
    const p = stagePointFromClient(150, 80, { left: 100, top: 50, width: 800, height: 600 })
    expect(p).toEqual({ x: 50, y: 30 })
    expect(isPointInStage(p, stage)).toBe(true)
    expect(isPointInStage({ x: -1, y: 10 }, stage)).toBe(false)
  })
})

describe('event target helpers', () => {
  it('treats text inputs as editable and skip checkbox/file controls', () => {
    const text = document.createElement('input')
    text.type = 'text'
    document.body.append(text)
    const file = document.createElement('input')
    file.type = 'file'
    document.body.append(file)
    expect(isEditableTarget(text)).toBe(true)
    expect(isEditableTarget(file)).toBe(false)
    text.remove()
    file.remove()
  })

  it('detects sidebar and board-pan targets', () => {
    const aside = document.createElement('aside')
    aside.setAttribute('data-fusion-sidebar', '')
    const inner = document.createElement('button')
    aside.append(inner)
    document.body.append(aside)

    const stageEl = document.createElement('div')
    stageEl.setAttribute('data-workspace-stage', '')
    const mat = document.createElement('div')
    mat.setAttribute('data-workspace-mat', '')
    const cell = document.createElement('div')
    cell.setAttribute('data-cell-index', '0')
    mat.append(cell)
    const zoom = document.createElement('div')
    zoom.setAttribute('data-workspace-zoom-controls', '')
    const zoomPad = document.createElement('div')
    zoom.append(zoomPad)
    stageEl.append(mat, zoom)
    document.body.append(stageEl)

    expect(isFusionSidebarTarget(inner)).toBe(true)
    expect(isFusionSidebarTarget(mat)).toBe(false)
    expect(isWorkspacePanTarget(mat)).toBe(true)
    expect(isWorkspacePanTarget(stageEl)).toBe(true)
    expect(isWorkspacePanTarget(cell)).toBe(false)
    expect(isWorkspacePanTarget(inner)).toBe(false)
    expect(isWorkspaceZoomControlsTarget(zoomPad)).toBe(true)
    expect(isWorkspacePanTarget(zoom)).toBe(false)
    expect(isWorkspacePanTarget(zoomPad)).toBe(false)

    aside.remove()
    stageEl.remove()
  })
})

describe('shouldShowWorkspaceZoomControls', () => {
  it('treats scale 1 as fit-to-window, not the zoom floor', () => {
    expect(isWorkspaceAtFit(1)).toBe(true)
    expect(isWorkspaceAtFit(WORKSPACE_ZOOM_FIT)).toBe(true)
    expect(isWorkspaceAtFit(WORKSPACE_ZOOM_MIN)).toBe(false)
    expect(isWorkspaceAtFit(0.25)).toBe(false)
    expect(isWorkspaceAtFit(0.5)).toBe(false)
    expect(isWorkspaceAtFit(1.01)).toBe(false)
    expect(isWorkspaceAtFit(2)).toBe(false)
  })

  it('always shows the cluster when the camera is not at fit', () => {
    expect(
      shouldShowWorkspaceZoomControls({ atFit: false, pointerHover: false, canHover: true }),
    ).toBe(true)
    expect(
      shouldShowWorkspaceZoomControls({ atFit: false, pointerHover: false, canHover: false }),
    ).toBe(true)
  })

  it('hides at fit on hover-capable pointers until the hit area is hovered', () => {
    expect(
      shouldShowWorkspaceZoomControls({ atFit: true, pointerHover: false, canHover: true }),
    ).toBe(false)
    expect(
      shouldShowWorkspaceZoomControls({ atFit: true, pointerHover: true, canHover: true }),
    ).toBe(true)
  })

  it('stays visible at fit on coarse or no-hover pointers', () => {
    expect(
      shouldShowWorkspaceZoomControls({ atFit: true, pointerHover: false, canHover: false }),
    ).toBe(true)
  })
})

describe('workspaceScaleForPrintSize', () => {
  it('maps A4 width in mm to CSS px at 96 ppi over a known fit width', () => {
    const fit = { width: 400, height: 400 * (297 / 210) }
    const expected = ((210 / 25.4) * WORKSPACE_PRINT_PREVIEW_CSS_PPI) / 400
    expect(workspaceScaleForPrintSize(210, fit)).toBeCloseTo(expected)
    expect(((297 / 25.4) * WORKSPACE_PRINT_PREVIEW_CSS_PPI) / fit.height).toBeCloseTo(expected)
  })

  it('maps a 5-inch-class 5R preset against a known fit size', () => {
    const fit = { width: 960, height: 960 * (178 / 127) }
    const expected = ((127 / 25.4) * WORKSPACE_PRINT_PREVIEW_CSS_PPI) / 960
    expect(workspaceScaleForPrintSize(127, fit)).toBeCloseTo(expected)
    expect(expected).toBeCloseTo(0.5)
    expect(((178 / 25.4) * WORKSPACE_PRINT_PREVIEW_CSS_PPI) / fit.height).toBeCloseTo(expected)
  })

  it('may go below the 25% edit floor but not below the 5% preview safety floor', () => {
    const mid = workspaceScaleForPrintSize(210, { width: 4000, height: 4000 * (297 / 210) })
    expect(mid).toBeCloseTo(((210 / 25.4) * WORKSPACE_PRINT_PREVIEW_CSS_PPI) / 4000)
    expect(mid).toBeLessThan(WORKSPACE_ZOOM_MIN)
    expect(mid).toBeGreaterThan(WORKSPACE_PRINT_PREVIEW_ZOOM_MIN)
    expect(workspaceScaleForPrintSize(210, { width: 10, height: 14 })).toBe(WORKSPACE_ZOOM_MAX)
    expect(workspaceScaleForPrintSize(210, { width: 20_000, height: 28_000 })).toBe(
      WORKSPACE_PRINT_PREVIEW_ZOOM_MIN,
    )
  })

  it('returns the fit scale when the fit box or millimeter value is invalid', () => {
    expect(workspaceScaleForPrintSize(210, { width: 0, height: 100 })).toBe(WORKSPACE_ZOOM_FIT)
    expect(workspaceScaleForPrintSize(0, { width: 400, height: 400 })).toBe(WORKSPACE_ZOOM_FIT)
    expect(workspaceScaleForPrintSize(Number.NaN, { width: 400, height: 400 })).toBe(
      WORKSPACE_ZOOM_FIT,
    )
  })
})
