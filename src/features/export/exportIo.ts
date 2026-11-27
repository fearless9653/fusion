import type { CollageStyle } from '@/entities/session'

/** Animation frames to wait after attaching the canvas so desktop browsers can paint before toBlob. */
export const CANVAS_TO_BLOB_PAINT_FRAMES = 2

/**
 * Desktop safety net: if toBlob never calls back, fall back to toDataURL.
 * Must not be used as the normal mobile path — phones often never get the callback.
 */
export const CANVAS_TO_BLOB_TIMEOUT_MS = 10_000

/** Delay before revoking the object URL so Safari/mobile can start the download. */
export const DOWNLOAD_URL_REVOKE_DELAY_MS = 2_000

export type CanvasToBlobOptions = {
  timeoutMs?: number
  paintFrames?: number
  /**
   * When true, skip HTMLCanvasElement.toBlob (known to hang on phones).
   * When omitted, auto-detected from the primary pointer (`pointer: coarse`).
   */
  immediateEncode?: boolean
}

/**
 * True when the primary pointer is coarse (typical phones). Desktop mice stay
 * on the HTMLCanvasElement.toBlob path. Landscape phones are still coarse, so
 * this is more reliable than a <640 width breakpoint.
 */
export function prefersImmediateCanvasEncode(
  media: { matchMedia?: (query: string) => MediaQueryList } | null = globalThis,
): boolean {
  const matchMedia = media?.matchMedia
  if (typeof matchMedia !== 'function') return false
  return matchMedia('(pointer: coarse)').matches
}

function waitAnimationFrames(ticks: number): Promise<void> {
  const count = Math.max(0, ticks)
  if (count === 0) return Promise.resolve()
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame !== 'function') {
      setTimeout(resolve, 0)
      return
    }
    const step = (left: number): void => {
      if (left <= 0) {
        resolve()
        return
      }
      requestAnimationFrame(() => step(left - 1))
    }
    step(count)
  })
}

/** Mount the canvas so it can paint. Must not use display:none or visibility:hidden. */
function attachPaintableCanvas(canvas: HTMLCanvasElement): () => void {
  if (canvas.isConnected || typeof document === 'undefined' || !document.body) {
    return () => {}
  }
  canvas.setAttribute('aria-hidden', 'true')
  canvas.setAttribute('data-fusion-export-canvas', '')
  canvas.style.position = 'fixed'
  canvas.style.left = '0'
  canvas.style.top = '0'
  canvas.style.width = '1px'
  canvas.style.height = '1px'
  canvas.style.opacity = '0'
  canvas.style.pointerEvents = 'none'
  canvas.style.zIndex = '-1'
  document.body.appendChild(canvas)
  return () => {
    canvas.remove()
    canvas.removeAttribute('aria-hidden')
    canvas.removeAttribute('data-fusion-export-canvas')
    canvas.removeAttribute('style')
  }
}

function nativeCanvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    if (typeof canvas.toBlob !== 'function') {
      reject(new Error('canvas.toBlob is unavailable'))
      return
    }
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('canvas.toBlob returned null'))
          return
        }
        resolve(blob)
      },
      mimeType,
      quality,
    )
  })
}

function blobFromDataUrl(dataUrl: string): Blob {
  const comma = dataUrl.indexOf(',')
  if (!dataUrl.startsWith('data:') || comma < 0) {
    throw new Error('canvas.toDataURL returned an unexpected value')
  }
  const header = dataUrl.slice(5, comma)
  const payload = dataUrl.slice(comma + 1)
  const mimeType = header.split(';')[0] || 'application/octet-stream'
  const isBase64 = /;base64/i.test(header)
  const source = isBase64
    ? Uint8Array.from(atob(payload), (c) => c.charCodeAt(0))
    : new TextEncoder().encode(decodeURIComponent(payload))
  const bytes = new Uint8Array(source.byteLength)
  bytes.set(source)
  return new Blob([bytes.buffer], { type: mimeType })
}

