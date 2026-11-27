import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  CANVAS_TO_BLOB_PAINT_FRAMES,
  CANVAS_TO_BLOB_TIMEOUT_MS,
  DOWNLOAD_URL_REVOKE_DELAY_MS,
  canvasToBlob,
  downloadBlob,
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

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.querySelectorAll('[data-fusion-export-canvas]').forEach((el) => el.remove())
})

describe('canvasToBlob', () => {
  it('attaches a paintable canvas, waits two animation frames, then calls toBlob and detaches', async () => {
    const canvas = makeCanvas()
    const raf = installQueuedRaf()
    const blob = new Blob(['ok'], { type: 'image/png' })
    const toBlob = vi.fn((cb: BlobCallback) => {
      cb(blob)
    })
    canvas.toBlob = toBlob
    const toDataURL = vi.spyOn(canvas, 'toDataURL')

    const pending = canvasToBlob(canvas, 'image/png')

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

    const pending = canvasToBlob(canvas, 'image/jpeg', 0.92)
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

    const pending = canvasToBlob(canvas, 'image/png')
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

    const pending = canvasToBlob(canvas, 'image/png', undefined, { timeoutMs: 250 })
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

    const pending = canvasToBlob(canvas, 'image/jpeg', 0.82)
    raf.flush(CANVAS_TO_BLOB_PAINT_FRAMES)
    const blob = await pending
    expect(blob.type).toBe('image/jpeg')
    expect(await blobBytes(blob)).toEqual(new Uint8Array([4, 5, 6]))
  })

  it('uses the default toBlob timeout constant', () => {
    expect(CANVAS_TO_BLOB_TIMEOUT_MS).toBe(10_000)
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
