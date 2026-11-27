import { afterEach, describe, expect, it, vi } from 'vitest'
import { DOWNLOAD_URL_REVOKE_DELAY_MS, canvasToBlob, downloadBlob } from './exportIo'

function makeCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = 2
  canvas.height = 2
  return canvas
}

async function blobBytes(blob: Blob): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer))
    reader.onerror = () => reject(reader.error ?? new Error('FileReader failed'))
    reader.readAsArrayBuffer(blob)
  })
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

describe('canvasToBlob', () => {
  it('uses OffscreenCanvas.convertToBlob by default and never calls HTML toBlob', async () => {
    vi.useFakeTimers()
    const canvas = makeCanvas()
    const blob = new Blob(['off'], { type: 'image/jpeg' })
    const offscreen = installOffscreenConvertToBlob(blob)
    const toBlob = vi.fn()
    canvas.toBlob = toBlob
    const toDataURL = vi.spyOn(canvas, 'toDataURL')

    const result = await canvasToBlob(canvas, 'image/jpeg', 0.92)

    expect(result).toBe(blob)
    expect(offscreen.drawImage).toHaveBeenCalledWith(canvas, 0, 0)
    expect(offscreen.convertToBlob).toHaveBeenCalledWith({ type: 'image/jpeg', quality: 0.92 })
    expect(toBlob).not.toHaveBeenCalled()
    expect(toDataURL).not.toHaveBeenCalled()
    expect(canvas.isConnected).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('falls back to toDataURL when OffscreenCanvas is unavailable, without waiting on toBlob', async () => {
    vi.useFakeTimers()
    const canvas = makeCanvas()
    canvas.toBlob = vi.fn(() => {
      // Would hang if HTMLCanvasElement.toBlob were used.
    })
    vi.spyOn(canvas, 'toDataURL').mockReturnValue('data:image/png;base64,AQID')
    vi.stubGlobal('OffscreenCanvas', undefined)

    const blob = await canvasToBlob(canvas, 'image/png')

    expect(canvas.toBlob).not.toHaveBeenCalled()
    expect(canvas.toDataURL).toHaveBeenCalledWith('image/png', undefined)
    expect(blob.type).toBe('image/png')
    expect(blob.size).toBe(3)
    expect(canvas.isConnected).toBe(false)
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

    const blob = await canvasToBlob(canvas, 'image/jpeg', 0.82)
    expect(canvas.toBlob).not.toHaveBeenCalled()
    expect(blob.type).toBe('image/jpeg')
    expect(await blobBytes(blob)).toEqual(new Uint8Array([4, 5, 6]))
  })

  it('propagates toDataURL errors when Offscreen encode is also unavailable', async () => {
    const canvas = makeCanvas()
    vi.stubGlobal('OffscreenCanvas', undefined)
    canvas.toBlob = vi.fn()
    vi.spyOn(canvas, 'toDataURL').mockImplementation(() => {
      throw new Error('toDataURL failed')
    })

    await expect(canvasToBlob(canvas, 'image/png')).rejects.toThrow('toDataURL failed')
    expect(canvas.toBlob).not.toHaveBeenCalled()
    expect(canvas.isConnected).toBe(false)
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
