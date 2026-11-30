/**
 * Encode a drawn HTML canvas to a Blob.
 * Uses synchronous canvas.toDataURL so mobile browsers cannot defer the
 * callback until a later touch / ~10s paint flush (unlike toBlob / convertToBlob).
 * Used by export download and by orientation bake (preview blob).
 */

export function blobFromDataUrl(dataUrl: string): Blob {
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

/** Kept async so existing callers can still await it. */
export async function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number,
): Promise<Blob> {
  const dataUrl = canvas.toDataURL(mimeType, quality)
  return blobFromDataUrl(dataUrl)
}

/** Draw a bitmap onto an HTML canvas and encode with the same sync path as export. */
export async function bitmapToPngBlob(bitmap: ImageBitmap): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D context unavailable for bitmap encode')
  ctx.drawImage(bitmap, 0, 0)
  return canvasToBlob(canvas, 'image/png')
}
