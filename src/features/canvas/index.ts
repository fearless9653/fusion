export {
  useCollageStore,
  ORIENTATION_BAKE_COALESCE_MS,
  setOrientationBakeCoalesceMsForTests,
  STYLE_PERSIST_DEBOUNCE_MS,
  setStylePersistDebounceMsForTests,
} from './collageStore'

export {
  STYLE_STORAGE_KEY,
  STYLE_BG_MARKER,
  styleForStorage,
  parsePersistedStyle,
  readPersistedStyle,
  writePersistedStyleJson,
  clearPersistedStyleJson,
  persistFullStyle,
  clearPersistedStyleAndBackground,
  loadPersistedBackgroundBlob,
} from './stylePersistence'

export {
  STYLE_BG_IDB_KEY,
  putStyleBackgroundBlob,
  getStyleBackgroundBlob,
  deleteStyleBackgroundBlob,
  resetStyleBackgroundIdbForTests,
} from './styleBackgroundIdb'
export {
  SELECTED_LAYOUT_KEY,
  readSelectedLayoutId,
  writeSelectedLayoutId,
  resolvePersistedLayout,
} from './layoutSelectionStorage'

export { default as CollageCanvas } from './components/CollageCanvas.vue'
export { default as LayoutPicker } from './components/LayoutPicker.vue'
export { default as StylePanel } from './components/StylePanel.vue'
