/**
 * Message contract between the main thread and imageBake.worker.
 * Keep this module free of Worker globals so Vitest can import it in Node.
 *
 * The worker draws orientation off the main thread and transfers an ImageBitmap.
 * PNG encoding happens on the main thread via canvas.toDataURL (same path as export).
 */

export type ImageBakeRotation = 0 | 90 | 180 | 270

export type ImageBakeRequest = {
  type: 'bake'
  id: string
  /** Source pixel size (before orientation). */
  width: number
  height: number
  rotation: ImageBakeRotation
  flipX: boolean
  flipY: boolean
  /** Prefer transferred ImageBitmap (clone); else buffer + mimeType. */
  bitmap?: ImageBitmap
  buffer?: ArrayBuffer
  mimeType?: string
}

export type ImageBakeSuccess = {
  type: 'baked'
  id: string
  /** Transferable baked ImageBitmap; caller encodes on the main thread. */
  bitmap: ImageBitmap
  width: number
  height: number
}

export type ImageBakeError = {
  type: 'error'
  id?: string
  message: string
}

export type ImageBakeReady = {
  type: 'ready'
}

export type ImageBakeResponse = ImageBakeReady | ImageBakeSuccess | ImageBakeError

function isBakeBitmap(value: unknown): value is ImageBitmap {
  if (typeof ImageBitmap !== 'undefined' && value instanceof ImageBitmap) return true
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { width?: unknown }).width === 'number' &&
    typeof (value as { height?: unknown }).height === 'number'
  )
}

export function isImageBakeRequest(data: unknown): data is ImageBakeRequest {
  if (!data || typeof data !== 'object') return false
  const msg = data as Record<string, unknown>
  if (msg.type !== 'bake' || typeof msg.id !== 'string') return false
  if (typeof msg.width !== 'number' || typeof msg.height !== 'number') return false
  if (typeof msg.rotation !== 'number' || typeof msg.flipX !== 'boolean') return false
  if (typeof msg.flipY !== 'boolean') return false
  const hasBitmap = isBakeBitmap(msg.bitmap)
  const hasBuffer = msg.buffer instanceof ArrayBuffer
  return hasBitmap || hasBuffer
}

export function isImageBakeResponse(data: unknown): data is ImageBakeResponse {
  if (!data || typeof data !== 'object') return false
  const msg = data as Record<string, unknown>
  if (msg.type === 'ready') return true
  if (msg.type === 'error' && typeof msg.message === 'string') return true
  if (
    msg.type === 'baked' &&
    typeof msg.id === 'string' &&
    typeof msg.width === 'number' &&
    typeof msg.height === 'number' &&
    isBakeBitmap(msg.bitmap)
  ) {
    return true
  }
  return false
}
