import type { RegisteredImage } from '@/features/images'
import { loadImageElement } from './loadImageElement'
import type { RenderImageSource } from './renderCollage'

export class MissingExportImageError extends Error {
  readonly missingIds: string[]
  constructor(missingIds: string[]) {
    super('Assigned images are not drawable')
    this.name = 'MissingExportImageError'
    this.missingIds = missingIds
  }
}

/** Display ids that must be drawable for a complete export (assigned cells + background). */
export function requiredExportImageIds(
  cellImages: Array<{ imageId: string | null; sourceImageId?: string | null }>,
  backgroundImageId: string | null | undefined,
): string[] {
  const ids: string[] = []
  for (const cell of cellImages) {
    const id = cell.imageId ?? cell.sourceImageId ?? null
    if (id) ids.push(id)
  }
  if (backgroundImageId) ids.push(backgroundImageId)
  return ids
}

/**
 * Build the id → drawable map for renderCollage.
 * Prefers ImageBitmap; otherwise loads an HTMLImageElement from objectUrl.
 * When requiredIds is non-empty, every id must resolve or MissingExportImageError is thrown.
 */
export async function buildRenderImages(
  list: RegisteredImage[],
  requiredIds: string[] = [],
): Promise<Map<string, RenderImageSource>> {
  const byId = new Map(list.map((img) => [img.id, img]))
  const idsToLoad = requiredIds.length > 0 ? [...new Set(requiredIds)] : list.map((img) => img.id)
  const map = new Map<string, RenderImageSource>()

  await Promise.all(
    idsToLoad.map(async (id) => {
      const img = byId.get(id)
      if (!img) return
      if (img.bitmap) {
        map.set(img.id, {
          bitmap: img.bitmap,
          width: img.width,
          height: img.height,
        })
        return
      }
      try {
        const element = await loadImageElement(img.objectUrl)
        map.set(img.id, {
          element,
          width: img.width || element.naturalWidth,
          height: img.height || element.naturalHeight,
        })
      } catch {
        // Omit undrawable entries; requiredIds is checked after the batch.
      }
    }),
  )

  if (requiredIds.length > 0) {
    const missing = [...new Set(requiredIds)].filter((id) => !map.has(id))
    if (missing.length > 0) {
      throw new MissingExportImageError(missing)
    }
  }
  return map
}
