import type { CollageStyle } from '@/entities/session'

export { canvasToBlob } from '@/shared/lib/encodeCanvas'

/** Delay before revoking the object URL so Safari/mobile can start the download. */
export const DOWNLOAD_URL_REVOKE_DELAY_MS = 2_000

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

/** JPEG quality for toDataURL / encode based on downloadQuality. */
export function jpegQualityFor(style: CollageStyle): number | undefined {
  if (style.downloadQuality === 'png') return undefined
  return style.downloadQuality === 'medium-jpg' ? 0.82 : 0.92
}
