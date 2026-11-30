import type { LayoutOpReason } from '@/entities/layout'

export type LayoutEditorErrorCode =
  | LayoutOpReason
  | 'no_block_selected'
  | 'json_empty'
  | 'json_invalid'
  | 'json_too_large'
  | 'json_validation_failed'
  | 'incomplete_coverage'

export const LAYOUT_EDITOR_ERROR_KEYS = {
  no_block_selected: 'customLayout.errors.noBlockSelected',
  out_of_bounds: 'customLayout.errors.outOfBounds',
  overlap: 'customLayout.errors.overlap',
  not_found: 'customLayout.errors.notFound',
  invalid: 'customLayout.errors.invalid',
  json_empty: 'customLayout.errors.jsonEmpty',
  json_invalid: 'customLayout.errors.jsonInvalid',
  json_too_large: 'customLayout.jsonTooLarge',
  json_validation_failed: 'customLayout.errors.validationFailed',
  incomplete_coverage: 'customLayout.errors.incompleteCoverage',
} as const satisfies Record<LayoutEditorErrorCode, string>

export function layoutEditorErrorKey(code: LayoutEditorErrorCode): string {
  return LAYOUT_EDITOR_ERROR_KEYS[code]
}

const JSON_IMPORT_CODES: ReadonlySet<LayoutEditorErrorCode> = new Set([
  'json_empty',
  'json_invalid',
  'json_too_large',
  'json_validation_failed',
])

export function isJsonImportError(
  code: LayoutEditorErrorCode | null,
): code is 'json_empty' | 'json_invalid' | 'json_too_large' | 'json_validation_failed' {
  return code !== null && JSON_IMPORT_CODES.has(code)
}