function canvasToBlobViaDataUrl(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number,
): Blob {
  const dataUrl = canvas.toDataURL(mimeType, quality)
  return blobFromDataUrl(dataUrl)
}

async function canvasToBlobViaOffscreen(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number,
): Promise<Blob> {
  if (typeof OffscreenCanvas !== 'function') {
    throw new Error('OffscreenCanvas is unavailable')
  }
  const offscreen = new OffscreenCanvas(canvas.width, canvas.height)
  if (typeof offscreen.convertToBlob !== 'function') {
    throw new Error('OffscreenCanvas.convertToBlob is unavailable')
  }
  const ctx = offscreen.getContext('2d')
  if (!ctx) throw new Error('OffscreenCanvas 2D context unavailable')
  ctx.drawImage(canvas, 0, 0)
  const encode: ImageEncodeOptions = { type: mimeType }
  if (quality !== undefined) encode.quality = quality
  return offscreen.convertToBlob(encode)
}

/** Phone path: never wait on HTMLCanvasElement.toBlob, which often never calls back. */
async function canvasToBlobImmediate(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number,
): Promise<Blob> {
  try {
    return await canvasToBlobViaOffscreen(canvas, mimeType, quality)
  } catch {
    return canvasToBlobViaDataUrl(canvas, mimeType, quality)
  }
}

function isToBlobFallbackError(err: unknown): boolean {
  if (!(err instanceof Error)) return false
  return (
    err.name === 'TimeoutError' ||
    err.message === 'canvas.toBlob returned null' ||
    err.message === 'canvas.toBlob is unavailable'
  )
}

async function canvasToBlobWithTimeout(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number | undefined,
  timeoutMs: number,
): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    const timer = setTimeout(() => {
      const timeout = new Error(`canvas.toBlob timed out after ${timeoutMs}ms`)
      timeout.name = 'TimeoutError'
      reject(timeout)
    }, timeoutMs)
    nativeCanvasToBlob(canvas, mimeType, quality).then(
      (blob) => {
        clearTimeout(timer)
        resolve(blob)
      },
      (err) => {
        clearTimeout(timer)
        reject(err)
      },
    )
  })
}

export async function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number,
  options?: CanvasToBlobOptions,
): Promise<Blob> {
  const immediate = options?.immediateEncode ?? prefersImmediateCanvasEncode()
  if (immediate) {
    return canvasToBlobImmediate(canvas, mimeType, quality)
  }

  const timeoutMs = options?.timeoutMs ?? CANVAS_TO_BLOB_TIMEOUT_MS
  const paintFrames = options?.paintFrames ?? CANVAS_TO_BLOB_PAINT_FRAMES
  const detach = attachPaintableCanvas(canvas)
  try {
    await waitAnimationFrames(paintFrames)
    try {
      return await canvasToBlobWithTimeout(canvas, mimeType, quality, timeoutMs)
    } catch (err) {
      if (!isToBlobFallbackError(err)) throw err
      return canvasToBlobViaDataUrl(canvas, mimeType, quality)
    }
  } finally {
    detach()
  }
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => {
    URL.revokeObjectURL(url)
  }, DOWNLOAD_URL_REVOKE_DELAY_MS)
}

/**
 * Copy image blob to clipboard; returns false when ClipboardItem is unavailable
 * (caller should fall back to download).
 */
export async function copyBlobToClipboard(blob: Blob): Promise<boolean> {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
    return false
  }
  // Prefer PNG for clipboard; convert if needed is left to caller.
  try {
    await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })])
    return true
  } catch {
    return false
  }
}

export function exportFilename(extension: 'jpg' | 'png'): string {
  const now = new Date()
  const pad = (n: number): string => String(n).padStart(2, '0')
  const stamp =
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
    `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  const unique = crypto.randomUUID().slice(0, 8)
  return `fusion-${stamp}-${unique}.${extension}`
}

/** JPEG quality for toBlob based on downloadQuality. */
export function jpegQualityFor(style: CollageStyle): number | undefined {
  if (style.downloadQuality === 'png') return undefined
  return style.downloadQuality === 'medium-jpg' ? 0.82 : 0.92
}
