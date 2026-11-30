import { useCollageStore } from '@/features/canvas'
import { useImageRegistry } from '@/features/images'

/**
 * True when this tab holds in-memory photos that a reload would drop.
 * Layout and style persist separately; photos exist only in this session.
 * If Pinia is not ready, treat the tab as holding photos so we do not reload.
 */
export function hasInMemorySessionPhotos(): boolean {
  try {
    const collage = useCollageStore()
    const registry = useImageRegistry()
    if (registry.list.length > 0) return true
    if (collage.style.background.imageId) return true
    return collage.cellImages.some((c) => Boolean(c.imageId || c.sourceImageId))
  } catch {
    return true
  }
}
