import { describe, expect, it } from 'vitest'
import {
  SIDEBAR_EXPANDED_WIDTH_PX,
  SIDEBAR_INSET_MIN_WIDTH_PX,
  SIDEBAR_STAGE_INSET_MIN_WIDTH_PX,
  defaultOverlayFocus,
  resolveEffectiveCollapsed,
  shouldCollapseRightSidebarOnExport,
  sidebarLayoutTier,
  stageSidebarInsetsPx,
  workbenchSidebarLayout,
} from './sidebarOverlayLayout'

describe('sidebarLayoutTier', () => {
  it('is phone below 640, medium from 640 through 1023, desktop at 1024 and above', () => {
    expect(sidebarLayoutTier(639)).toBe('phone')
    expect(sidebarLayoutTier(SIDEBAR_STAGE_INSET_MIN_WIDTH_PX)).toBe('medium')
    expect(sidebarLayoutTier(640)).toBe('medium')
    expect(sidebarLayoutTier(1023)).toBe('medium')
    expect(sidebarLayoutTier(SIDEBAR_INSET_MIN_WIDTH_PX)).toBe('desktop')
    expect(sidebarLayoutTier(1024)).toBe('desktop')
  })
})

describe('defaultOverlayFocus', () => {
  it('prefers left when both are expanded', () => {
    expect(defaultOverlayFocus(false, false)).toBe('left')
  })

  it('uses the only expanded side', () => {
    expect(defaultOverlayFocus(true, false)).toBe('right')
    expect(defaultOverlayFocus(false, true)).toBe('left')
  })

  it('is none when both are collapsed', () => {
    expect(defaultOverlayFocus(true, true)).toBe('none')
  })
})

describe('resolveEffectiveCollapsed', () => {
  it('passes through on large screens regardless of focus', () => {
    expect(resolveEffectiveCollapsed(false, false, true, 'none')).toEqual({
      leftCollapsed: false,
      rightCollapsed: false,
    })
    expect(resolveEffectiveCollapsed(true, false, true, 'left')).toEqual({
      leftCollapsed: true,
      rightCollapsed: false,
    })
  })

  it('shows at most the focused sidebar on small screens', () => {
    expect(resolveEffectiveCollapsed(false, false, false, 'left')).toEqual({
      leftCollapsed: false,
      rightCollapsed: true,
    })
    expect(resolveEffectiveCollapsed(false, false, false, 'right')).toEqual({
      leftCollapsed: true,
      rightCollapsed: false,
    })
    expect(resolveEffectiveCollapsed(false, false, false, 'none')).toEqual({
      leftCollapsed: true,
      rightCollapsed: true,
    })
  })

  it('keeps a focused sidebar collapsed if its persisted flag is collapsed', () => {
    expect(resolveEffectiveCollapsed(true, false, false, 'left')).toEqual({
      leftCollapsed: true,
      rightCollapsed: true,
    })
  })
})

describe('stageSidebarInsetsPx', () => {
  it('insets any visually expanded side when insetStage is true', () => {
    expect(stageSidebarInsetsPx(false, false)).toEqual({
      paddingLeft: SIDEBAR_EXPANDED_WIDTH_PX,
      paddingRight: SIDEBAR_EXPANDED_WIDTH_PX,
    })
    expect(stageSidebarInsetsPx(true, false)).toEqual({
      paddingLeft: 0,
      paddingRight: SIDEBAR_EXPANDED_WIDTH_PX,
    })
    expect(stageSidebarInsetsPx(false, true)).toEqual({
      paddingLeft: SIDEBAR_EXPANDED_WIDTH_PX,
      paddingRight: 0,
    })
    expect(stageSidebarInsetsPx(true, true)).toEqual({
      paddingLeft: 0,
      paddingRight: 0,
    })
  })

  it('returns zero insets when covering the canvas', () => {
    expect(stageSidebarInsetsPx(false, false, false)).toEqual({
      paddingLeft: 0,
      paddingRight: 0,
    })
    expect(stageSidebarInsetsPx(true, false, false)).toEqual({
      paddingLeft: 0,
      paddingRight: 0,
    })
  })
})

describe('workbenchSidebarLayout', () => {
  it('insets both sides at the 1024 desktop boundary when both are expanded', () => {
    expect(workbenchSidebarLayout(false, false, 1024, 'left')).toEqual({
      leftCollapsed: false,
      rightCollapsed: false,
      paddingLeft: SIDEBAR_EXPANDED_WIDTH_PX,
      paddingRight: SIDEBAR_EXPANDED_WIDTH_PX,
    })
  })

  it('removes inset on collapsed sides (desktop)', () => {
    expect(workbenchSidebarLayout(true, false, 1024, 'left')).toEqual({
      leftCollapsed: true,
      rightCollapsed: false,
      paddingLeft: 0,
      paddingRight: SIDEBAR_EXPANDED_WIDTH_PX,
    })
  })

  it('insets only the focused side at the 640 and 1023 medium boundaries', () => {
    const expectedLeft = {
      leftCollapsed: false,
      rightCollapsed: true,
      paddingLeft: SIDEBAR_EXPANDED_WIDTH_PX,
      paddingRight: 0,
    }
    expect(workbenchSidebarLayout(false, false, 640, 'left')).toEqual(expectedLeft)
    expect(workbenchSidebarLayout(false, false, 1023, 'left')).toEqual(expectedLeft)

    expect(workbenchSidebarLayout(false, false, 640, 'right')).toEqual({
      leftCollapsed: true,
      rightCollapsed: false,
      paddingLeft: 0,
      paddingRight: SIDEBAR_EXPANDED_WIDTH_PX,
    })
    expect(workbenchSidebarLayout(false, false, 1023, 'none')).toEqual({
      leftCollapsed: true,
      rightCollapsed: true,
      paddingLeft: 0,
      paddingRight: 0,
    })
  })

  it('keeps one sidebar open but does not inset at the 639 phone boundary', () => {
    expect(workbenchSidebarLayout(false, false, 639, 'left')).toEqual({
      leftCollapsed: false,
      rightCollapsed: true,
      paddingLeft: 0,
      paddingRight: 0,
    })
    expect(workbenchSidebarLayout(false, false, 639, 'right')).toEqual({
      leftCollapsed: true,
      rightCollapsed: false,
      paddingLeft: 0,
      paddingRight: 0,
    })
    expect(workbenchSidebarLayout(false, false, 639, 'none')).toEqual({
      leftCollapsed: true,
      rightCollapsed: true,
      paddingLeft: 0,
      paddingRight: 0,
    })
  })
})

describe('shouldCollapseRightSidebarOnExport', () => {
  it('is true only on the phone overlay tier', () => {
    expect(shouldCollapseRightSidebarOnExport(375)).toBe(true)
    expect(shouldCollapseRightSidebarOnExport(639)).toBe(true)
    expect(shouldCollapseRightSidebarOnExport(SIDEBAR_STAGE_INSET_MIN_WIDTH_PX)).toBe(false)
    expect(shouldCollapseRightSidebarOnExport(800)).toBe(false)
    expect(shouldCollapseRightSidebarOnExport(SIDEBAR_INSET_MIN_WIDTH_PX)).toBe(false)
  })
})
