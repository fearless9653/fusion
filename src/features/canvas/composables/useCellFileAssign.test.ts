import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { getTemplate } from '@/entities/layout'
import { useCollageStore } from '../collageStore'
import { FILE_PICKER_DISMISS_GUARD_MS, useCellFileAssign } from './useCellFileAssign'

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

describe('useCellFileAssign', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.useRealTimers()
    document.body.replaceChildren()
  })

  function setup(addFiles: ReturnType<typeof vi.fn>) {
    const collage = useCollageStore()
    collage.setLayout(getTemplate('tpl_split_h')!)
    const input = document.createElement('input')
    input.type = 'file'
    document.body.appendChild(input)
    vi.spyOn(input, 'click').mockImplementation(() => undefined)
    const assign = useCellFileAssign(
      collage,
      { addFiles } as unknown as Parameters<typeof useCellFileAssign>[1],
      ref(input),
    )
    return { collage, input, assign, addFiles }
  }

  function changeEvent(input: HTMLInputElement, files: File[]): Event {
    Object.defineProperty(input, 'files', { configurable: true, value: files })
    const event = new Event('change')
    Object.defineProperty(event, 'target', { value: input })
    return event
  }

  it('restores the start cell before decode, then keeps a workspace deselect after addFiles', async () => {
    const pending = deferred<{ added: { id: string }[]; rejected: never[] }>()
    const { collage, input, assign, addFiles } = setup(vi.fn(() => pending.promise))
    assign.openCellPicker(0)
    collage.selectCell(null)

    const done = assign.onCellFilesSelected(
      changeEvent(input, [new File([new Uint8Array([1])], 'a.png', { type: 'image/png' })]),
    )
    expect(addFiles).toHaveBeenCalledOnce()
    expect(collage.selectedCellIndex).toBe(0)

    collage.selectCell(null)
    pending.resolve({ added: [{ id: 'img_a' }], rejected: [] })
    await done

    expect(collage.selectedCellIndex).toBeNull()
    expect(collage.cellImages[0]?.imageId).toBe('img_a')
  })

  it('blurs the hidden file input when the picker closes and after files are chosen', async () => {
    const { input, assign } = setup(vi.fn(async () => ({ added: [], rejected: [] })))
    const blur = vi.spyOn(input, 'blur')
    assign.openCellPicker(1)
    expect(blur).toHaveBeenCalled()
    blur.mockClear()

    await assign.onCellFilesSelected(
      changeEvent(input, [new File([new Uint8Array([1])], 'a.png', { type: 'image/png' })]),
    )
    expect(blur).toHaveBeenCalled()
    expect(input.value).toBe('')
  })

  it('guards leftover workspace clicks only for a short window after the picker closes', () => {
    vi.useFakeTimers()
    const { assign } = setup(vi.fn())
    expect(assign.isFilePickerDismissGuardActive()).toBe(false)
    assign.openCellPicker(0)
    expect(assign.isFilePickerDismissGuardActive()).toBe(true)
    vi.advanceTimersByTime(FILE_PICKER_DISMISS_GUARD_MS - 1)
    expect(assign.isFilePickerDismissGuardActive()).toBe(true)
    vi.advanceTimersByTime(1)
    expect(assign.isFilePickerDismissGuardActive()).toBe(false)
  })
})
