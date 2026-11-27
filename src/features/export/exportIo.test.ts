import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  CANVAS_TO_BLOB_PAINT_FRAMES,
  CANVAS_TO_BLOB_TIMEOUT_MS,
  DOWNLOAD_URL_REVOKE_DELAY_MS,
  canvasToBlob,
  downloadBlob,
  prefersImmediateCanvasEncode,
} from './exportIo'

function installQueuedRaf() {
  const queue: FrameRequestCallback[] = []
  const raf = vi.fn((cb: FrameRequestCallback) => {
    queue.push(cb)
    return queue.length
  })
  vi.stubGlobal('requestAnimationFrame', raf)
  return {
    raf,
    flush(frames = 1): void {
      for (let i = 0; i < frames; i++) {
        const batch = queue.splice(0, queue.length)
        for (const cb of batch) cb(performance.now())
      }
    },
    pending(): number {
      return queue.length
    },
  }
}

function makeCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = 2
  canvas.height = 2
  return canvas
}

async function afterFrames(raf: ReturnType<typeof installQueuedRaf>, frames = 1): Promise<void> {
  raf.flush(frames)
  // toBlob runs on the microtask after waitAnimationFrames resolves
  await Promise.resolve()
}

async function blobBytes(blob: Blob): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer))
    reader.onerror = () => reject(reader.error ?? new Error('FileReader failed'))
    reader.readAsArrayBuffer(blob)
  })
}

/** Force the desktop HTMLCanvasElement.toBlob path in tests. */
const desktop: { immediateEncode: false } = { immediateEncode: false }

function stubMatchMedia(coarse: boolean): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(pointer: coarse)' ? coarse : false,
    media: query,
    onchange: null,
    addListener(): void {},
    removeListener(): void {},
    addEventListener(): void {},
    removeEventListener(): void {},
    dispatchEvent(): boolean {
      return false
    },
  }))
}

function installOffscreenConvertToBlob(blob: Blob) {
  const convertToBlob = vi.fn(async (options?: ImageEncodeOptions) => {
    void options
    return blob
  })
  const drawImage = vi.fn()
  class MockOffscreenCanvas {
    width: number
    height: number
    convertToBlob = convertToBlob
    constructor(width: number, height: number) {
      this.width = width
      this.height = height
    }
    getContext(): { drawImage: typeof drawImage } {
      return { drawImage }
    }
  }
  vi.stubGlobal('OffscreenCanvas', MockOffscreenCanvas)
  return { convertToBlob, drawImage }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.querySelectorAll('[data-fusion-export-canvas]').forEach((el) => el.remove())
})

describe('prefersImmediateCanvasEncode', () => {
  it('is true only when the primary pointer is coarse', () => {
    stubMatchMedia(true)
    expect(prefersImmediateCanvasEncode()).toBe(true)
    stubMatchMedia(false)
    expect(prefersImmediateCanvasEncode()).toBe(false)
  })

  it('is false when matchMedia is unavailable', () => {
    expect(prefersImmediateCanvasEncode({} as Window)).toBe(false)
  })
})

