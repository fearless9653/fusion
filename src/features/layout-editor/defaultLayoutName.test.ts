import { afterEach, describe, expect, it } from 'vitest'
import { persistLocale } from '@/shared/ui/locale'
import { defaultCustomLayoutName } from './defaultLayoutName'

describe('defaultCustomLayoutName', () => {
  afterEach(() => {
    localStorage.clear()
  })

  it('reads the Custom token from each locale', () => {
    persistLocale('en')
    expect(defaultCustomLayoutName()).toBe('Custom')
    expect(defaultCustomLayoutName(6, 6)).toBe('Custom 6×6')
    persistLocale('zh-CN')
    expect(defaultCustomLayoutName()).toBe('自定义')
    expect(defaultCustomLayoutName(3, 4)).toBe('自定义 3×4')
  })
})
