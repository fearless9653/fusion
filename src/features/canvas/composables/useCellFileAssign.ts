import { ref, type Ref } from 'vue'
import { useCollageStore } from '../collageStore'
import {
  assignImagesFromIndex,
  imageFilesFromList,
  isFileDrag,
  toastImageAddRejections,
  useImageRegistry,
} from '@/features/images'

/**
 * After the OS file dialog closes, a leftover click can land on the workspace.
 * Ignore selection-clearing from that leftover event only.
 */
export const FILE_PICKER_DISMISS_GUARD_MS = 100

/**
 * Hidden file input + per-cell drop: assign picked or dropped images
 * starting at a cell, filling empty cells forward.
 */
export function useCellFileAssign(
  collage: ReturnType<typeof useCollageStore>,
  registry: ReturnType<typeof useImageRegistry>,
  cellFileInput: Ref<HTMLInputElement | null>,
) {
  const pendingCellUploadIndex = ref<number | null>(null)
  let dismissGuardUntil = 0

  function armFilePickerDismissGuard(): void {
    dismissGuardUntil = Date.now() + FILE_PICKER_DISMISS_GUARD_MS
  }

  function isFilePickerDismissGuardActive(): boolean {
    return Date.now() < dismissGuardUntil
  }

  function openCellPicker(index: number): void {
    pendingCellUploadIndex.value = index
    const input = cellFileInput.value
    input?.click()
    // click() returns after the dialog closes; blur and guard the leftover click.
    input?.blur()
    armFilePickerDismissGuard()
  }

  async function assignFromFiles(files: File[], start: number): Promise<void> {
    if (!files.length || !collage.layout) return
    const { added, rejected } = await registry.addFiles(files)
    toastImageAddRejections(rejected)
    assignImagesFromIndex(
      collage.cellImages,
      added.map((img) => img.id),
      start,
      (i, id) => collage.assignImage(i, id),
    )
  }

  async function onCellFilesSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement
    const start = pendingCellUploadIndex.value
    pendingCellUploadIndex.value = null
    const files = imageFilesFromList(input.files)
    input.value = ''
    input.blur()
    armFilePickerDismissGuard()
    if (start === null) return
    // Restore selection now, before decode. Doing this after addFiles
    // would overwrite a later click on empty workspace.
    collage.selectCell(start)
    await assignFromFiles(files, start)
  }

  function onCellDragOver(event: DragEvent): void {
    if (!isFileDrag(event.dataTransfer)) return
    event.preventDefault()
    event.stopPropagation()
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
  }

  async function onCellDrop(event: DragEvent, index: number): Promise<void> {
    if (!isFileDrag(event.dataTransfer)) return
    event.preventDefault()
    event.stopPropagation()
    collage.selectCell(index)
    await assignFromFiles(imageFilesFromList(event.dataTransfer?.files), index)
  }

  return {
    openCellPicker,
    onCellFilesSelected,
    onCellDragOver,
    onCellDrop,
    isFilePickerDismissGuardActive,
  }
}