describe('canvasToBlob (desktop)', () => {
  it('attaches a paintable canvas, waits two animation frames, then calls toBlob and detaches', async () => {
    const canvas = makeCanvas()
    const raf = installQueuedRaf()
    const blob = new Blob(['ok'], { type: 'image/png' })
    const toBlob = vi.fn((cb: BlobCallback) => {
      cb(blob)
    })
    canvas.toBlob = toBlob
    const toDataURL = vi.spyOn(canvas, 'toDataURL')

    const pending = canvasToBlob(canvas, 'image/png', undefined, desktop)

    expect(canvas.isConnected).toBe(true)
    expect(canvas.getAttribute('aria-hidden')).toBe('true')
    expect(canvas.style.display).not.toBe('none')
    expect(canvas.style.visibility).not.toBe('hidden')
    expect(canvas.style.opacity).toBe('0')
    expect(canvas.style.pointerEvents).toBe('none')
    expect(canvas.style.width).toBe('1px')
    expect(canvas.style.position).toBe('fixed')
    expect(toBlob).not.toHaveBeenCalled()

    raf.flush(1)
    await Promise.resolve()
    expect(toBlob).not.toHaveBeenCalled()
    await afterFrames(raf, 1)
    expect(toBlob).toHaveBeenCalledTimes(1)
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/png', undefined)

    await expect(pending).resolves.toBe(blob)
    expect(canvas.isConnected).toBe(false)
    expect(toDataURL).not.toHaveBeenCalled()
    expect(CANVAS_TO_BLOB_PAINT_FRAMES).toBe(2)
  })

  it('passes mime type and quality through to toBlob', async () => {
    const canvas = makeCanvas()
    const raf = installQueuedRaf()
    const blob = new Blob(['jpg'], { type: 'image/jpeg' })
    canvas.toBlob = vi.fn((cb: BlobCallback) => {
      cb(blob)
    })

    const pending = canvasToBlob(canvas, 'image/jpeg', 0.92, desktop)
    raf.flush(CANVAS_TO_BLOB_PAINT_FRAMES)
    await expect(pending).resolves.toBe(blob)
    expect(canvas.toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', 0.92)
  })

  it('detaches the canvas when toBlob fails and the data URL fallback also throws', async () => {
    const canvas = makeCanvas()
    const raf = installQueuedRaf()
    canvas.toBlob = vi.fn((cb: BlobCallback) => {
      cb(null)
    })
    vi.spyOn(canvas, 'toDataURL').mockImplementation(() => {
      throw new Error('toDataURL failed')
    })

    const pending = canvasToBlob(canvas, 'image/png', undefined, desktop)
    raf.flush(CANVAS_TO_BLOB_PAINT_FRAMES)
    await expect(pending).rejects.toThrow('toDataURL failed')
    expect(canvas.isConnected).toBe(false)
  })

  it('falls back to toDataURL when toBlob never calls back', async () => {
    vi.useFakeTimers()
    const canvas = makeCanvas()
    const raf = installQueuedRaf()
    canvas.toBlob = vi.fn(() => {
      // Hang: never invoke the callback.
    })
    vi.spyOn(canvas, 'toDataURL').mockReturnValue('data:image/png;base64,AQID')

    const pending = canvasToBlob(canvas, 'image/png', undefined, { ...desktop, timeoutMs: 250 })
    await afterFrames(raf, CANVAS_TO_BLOB_PAINT_FRAMES)
    expect(canvas.toBlob).toHaveBeenCalled()
    expect(canvas.toDataURL).not.toHaveBeenCalled()

    const settled = pending.then((blob) => blob)
    await vi.advanceTimersByTimeAsync(250)
    const blob = await settled
    expect(canvas.toDataURL).toHaveBeenCalledWith('image/png', undefined)
    expect(blob.type).toBe('image/png')
    // Avoid FileReader under fake timers — onload would never fire.
    expect(blob.size).toBe(3)
    expect(canvas.isConnected).toBe(false)
  })

  it('falls back to toDataURL when toBlob returns null', async () => {
    const canvas = makeCanvas()
    const raf = installQueuedRaf()
    canvas.toBlob = vi.fn((cb: BlobCallback) => {
      cb(null)
    })
    vi.spyOn(canvas, 'toDataURL').mockReturnValue('data:image/jpeg;base64,BAUG')

    const pending = canvasToBlob(canvas, 'image/jpeg', 0.82, desktop)
    raf.flush(CANVAS_TO_BLOB_PAINT_FRAMES)
    const blob = await pending
    expect(blob.type).toBe('image/jpeg')
    expect(await blobBytes(blob)).toEqual(new Uint8Array([4, 5, 6]))
  })

  it('uses the default toBlob timeout constant', () => {
    expect(CANVAS_TO_BLOB_TIMEOUT_MS).toBe(10_000)
  })
})

describe('canvasToBlob (mobile immediate encode)', () => {
  it('uses OffscreenCanvas.convertToBlob and does not call HTML toBlob or wait for rAF', async () => {
    const canvas = makeCanvas()
    const raf = installQueuedRaf()
    const blob = new Blob(['off'], { type: 'image/jpeg' })
    const offscreen = installOffscreenConvertToBlob(blob)
    const toBlob = vi.fn()
    canvas.toBlob = toBlob
    const toDataURL = vi.spyOn(canvas, 'toDataURL')

    const result = await canvasToBlob(canvas, 'image/jpeg', 0.92, { immediateEncode: true })

    expect(result).toBe(blob)
    expect(offscreen.drawImage).toHaveBeenCalledWith(canvas, 0, 0)
    expect(offscreen.convertToBlob).toHaveBeenCalledWith({ type: 'image/jpeg', quality: 0.92 })
    expect(toBlob).not.toHaveBeenCalled()
    expect(toDataURL).not.toHaveBeenCalled()
    expect(raf.raf).not.toHaveBeenCalled()
    expect(canvas.isConnected).toBe(false)
  })

  it('falls back to toDataURL when convertToBlob is unavailable, without waiting for toBlob', async () => {
    vi.useFakeTimers()
    const canvas = makeCanvas()
    canvas.toBlob = vi.fn(() => {
      // Would hang if the desktop path were used.
    })
    vi.spyOn(canvas, 'toDataURL').mockReturnValue('data:image/png;base64,AQID')
    vi.stubGlobal('OffscreenCanvas', undefined)

    const pending = canvasToBlob(canvas, 'image/png', undefined, { immediateEncode: true })
    const blob = await pending

    expect(canvas.toBlob).not.toHaveBeenCalled()
    expect(canvas.toDataURL).toHaveBeenCalledWith('image/png', undefined)
    expect(blob.type).toBe('image/png')
    expect(blob.size).toBe(3)
    expect(canvas.isConnected).toBe(false)
    // Must not have scheduled the 10s desktop toBlob timeout.
    expect(vi.getTimerCount()).toBe(0)
  })

  it('falls back to toDataURL when convertToBlob fails', async () => {
    const canvas = makeCanvas()
    const convertToBlob = vi.fn(async () => {
      throw new Error('convertToBlob failed')
    })
    class MockOffscreenCanvas {
      width: number
      height: number
      convertToBlob = convertToBlob
      constructor(width: number, height: number) {
        this.width = width
        this.height = height
      }
      getContext(): { drawImage: ReturnType<typeof vi.fn> } {
        return { drawImage: vi.fn() }
      }
    }
    vi.stubGlobal('OffscreenCanvas', MockOffscreenCanvas)
    canvas.toBlob = vi.fn()
    vi.spyOn(canvas, 'toDataURL').mockReturnValue('data:image/jpeg;base64,BAUG')

    const blob = await canvasToBlob(canvas, 'image/jpeg', 0.82, { immediateEncode: true })
    expect(canvas.toBlob).not.toHaveBeenCalled()
    expect(blob.type).toBe('image/jpeg')
    expect(await blobBytes(blob)).toEqual(new Uint8Array([4, 5, 6]))
  })

  it('auto-selects the immediate path when the primary pointer is coarse', async () => {
    stubMatchMedia(true)
    const canvas = makeCanvas()
    canvas.toBlob = vi.fn()
    vi.spyOn(canvas, 'toDataURL').mockReturnValue('data:image/png;base64,AQID')
    vi.stubGlobal('OffscreenCanvas', undefined)

    const blob = await canvasToBlob(canvas, 'image/png')
    expect(canvas.toBlob).not.toHaveBeenCalled()
    expect(blob.size).toBe(3)
  })
})

describe('downloadBlob', () => {
  it('clicks a download link and delays revoking the object URL', async () => {
    vi.useFakeTimers()
    const url = 'blob:https://example.test/fusion-download'
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue(url)
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const blob = new Blob(['img'], { type: 'image/png' })

    downloadBlob(blob, 'fusion-test.png')

    expect(create).toHaveBeenCalledWith(blob)
    expect(click).toHaveBeenCalledTimes(1)
    const clicked = click.mock.instances[0] as HTMLAnchorElement
    expect(clicked.download).toBe('fusion-test.png')
    expect(clicked.href).toBe(url)
    expect(clicked.isConnected).toBe(false)
    expect(revoke).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(DOWNLOAD_URL_REVOKE_DELAY_MS - 1)
    expect(revoke).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(revoke).toHaveBeenCalledTimes(1)
    expect(revoke).toHaveBeenCalledWith(url)
    expect(DOWNLOAD_URL_REVOKE_DELAY_MS).toBe(2_000)
  })
})
