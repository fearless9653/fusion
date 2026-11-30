import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ImageAddRejectedError, useImageRegistry } from './imageRegistry'

vi.mock('@/shared/workers', async () => {
  const actual = await vi.importActual<typeof import('@/shared/workers')>('@/shared/workers')
  return {
    ...actual,
    decodeImage: vi.fn(),
  }
})

import { decodeImage } from '@/shared/workers'

const decodeImageMock = decodeImage as unknown as ReturnType<typeof vi.fn>

describe('imageRegistry.addFiles', () => {
  beforeEach(() => {
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:mock-add'),
      revokeObjectURL: vi.fn(),
    })
    setActivePinia(createPinia())
    useImageRegistry().reset()
    decodeImageMock.mockReset()
  })

  it('adds successful files and collects size, dimension, and decode rejections', async () => {
    decodeImageMock.mockImplementation(async (file: File) => {
      if (file.name === 'bad.png') throw new Error('decode failed')
      if (file.name === 'huge.png') {
        return { bitmap: { close: vi.fn() }, width: 9000, height: 10 }
      }
      return { bitmap: { close: vi.fn() }, width: 16, height: 16 }
    })
    vi.stubGlobal(
      'Image',
      class {
        onload: (() => void) | null = null
        onerror: (() => void) | null = null
        set src(_url: string) {
          queueMicrotask(() => this.onerror?.())
        }
        naturalWidth = 0
        naturalHeight = 0
      },
    )

    const registry = useImageRegistry()
    const tooBig = new File([new Uint8Array(8)], 'big.png', { type: 'image/png' })
    Object.defineProperty(tooBig, 'size', { value: 50 * 1024 * 1024 })
    const result = await registry.addFiles([
      new File([new Uint8Array([1, 2, 3])], 'ok.png', { type: 'image/png' }),
      tooBig,
      new File([new Uint8Array([1])], 'huge.png', { type: 'image/png' }),
      new File([new Uint8Array([1])], 'bad.png', { type: 'image/png' }),
      new File([new Uint8Array([1])], 'notes.txt', { type: 'text/plain' }),
    ])

    expect(result.added).toHaveLength(1)
    expect(result.added[0]?.name).toBe('ok.png')
    expect(result.rejected.map((err) => err.reason)).toEqual([
      'file_size',
      'dimensions',
      'undecodable',
    ])
    expect(result.rejected.every((err) => err instanceof ImageAddRejectedError)).toBe(true)
  })

  it('decodes a phone photo with an empty MIME type', async () => {
    decodeImageMock.mockResolvedValue({ bitmap: { close: vi.fn() }, width: 8, height: 8 })
    const registry = useImageRegistry()
    const file = new File([new Uint8Array([1, 2, 3])], 'IMG_0001.JPG', { type: '' })
    const result = await registry.addFiles([file])
    expect(result.added).toHaveLength(1)
    expect(result.rejected).toEqual([])
    expect(decodeImageMock).toHaveBeenCalled()
  })
})
