import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getTemplate } from '@/entities/layout'
import { useCollageStore } from '@/features/canvas'
import { useImageRegistry } from '@/features/images'
import { hasInMemorySessionPhotos } from './sessionPhotos'

describe('hasInMemorySessionPhotos', () => {
  beforeEach(() => {
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:mock'),
      revokeObjectURL: vi.fn(),
    })
    setActivePinia(createPinia())
    useCollageStore().resetSession()
    useImageRegistry().reset()
  })

  it('is false for an empty session and true once a cell or registry image exists', () => {
    const store = useCollageStore()
    const registry = useImageRegistry()
    store.setLayout(getTemplate('tpl_single')!)
    expect(hasInMemorySessionPhotos()).toBe(false)
    store.assignImage(0, 'img_a')
    expect(hasInMemorySessionPhotos()).toBe(true)
    store.clearCellImage(0)
    expect(hasInMemorySessionPhotos()).toBe(false)

    const next = new Map(registry.images)
    next.set('loose', {
      id: 'loose',
      name: 'loose.png',
      objectUrl: 'blob:loose',
      bitmap: null,
      width: 1,
      height: 1,
      mimeType: 'image/png',
      derivedFromId: null,
      bakeTransform: null,
    })
    registry.images = next
    expect(hasInMemorySessionPhotos()).toBe(true)
  })
})
