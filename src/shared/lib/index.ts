/** Shared pure helpers. */
export {
  IMAGE_FILE_MAX_BYTES,
  IMAGE_MAX_EDGE_PX,
  LAYOUT_JSON_MAX_BYTES,
  isLayoutJsonOversize,
  utf8ByteLength,
} from './boundaryLimits'
export { fitAspectRect } from './fitAspectRect'
export { ARTBOARD_LONG_EDGE, artboardScale, computeArtboardSize } from './computeArtboardSize'
export { STAGE_GAP_FILL, STAGE_WATERMARK_INK } from './stageAppearance'
export {
  DEFAULT_MIN_FRACTION,
  cellRectFromFractions,
  fractionsToCssTemplate,
  normalizeFractions,
  redistributeAdjacent,
  trackPixelSizes,
} from './trackFractions'

export { DOWNLOAD_URL_REVOKE_DELAY_MS, copyBlobToClipboard, downloadBlob } from './blobIo'
export { bitmapToPngBlob, blobFromDataUrl, canvasToBlob } from './encodeCanvas'
