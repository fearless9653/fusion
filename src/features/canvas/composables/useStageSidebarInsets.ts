import { computed, onMounted, onUnmounted, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'
import {
  SIDEBAR_INSET_MEDIA_QUERY,
  SIDEBAR_STAGE_INSET_MEDIA_QUERY,
  defaultOverlayFocus,
  resolveEffectiveCollapsed,
  stageSidebarInsetsPx,
  type OverlayFocus,
} from '@/features/canvas/sidebarOverlayLayout'

/**
 * Shared overlay-sidebar stage insets for CollagePage + CustomLayoutPage.
 * ≥1024px: padding matches each expanded sidebar; both may stay open.
 * 640–1023px: at most one sidebar stays expanded (the other is display-only
 * collapsed; persisted flags are unchanged). Stage insets follow the visible
 * sidebar so the canvas is not covered.
 * <640px: same one-sidebar rule, but the stage is not inset — the visible
 * sidebar covers the canvas so the work area stays full width.
 */
export function useStageSidebarInsets(
  leftCollapsed: MaybeRefOrGetter<boolean>,
  rightCollapsed: MaybeRefOrGetter<boolean>,
) {
  const isLargeScreen = ref(
    typeof window !== 'undefined' ? window.matchMedia(SIDEBAR_INSET_MEDIA_QUERY).matches : true,
  )
  const shouldInsetStage = ref(
    typeof window !== 'undefined'
      ? window.matchMedia(SIDEBAR_STAGE_INSET_MEDIA_QUERY).matches
      : true,
  )

  let largeMql: MediaQueryList | null = null
  let insetMql: MediaQueryList | null = null

  function onLargeMqlChange(event: MediaQueryListEvent): void {
    isLargeScreen.value = event.matches
  }

  function onInsetMqlChange(event: MediaQueryListEvent): void {
    shouldInsetStage.value = event.matches
  }

  onMounted(() => {
    if (typeof window === 'undefined') return
    largeMql = window.matchMedia(SIDEBAR_INSET_MEDIA_QUERY)
    isLargeScreen.value = largeMql.matches
    largeMql.addEventListener('change', onLargeMqlChange)

    insetMql = window.matchMedia(SIDEBAR_STAGE_INSET_MEDIA_QUERY)
    shouldInsetStage.value = insetMql.matches
    insetMql.addEventListener('change', onInsetMqlChange)
  })

  onUnmounted(() => {
    largeMql?.removeEventListener('change', onLargeMqlChange)
    largeMql = null
    insetMql?.removeEventListener('change', onInsetMqlChange)
    insetMql = null
  })

  /** null: derive from collapse flags. Set only by small-screen user toggles. */
  const userFocus = ref<OverlayFocus | null>(null)

  watch(isLargeScreen, (large) => {
    if (large) userFocus.value = null
  })

  const overlayFocus = computed(() => {
    if (isLargeScreen.value) {
      return defaultOverlayFocus(toValue(leftCollapsed), toValue(rightCollapsed))
    }
    return userFocus.value ?? defaultOverlayFocus(toValue(leftCollapsed), toValue(rightCollapsed))
  })

  const effective = computed(() =>
    resolveEffectiveCollapsed(
      toValue(leftCollapsed),
      toValue(rightCollapsed),
      isLargeScreen.value,
      overlayFocus.value,
    ),
  )

  const effectiveLeftCollapsed = computed(() => effective.value.leftCollapsed)
  const effectiveRightCollapsed = computed(() => effective.value.rightCollapsed)

  const stageInsetStyle = computed(() => {
    const { paddingLeft, paddingRight } = stageSidebarInsetsPx(
      effective.value.leftCollapsed,
      effective.value.rightCollapsed,
      shouldInsetStage.value,
    )
    return {
      paddingLeft: `${paddingLeft}px`,
      paddingRight: `${paddingRight}px`,
    }
  })

  function onSidebarToggle(side: 'left' | 'right', nextCollapsed: boolean): void {
    if (isLargeScreen.value) return
    userFocus.value = nextCollapsed ? 'none' : side
  }

  return {
    isLargeScreen,
    stageInsetStyle,
    effectiveLeftCollapsed,
    effectiveRightCollapsed,
    onSidebarToggle,
  }
}
