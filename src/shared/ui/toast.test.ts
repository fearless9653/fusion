import { afterEach, describe, expect, it, vi } from 'vitest'
import { dismissToast, setToastTranslator, showToast, showToastKey, useToastState } from './toast'

describe('toast', () => {
  afterEach(() => {
    dismissToast()
    vi.useRealTimers()
  })

  it('shows and auto-dismisses', () => {
    vi.useFakeTimers()
    const { toast } = useToastState()
    showToast('hello', 'success', 1000)
    expect(toast.value?.message).toBe('hello')
    expect(toast.value?.kind).toBe('success')
    vi.advanceTimersByTime(1000)
    expect(toast.value).toBeNull()
  })
})

describe('showToastKey', () => {
  it('translates a key then shows the message', () => {
    setToastTranslator((key) => (key === 'collage.stylePersistFailed' ? 'saved? no' : key))
    showToastKey('collage.stylePersistFailed', 'error')
    expect(useToastState().toast.value?.message).toBe('saved? no')
    expect(useToastState().toast.value?.kind).toBe('error')
    setToastTranslator((key) => key)
  })
})
