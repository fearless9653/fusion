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
 * Hidden file input + per-cell drop: assign picked or dropped images
 * starting at a cell, filling empty cells forward.
 */
export function useCellFileAssign(
  collage: ReturnType<typeof useCollageStore>,
  registry: ReturnType<typeof useImageRegistry>,
  cellFileInput: Ref<HTMLInputElement | null>,
) {
  const pendingCellUploadIndex = ref<number | null>(null)

  function openCellPicker(index: number): void {
    pendingCellUploadIndex.value = index
    cellFileInput.value?.click()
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
    if (start === null) return
    await assignFromFiles(files, start)
    // Re-assert selection after OS file dialog (dismiss click may have cleared it).
    collage.selectCell(start)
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
  }
}
