import { beforeEach, describe, expect, it } from 'vitest'
import {
  LAYOUT_FAVORITES_KEY,
  prependFavoriteId,
  readFavoriteIds,
  writeFavoriteIds,
} from './layoutFavorites'

describe('layoutFavorites', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('round-trips favorite id order', () => {
    expect(readFavoriteIds()).toEqual([])
    writeFavoriteIds(['tpl_a', 'tpl_b'])
    expect(localStorage.getItem(LAYOUT_FAVORITES_KEY)).toBeTruthy()
    expect(readFavoriteIds()).toEqual(['tpl_a', 'tpl_b'])
    writeFavoriteIds([])
    expect(readFavoriteIds()).toEqual([])
  })

  it('ignores non-string favorite entries', () => {
    localStorage.setItem(LAYOUT_FAVORITES_KEY, JSON.stringify(['ok', 1, null, '']))
    expect(readFavoriteIds()).toEqual(['ok'])
  })

  it('prependFavoriteId inserts once at front', () => {
    writeFavoriteIds(['tpl_a', 'tpl_b'])
    expect(prependFavoriteId('custom_test_1')).toEqual(['custom_test_1', 'tpl_a', 'tpl_b'])
    expect(prependFavoriteId('custom_test_1')).toEqual(['custom_test_1', 'tpl_a', 'tpl_b'])
    expect(readFavoriteIds()).toEqual(['custom_test_1', 'tpl_a', 'tpl_b'])
    expect(localStorage.getItem(LAYOUT_FAVORITES_KEY)).toBeTruthy()
  })
})
