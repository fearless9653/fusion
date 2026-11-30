import { describe, expect, it } from 'vitest'
import en from '@/locales/en.json'
import zhCN from '@/locales/zh-CN.json'

function keyTree(value: unknown, prefix = ''): string[] {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) =>
      keyTree(child, prefix ? `${prefix}.${key}` : key),
    )
  }
  return [prefix]
}

describe('locale catalogs', () => {
  it('keeps en and zh-CN keys in sync', () => {
    expect(keyTree(en).sort()).toEqual(keyTree(zhCN).sort())
  })
})
