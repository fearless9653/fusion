/** Persist user-applied custom LayoutDefinitions for favorites / re-open. */

import type { LayoutDefinition } from '@/entities/layout'
import { safeParseLayoutDefinition } from '@/entities/layout'
import { readFavoriteIds, writeFavoriteIds } from './layoutPickerStorage'

export const CUSTOM_LAYOUTS_KEY = 'fusion:custom-layouts'

export type CustomLayoutWriteResult =
  { ok: true; layout: LayoutDefinition } | { ok: false; reason: 'invalid' | 'quota' | 'unknown' }

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const e = err as { name?: string; code?: number }
  return e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22
}

function readRawMap(): Record<string, unknown> {
  try {
    const raw = localStorage.getItem(CUSTOM_LAYOUTS_KEY)
    if (raw === null) return {}
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return parsed as Record<string, unknown>
  } catch {
    return {}
  }
}

function writeRawMap(
  map: Record<string, LayoutDefinition>,
): { ok: true } | { ok: false; reason: 'quota' | 'unknown' } {
  try {
    localStorage.setItem(CUSTOM_LAYOUTS_KEY, JSON.stringify(map))
    return { ok: true }
  } catch (err) {
    return { ok: false, reason: isQuotaError(err) ? 'quota' : 'unknown' }
  }
}

/** Valid custom layouts keyed by id. Invalid entries are dropped. */
export function readCustomLayoutMap(): Record<string, LayoutDefinition> {
  const raw = readRawMap()
  const out: Record<string, LayoutDefinition> = {}
  for (const [id, value] of Object.entries(raw)) {
    const result = safeParseLayoutDefinition(value)
    if (!result.success) continue
    // Prefer schema id; skip mismatches
    if (result.data.id !== id) continue
    out[id] = result.data
  }
  return out
}

export function getCustomLayout(id: string): LayoutDefinition | null {
  const map = readCustomLayoutMap()
  return map[id] ?? null
}

export function listCustomLayouts(): LayoutDefinition[] {
  return Object.values(readCustomLayoutMap())
}

/** Insert or replace a custom layout by id. */
export function upsertCustomLayout(layout: LayoutDefinition): CustomLayoutWriteResult {
  const result = safeParseLayoutDefinition(layout)
  if (!result.success) return { ok: false, reason: 'invalid' }
  const map = readCustomLayoutMap()
  map[result.data.id] = structuredClone(result.data)
  const written = writeRawMap(map)
  if (!written.ok) return { ok: false, reason: written.reason }
  return { ok: true, layout: result.data }
}

/**
 * Prepend a template id to favorites if not already listed (no duplicates).
 * Existing entries keep relative order after the new head.
 */
export function prependFavoriteId(id: string): string[] {
  if (!id) return readFavoriteIds()
  const current = readFavoriteIds()
  if (current.includes(id)) return current
  const next = [id, ...current]
  writeFavoriteIds(next)
  return next
}

/** Upsert custom layout and ensure it appears at the front of favorites. */
export function rememberAppliedCustomLayout(layout: LayoutDefinition): CustomLayoutWriteResult {
  const stored = upsertCustomLayout(layout)
  if (!stored.ok) return stored
  prependFavoriteId(stored.layout.id)
  return stored
}
