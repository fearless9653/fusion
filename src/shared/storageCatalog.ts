/**
 * Inventory of `fusion:*` localStorage keys and persisted schemaVersion values.
 *
 * Owning modules remain the source of the string constants. This file is the
 * catalog: add a row here when introducing a new key or bumping a schema.
 */

export type FusionLocalStorageEntry = {
  key: string
  owner: string
  /** Payload schemaVersion when the stored JSON is versioned; otherwise null. */
  schemaVersion: number | null
  /** True for fixtures used only in tests. */
  testOnly?: boolean
  summary: string
}

export const FUSION_LOCAL_STORAGE_CATALOG: readonly FusionLocalStorageEntry[] = [
  {
    key: 'fusion:locale',
    owner: 'src/shared/ui/locale.ts',
    schemaVersion: null,
    summary: 'Active UI locale (zh-CN or en)',
  },
  {
    key: 'fusion:theme',
    owner: 'src/shared/ui/theme.ts',
    schemaVersion: null,
    summary: 'Theme mode (light, dark, or system)',
  },
  {
    key: 'fusion:sidebar-left-collapsed',
    owner: 'src/shared/shell/sidebarCollapse.ts',
    schemaVersion: null,
    summary: 'Collage page left sidebar collapsed flag',
  },
  {
    key: 'fusion:sidebar-right-collapsed',
    owner: 'src/shared/shell/sidebarCollapse.ts',
    schemaVersion: null,
    summary: 'Collage page right sidebar collapsed flag',
  },
  {
    key: 'fusion:editor-sidebar-left-collapsed',
    owner: 'src/shared/shell/sidebarCollapse.ts',
    schemaVersion: null,
    summary: 'Custom-layout editor left sidebar collapsed flag',
  },
  {
    key: 'fusion:editor-sidebar-right-collapsed',
    owner: 'src/shared/shell/sidebarCollapse.ts',
    schemaVersion: null,
    summary: 'Custom-layout editor right sidebar collapsed flag',
  },
  {
    key: 'fusion:style',
    owner: 'src/features/canvas/stylePersistence.ts',
    schemaVersion: 1,
    summary: 'Persisted CollageStyle JSON (background binary is in IndexedDB)',
  },
  {
    key: 'fusion:selected-layout',
    owner: 'src/features/canvas/layoutSelectionStorage.ts',
    schemaVersion: null,
    summary: 'Last selected layout template id',
  },
  {
    key: 'fusion:layout-groups-expanded',
    owner: 'src/features/canvas/layoutPickerStorage.ts',
    schemaVersion: null,
    summary: 'Layout picker group expanded-state map',
  },
  {
    key: 'fusion:style-panel-aspect-open',
    owner: 'src/features/canvas/stylePanelSectionCollapse.ts',
    schemaVersion: null,
    summary: 'Style panel aspect section expanded flag',
  },
  {
    key: 'fusion:style-panel-style-open',
    owner: 'src/features/canvas/stylePanelSectionCollapse.ts',
    schemaVersion: null,
    summary: 'Style panel style-controls section expanded flag',
  },
  {
    key: 'fusion:style-panel-watermark-open',
    owner: 'src/features/canvas/stylePanelSectionCollapse.ts',
    schemaVersion: null,
    summary: 'Style panel watermark section expanded flag',
  },
  {
    key: 'fusion:custom-layouts',
    owner: 'src/features/custom-layouts/customLayoutRegistry.ts',
    schemaVersion: 1,
    summary: 'Map of applied custom LayoutDefinition records (each layout is schemaVersion 1)',
  },
  {
    key: 'fusion:layout-favorites',
    owner: 'src/features/custom-layouts/layoutFavorites.ts',
    schemaVersion: null,
    summary: 'Favorite layout id list',
  },
  {
    key: 'fusion:custom-layout-draft',
    owner: 'src/features/layout-editor/draftStorage.ts',
    schemaVersion: 1,
    summary: 'Custom-layout editor draft autosave (LayoutEditorDraft)',
  },
  {
    key: 'fusion:custom-layout-handoff',
    owner: 'src/features/layout-editor/handoff.ts',
    schemaVersion: 1,
    summary: 'Editor-to-collage layout handoff; payload layout is LayoutDefinition schemaVersion 1',
  },
  {
    key: 'fusion:test-flag',
    owner: 'src/shared/utils/boolStorage.test.ts',
    schemaVersion: null,
    testOnly: true,
    summary: 'Fixture key for boolStorage tests',
  },
]

export type FusionSchemaVersionEntry = {
  name: string
  version: number
  owner: string
  summary: string
}

export const FUSION_SCHEMA_VERSIONS: readonly FusionSchemaVersionEntry[] = [
  {
    name: 'LayoutDefinition',
    version: 1,
    owner: 'src/entities/layout/schema.ts',
    summary: 'Layout JSON and built-in templates; also stored inside custom layouts and handoff',
  },
  {
    name: 'PersistedStylePayload',
    version: 1,
    owner: 'src/features/canvas/stylePersistence.ts',
    summary: 'Wrapper around CollageStyle in fusion:style',
  },
  {
    name: 'LayoutEditorDraft',
    version: 1,
    owner: 'src/features/layout-editor/draftStorage.ts',
    summary: 'Autosaved editor draft in fusion:custom-layout-draft',
  },
  {
    name: 'StyleBackgroundIdb',
    version: 1,
    owner: 'src/features/canvas/styleBackgroundIdb.ts',
    summary: 'IndexedDB database fusion-style (store blobs, key background)',
  },
]
