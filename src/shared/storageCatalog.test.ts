/** @vitest-environment node */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { FUSION_LOCAL_STORAGE_CATALOG, FUSION_SCHEMA_VERSIONS } from './storageCatalog'

const SRC_ROOT = fileURLToPath(new URL('..', import.meta.url))
const KEY_RE = /['"](fusion:[^'"]+)['"]/g

function walk(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) walk(full, acc)
    else if (/\.(ts|tsx|vue|js|mjs)$/.test(name)) acc.push(full)
  }
  return acc
}

describe('fusion storage catalog', () => {
  it('lists unique keys and existing owners', () => {
    const keys = FUSION_LOCAL_STORAGE_CATALOG.map((e) => e.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const entry of FUSION_LOCAL_STORAGE_CATALOG) {
      const owner = join(SRC_ROOT, '..', entry.owner)
      expect(statSync(owner).isFile(), entry.owner).toBe(true)
    }
    for (const entry of FUSION_SCHEMA_VERSIONS) {
      const owner = join(SRC_ROOT, '..', entry.owner)
      expect(statSync(owner).isFile(), entry.owner).toBe(true)
      expect(entry.version).toBeGreaterThanOrEqual(1)
    }
  })

  it('includes every fusion:* literal in src', () => {
    const catalog = new Set(FUSION_LOCAL_STORAGE_CATALOG.map((e) => e.key))
    const missing: string[] = []
    for (const file of walk(SRC_ROOT)) {
      const rel = relative(join(SRC_ROOT, '..'), file).replace(/\\/g, '/')
      if (rel === 'src/shared/storageCatalog.ts' || rel === 'src/shared/storageCatalog.test.ts') {
        continue
      }
      const text = readFileSync(file, 'utf8')
      for (const match of text.matchAll(KEY_RE)) {
        const key = match[1]!
        if (!catalog.has(key)) missing.push(`${rel}: ${key}`)
      }
    }
    expect(missing).toEqual([])
  })
})
