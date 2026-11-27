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

/** Offscreen convertToBlob that never resolves — must not be awaited by the default path. */
function installHangingConvertToBlob() {
  const convertToBlob = vi.fn(() => new Promise<Blob>(() => {}))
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
  return { convertToBlob }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.querySelectorAll('[data-fusion-export-canvas]').forEach((el) => el.remove())
})

describe('canvasToBlob', () => {
  it('encodes PNG via toDataURL and does not call HTML toBlob or convertToBlob', async () => {
    vi.useFakeTimers()
    const canvas = makeCanvas()
    const hanging = installHangingConvertToBlob()
    canvas.toBlob = vi.fn()
    vi.spyOn(canvas, 'toDataURL').mockReturnValue('data:image/png;base64,AQID')

    const blob = await canvasToBlob(canvas, 'image/png')

    expect(canvas.toDataURL).toHaveBeenCalledWith('image/png', undefined)
    expect(canvas.toBlob).not.toHaveBeenCalled()
    expect(hanging.convertToBlob).not.toHaveBeenCalled()
    expect(blob.type).toBe('image/png')
    expect(blob.size).toBe(3)
    expect(canvas.isConnected).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('passes JPEG mime type and quality through to toDataURL', async () => {
    const canvas = makeCanvas()
    const hanging = installHangingConvertToBlob()
    canvas.toBlob = vi.fn()
    vi.spyOn(canvas, 'toDataURL').mockReturnValue('data:image/jpeg;base64,BAUG')

    const blob = await canvasToBlob(canvas, 'image/jpeg', 0.92)

    expect(canvas.toDataURL).toHaveBeenCalledWith('image/jpeg', 0.92)
    expect(canvas.toBlob).not.toHaveBeenCalled()
    expect(hanging.convertToBlob).not.toHaveBeenCalled()
    expect(blob.type).toBe('image/jpeg')
    expect(await blobBytes(blob)).toEqual(new Uint8Array([4, 5, 6]))
  })

  it('passes medium JPEG quality through to toDataURL', async () => {
    const canvas = makeCanvas()
    vi.spyOn(canvas, 'toDataURL').mockReturnValue('data:image/jpeg;base64,AQID')

    const blob = await canvasToBlob(canvas, 'image/jpeg', 0.82)
    expect(canvas.toDataURL).toHaveBeenCalledWith('image/jpeg', 0.82)
    expect(blob.type).toBe('image/jpeg')
    expect(blob.size).toBe(3)
  })

  it('propagates toDataURL errors', async () => {
    const canvas = makeCanvas()
    canvas.toBlob = vi.fn()
    vi.spyOn(canvas, 'toDataURL').mockImplementation(() => {
      throw new Error('toDataURL failed')
    })

    await expect(canvasToBlob(canvas, 'image/png')).rejects.toThrow('toDataURL failed')
    expect(canvas.toBlob).not.toHaveBeenCalled()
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
