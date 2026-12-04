import { describe, expect, it } from 'vitest'
import { WORKSPACE_ZOOM_MIN } from './workspaceCamera'
import { reducePrintSizePreview, resolvePrintPreviewUserZoom } from './printSizePreview'

describe('reducePrintSizePreview', () => {
  it('enters the selected state and snaps on a ruler click', () => {
    expect(reducePrintSizePreview(false, { type: 'ruler-click' })).toEqual({
      selected: true,
      camera: 'snap',
    })
  })

  it('toggles off on a second ruler click and fits the workspace to 100%', () => {
    expect(reducePrintSizePreview(true, { type: 'ruler-click' })).toEqual({
      selected: false,
      camera: 'fit',
    })
  })

  it('locks and snaps when switching to a print size from a common ratio', () => {
    expect(reducePrintSizePreview(false, { type: 'aspect-change', hasPrintPreset: true })).toEqual({
      selected: true,
      camera: 'snap',
    })
  })

  it('locks and snaps when switching between print sizes', () => {
    expect(reducePrintSizePreview(true, { type: 'aspect-change', hasPrintPreset: true })).toEqual({
      selected: true,
      camera: 'snap',
    })
  })

  it('re-locks and snaps when switching print sizes after a user zoom released the lock', () => {
    const afterZoom = reducePrintSizePreview(true, {
      type: 'user-zoom',
      currentScale: 1,
      intent: 'in',
    })
    expect(afterZoom).toEqual({ selected: false, camera: 'apply-zoom' })
    expect(
      reducePrintSizePreview(afterZoom.selected, {
        type: 'aspect-change',
        hasPrintPreset: true,
      }),
    ).toEqual({ selected: true, camera: 'snap' })
  })

  it('releases and fits to 100% when switching to a common ratio', () => {
    expect(reducePrintSizePreview(true, { type: 'aspect-change', hasPrintPreset: false })).toEqual({
      selected: false,
      camera: 'fit',
    })
    expect(reducePrintSizePreview(false, { type: 'aspect-change', hasPrintPreset: false })).toEqual(
      { selected: false, camera: 'fit' },
    )
  })

  it('re-locks when a print size is chosen again after leaving for a common ratio', () => {
    const afterLeave = reducePrintSizePreview(true, {
      type: 'aspect-change',
      hasPrintPreset: false,
    })
    expect(afterLeave).toEqual({ selected: false, camera: 'fit' })
    expect(
      reducePrintSizePreview(afterLeave.selected, {
        type: 'aspect-change',
        hasPrintPreset: true,
      }),
    ).toEqual({ selected: true, camera: 'snap' })
  })

  it('unlocks and jumps to the 25% edit floor when zooming in from a locked preview', () => {
    expect(
      reducePrintSizePreview(true, {
        type: 'user-zoom',
        currentScale: 0.1,
        intent: 'in',
      }),
    ).toEqual({ selected: false, camera: 'edit-floor' })
  })

  it('leaves a locked preview unchanged when zooming out below the edit floor', () => {
    expect(
      reducePrintSizePreview(true, {
        type: 'user-zoom',
        currentScale: 0.1,
        intent: 'out',
      }),
    ).toEqual({ selected: true, camera: 'keep' })
  })

  it('unlocks and applies zoom when already at or above the 25% edit floor', () => {
    expect(
      reducePrintSizePreview(true, {
        type: 'user-zoom',
        currentScale: WORKSPACE_ZOOM_MIN,
        intent: 'in',
      }),
    ).toEqual({ selected: false, camera: 'apply-zoom' })
    expect(
      reducePrintSizePreview(true, {
        type: 'user-zoom',
        currentScale: WORKSPACE_ZOOM_MIN,
        intent: 'out',
      }),
    ).toEqual({ selected: false, camera: 'apply-zoom' })
    expect(
      reducePrintSizePreview(false, {
        type: 'user-zoom',
        currentScale: 1,
        intent: 'in',
      }),
    ).toEqual({ selected: false, camera: 'apply-zoom' })
  })

  it('unlocks and fits to 100% when the workspace is fitted to the window', () => {
    expect(reducePrintSizePreview(true, { type: 'fit-to-window' })).toEqual({
      selected: false,
      camera: 'fit',
    })
    expect(reducePrintSizePreview(false, { type: 'fit-to-window' })).toEqual({
      selected: false,
      camera: 'fit',
    })
  })

  it('re-snaps on a stage resize only while selected', () => {
    expect(reducePrintSizePreview(true, { type: 'stage-resize' })).toEqual({
      selected: true,
      camera: 'snap',
    })
    expect(reducePrintSizePreview(false, { type: 'stage-resize' })).toEqual({
      selected: false,
      camera: 'keep',
    })
  })
})

describe('resolvePrintPreviewUserZoom', () => {
  it('jumps to the edit floor on zoom-in from a locked preview, then swallows the rest of the gesture', () => {
    const first = resolvePrintPreviewUserZoom(true, 0.08, 'in', false)
    expect(first).toEqual({ selected: false, camera: 'edit-floor' })
    expect(resolvePrintPreviewUserZoom(first.selected, WORKSPACE_ZOOM_MIN, 'in', true)).toEqual({
      selected: false,
      camera: 'keep',
    })
    expect(resolvePrintPreviewUserZoom(first.selected, WORKSPACE_ZOOM_MIN, 'out', true)).toEqual({
      selected: false,
      camera: 'keep',
    })
  })

  it('applies zoom normally once the detent gesture has ended', () => {
    const afterDetent = resolvePrintPreviewUserZoom(true, 0.08, 'in', false)
    expect(afterDetent).toEqual({ selected: false, camera: 'edit-floor' })
    expect(
      resolvePrintPreviewUserZoom(afterDetent.selected, WORKSPACE_ZOOM_MIN, 'in', false),
    ).toEqual({ selected: false, camera: 'apply-zoom' })
  })

  it('does not arm a detent when zooming out of a locked preview', () => {
    expect(resolvePrintPreviewUserZoom(true, 0.08, 'out', false)).toEqual({
      selected: true,
      camera: 'keep',
    })
  })
})
