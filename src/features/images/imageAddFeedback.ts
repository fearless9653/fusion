import { showToastKey } from '@/shared/ui'
import type { ImageAddRejectedError } from './imageRegistry'

/** Show one toast covering the rejection reasons in a batch add. */
export function toastImageAddRejections(rejected: ImageAddRejectedError[]): void {
  if (rejected.length === 0) return
  const tooLarge = rejected.some((err) => err.reason === 'file_size' || err.reason === 'dimensions')
  const undecodable = rejected.some((err) => err.reason === 'undecodable')
  if (tooLarge && undecodable) {
    showToastKey('collage.imageAddFailed', 'error')
    return
  }
  if (tooLarge) {
    showToastKey('collage.imageTooLarge', 'error')
    return
  }
  showToastKey('collage.imageUndecodable', 'error')
}
