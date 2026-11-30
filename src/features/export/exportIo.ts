import type { CollageStyle } from '@/entities/session'

export { canvasToBlob } from '@/shared/lib/encodeCanvas'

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
