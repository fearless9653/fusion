import { describe, expect, it } from 'vitest'
import en from '@/locales/en.json'
import zhCN from '@/locales/zh-CN.json'
import {
  LAYOUT_EDITOR_ERROR_KEYS,
  isJsonImportError,
  layoutEditorErrorKey,
  type LayoutEditorErrorCode,
} from './layoutEditorErrors'

function lookup(messages: typeof en, key: string): unknown {
  return key.split('.').reduce<unknown>((node, part) => {
    if (node && typeof node === 'object' && part in node) {
      return (node as Record<string, unknown>)[part]
    }
    return undefined
  }, messages)
}

describe('layoutEditorErrorKey', () => {
  it('maps every editor error code to a string in both locales', () => {
    const codes = Object.keys(LAYOUT_EDITOR_ERROR_KEYS) as LayoutEditorErrorCode[]
    expect(codes.length).toBeGreaterThan(0)
    for (const code of codes) {
      const key = layoutEditorErrorKey(code)
      const enValue = lookup(en, key)
      const zhValue = lookup(zhCN, key)
      expect(typeof enValue, key).toBe('string')
      expect(typeof zhValue, key).toBe('string')
      expect(String(enValue).length).toBeGreaterThan(0)
      expect(String(zhValue).length).toBeGreaterThan(0)
    }
  })

  it('identifies JSON import category codes', () => {
    expect(isJsonImportError('json_too_large')).toBe(true)
    expect(isJsonImportError('overlap')).toBe(false)
    expect(isJsonImportError(null)).toBe(false)
  })
})
