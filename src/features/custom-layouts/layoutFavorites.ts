/** Persist favorite layout ids in display order. */

export const LAYOUT_FAVORITES_KEY = 'fusion:layout-favorites'

export function readFavoriteIds(): string[] {
  try {
    const raw = localStorage.getItem(LAYOUT_FAVORITES_KEY)
    if (raw === null) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((id): id is string => typeof id === 'string' && id.length > 0)
  } catch {
    return []
  }
}

export function writeFavoriteIds(ids: readonly string[]): void {
  try {
    localStorage.setItem(LAYOUT_FAVORITES_KEY, JSON.stringify([...ids]))
  } catch {
    // private mode / quota — ignore
  }
}

/**
 * Prepend a layout id to favorites if not already listed (no duplicates).
 * Existing entries keep relative order after the new head.
 */
export function prependFavoriteId(id: string): string[] {
  if (!id) return readFavoriteIds()
  const current = readFavoriteIds()
  if (current.includes(id)) return current
  const next = [id, ...current]
  writeFavoriteIds(next)
  return next
}
