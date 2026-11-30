/** Overlay sidebar layout: expanded width + stage inset. */

/** Tailwind `w-64` / expanded SidebarShell width in px. */
export const SIDEBAR_EXPANDED_WIDTH_PX = 256

/** Match Tailwind `lg` — both sidebars may stay expanded at this width and above. */
export const SIDEBAR_INSET_MIN_WIDTH_PX = 1024

export const SIDEBAR_INSET_MEDIA_QUERY = `(min-width: ${SIDEBAR_INSET_MIN_WIDTH_PX}px)`

/**
 * Match Tailwind `sm`. Stage insets the visible sidebar at this width and above;
 * below it, sidebars cover the canvas so the work area stays full width.
 */
export const SIDEBAR_STAGE_INSET_MIN_WIDTH_PX = 640

export const SIDEBAR_STAGE_INSET_MEDIA_QUERY = `(min-width: ${SIDEBAR_STAGE_INSET_MIN_WIDTH_PX}px)`

export type SidebarLayoutTier = 'desktop' | 'medium' | 'phone'

/** Viewport width tiers: desktop ≥1024, medium 640–1023, phone <640. */
export function sidebarLayoutTier(viewportWidth: number): SidebarLayoutTier {
  if (viewportWidth >= SIDEBAR_INSET_MIN_WIDTH_PX) return 'desktop'
  if (viewportWidth >= SIDEBAR_STAGE_INSET_MIN_WIDTH_PX) return 'medium'
  return 'phone'
}

/**
 * Which sidebar may stay expanded on small screens.
 * `'none'` hides both overlays even if their persisted flags are expanded.
 */
export type OverlayFocus = 'left' | 'right' | 'none'

/**
 * Default small-screen focus from persisted flags: prefer left when both are open.
 */
export function defaultOverlayFocus(leftCollapsed: boolean, rightCollapsed: boolean): OverlayFocus {
  if (!leftCollapsed) return 'left'
  if (!rightCollapsed) return 'right'
  return 'none'
}

/**
 * Visual collapse flags.
 * Large screens pass through. Small screens show at most the focused sidebar;
 * the other is display-only collapsed (persisted flags are unchanged).
 */
export function resolveEffectiveCollapsed(
  leftCollapsed: boolean,
  rightCollapsed: boolean,
  isLargeScreen: boolean,
  focus: OverlayFocus,
): { leftCollapsed: boolean; rightCollapsed: boolean } {
  if (isLargeScreen) {
    return { leftCollapsed, rightCollapsed }
  }
  if (focus === 'none') {
    return { leftCollapsed: true, rightCollapsed: true }
  }
  if (focus === 'left') {
    return { leftCollapsed, rightCollapsed: true }
  }
  return { leftCollapsed: true, rightCollapsed }
}

/**
 * Horizontal inset (px) for the stage content box from *visual* collapse flags.
 * When `insetStage` is true, inset any side that is currently showing an expanded sidebar.
 * When false (phone widths), return zero so the sidebar covers the canvas.
 */
export function stageSidebarInsetsPx(
  leftCollapsed: boolean,
  rightCollapsed: boolean,
  insetStage = true,
): { paddingLeft: number; paddingRight: number } {
  if (!insetStage) {
    return { paddingLeft: 0, paddingRight: 0 }
  }
  return {
    paddingLeft: leftCollapsed ? 0 : SIDEBAR_EXPANDED_WIDTH_PX,
    paddingRight: rightCollapsed ? 0 : SIDEBAR_EXPANDED_WIDTH_PX,
  }
}

/** Effective collapse flags plus matching stage insets for a viewport width. */
export function workbenchSidebarLayout(
  leftCollapsed: boolean,
  rightCollapsed: boolean,
  viewportWidth: number,
  focus: OverlayFocus,
): {
  leftCollapsed: boolean
  rightCollapsed: boolean
  paddingLeft: number
  paddingRight: number
} {
  const tier = sidebarLayoutTier(viewportWidth)
  const effective = resolveEffectiveCollapsed(
    leftCollapsed,
    rightCollapsed,
    tier === 'desktop',
    focus,
  )
  return {
    ...effective,
    ...stageSidebarInsetsPx(effective.leftCollapsed, effective.rightCollapsed, tier !== 'phone'),
  }
}

/**
 * Phone overlay (<640): collapse the right style/export sidebar when the user
 * taps Download so the stage is uncovered and a paint is forced. Larger tiers
 * already keep the canvas visible and should not auto-collapse.
 */
export function shouldCollapseRightSidebarOnExport(viewportWidth: number): boolean {
  return sidebarLayoutTier(viewportWidth) === 'phone'
}
