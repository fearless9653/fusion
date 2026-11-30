import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getTemplate } from '@/entities/layout'
import { setOrientationBakeCoalesceMsForTests, useCollageStore } from './collageStore'
import { useImageRegistry } from '@/features/images'

function seed(id: string): void {
  const registry = useImageRegistry()
  const next = new Map(registry.images)
  next.set(id, {
    id,
    name: id + '.png',
    objectUrl: 'blob:' + id,
    bitmap: null,
    width: 16,
    height: 16,
    mimeType: 'image/png',
    derivedFromId: null,
    bakeTransform: null,
  })
  registry.images = next
}

describe('collageStore image recycling', () => {
  beforeEach(() => {
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:mock'),
      revokeObjectURL: vi.fn(),
    })
    setActivePinia(createPinia())
    setOrientationBakeCoalesceMsForTests(0)
    useCollageStore().resetSession()
    useImageRegistry().reset()
  })

  afterEach(() => {
    setOrientationBakeCoalesceMsForTests(null)
  })

  it('releases originals that no cell or background references', async () => {
    const store = useCollageStore()
    const registry = useImageRegistry()
    store.setLayout(getTemplate('tpl_split_h')!)
    seed('img_a')
    seed('img_b')
    store.assignImage(0, 'img_a')
    store.assignImage(1, 'img_b')
    await Promise.resolve()
    expect(registry.get('img_a')).toBeTruthy()
    expect(registry.get('img_b')).toBeTruthy()
    store.clearCellImage(0)
    await Promise.resolve()
    expect(registry.get('img_a')).toBeUndefined()
    expect(registry.get('img_b')).toBeTruthy()
    store.clearAllCellImages()
    await Promise.resolve()
    expect(registry.get('img_b')).toBeUndefined()
  })
})
