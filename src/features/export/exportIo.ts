import type { CollageStyle } from '@/entities/session'

/** Delay before revoking the object URL so Safari/mobile can start the download. */
export const DOWNLOAD_URL_REVOKE_DELAY_MS = 2_000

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
  // Copy pixels — the source already has a 2D context, so transferControlToOffscreen cannot be used.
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

/**
 * Encode a drawn canvas to a Blob.
 * Never uses HTMLCanvasElement.toBlob (known to hang ~10s on some phones).
 * Prefers OffscreenCanvas.convertToBlob; falls back immediately to toDataURL.
 */
export async function canvasToBlob(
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
