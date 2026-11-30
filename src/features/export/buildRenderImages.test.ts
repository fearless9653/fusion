import { describe, expect, it, vi } from 'vitest'
import {
  MissingExportImageError,
  buildRenderImages,
  requiredExportImageIds,
} from './buildRenderImages'
import type { RegisteredImage } from '@/features/images'

vi.mock('./loadImageElement', () => ({
  loadImageElement: vi.fn(async (url: string) => {
    if (url.includes('fail')) throw new Error('load failed')
    return { naturalWidth: 8, naturalHeight: 8 } as HTMLImageElement
  }),
}))

function entry(partial: Partial<RegisteredImage> & Pick<RegisteredImage, 'id'>): RegisteredImage {
  return {
    name: partial.name ?? partial.id,
    objectUrl: partial.objectUrl ?? 'blob:ok',
    bitmap: partial.bitmap ?? null,
    width: partial.width ?? 8,
    height: partial.height ?? 8,
    mimeType: 'image/png',
    derivedFromId: null,
    bakeTransform: null,
    ...partial,
  }
}

describe('requiredExportImageIds', () => {
  it('collects assigned cell display ids and the background', () => {
    expect(
      requiredExportImageIds(
        [
          { imageId: 'a', sourceImageId: 'a' },
          { imageId: null, sourceImageId: 'b' },
          { imageId: null, sourceImageId: null },
        ],
        'bg',
      ),
    ).toEqual(['a', 'b', 'bg'])
  })
})

describe('buildRenderImages', () => {
  it('prefers bitmaps and throws when a required id cannot be drawn', async () => {
    const bitmap = { width: 4, height: 4, close: vi.fn() } as unknown as ImageBitmap
    const list = [
      entry({ id: 'ok', bitmap, width: 4, height: 4 }),
      entry({ id: 'missing-file', objectUrl: 'blob:fail' }),
    ]
    const map = await buildRenderImages(list, ['ok'])
    expect(map.get('ok')?.width).toBe(4)

    await expect(buildRenderImages(list, ['ok', 'missing-file'])).rejects.toBeInstanceOf(
      MissingExportImageError,
    )
    await expect(buildRenderImages(list, ['absent'])).rejects.toMatchObject({
      name: 'MissingExportImageError',
      missingIds: ['absent'],
    })
  })
})
