/**
 * ESLint rule: cross-slice imports go through public barrels (`index.ts`),
 * and lower layers stay within their allowed dependents.
 *
 * Same-slice files may import each other by relative path or `@/` alias.
 * `vi.mock` of an implementation module is not an import and is left alone.
 */
import fs from 'node:fs'
import path from 'node:path'

const EXTENSIONS = ['', '.ts', '.tsx', '.vue', '.js', '.mjs', '.cts', '.mts']

function toPosix(filePath) {
  return filePath.replace(/\\/g, '/')
}

function srcRootFrom(filename) {
  const normalized = toPosix(path.resolve(filename))
  const needle = '/src/'
  const index = normalized.toLowerCase().lastIndexOf(needle)
  if (index === -1) return null
  return normalized.slice(0, index + needle.length - 1)
}

function isDirectory(filePath) {
  try {
    return fs.statSync(filePath).isDirectory()
  } catch {
    return false
  }
}

function resolveImportedFile(importerFile, source, srcRoot) {
  let base
  if (source.startsWith('@/')) {
    base = path.join(srcRoot, source.slice(2))
  } else if (source.startsWith('.')) {
    base = path.resolve(path.dirname(importerFile), source)
  } else {
    return null
  }

  const candidates = []
  for (const ext of EXTENSIONS) candidates.push(base + ext)
  for (const ext of EXTENSIONS) {
    if (ext) candidates.push(path.join(base, 'index' + ext))
  }
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && !isDirectory(candidate)) return toPosix(path.resolve(candidate))
  }
  return null
}

function srcRelative(absPath, srcRoot) {
  return toPosix(path.relative(srcRoot, absPath))
}

function isBarrelRest(rest) {
  if (rest.length === 0) return true
  return rest.length === 1 && /^index\.(ts|tsx|js|mjs|vue)$/.test(rest[0])
}

/**
 * @returns {{ layer: string, slice: string | null, barrel: boolean, rel: string } | null}
 */
function describeSrcFile(rel) {
  const parts = rel.split('/').filter(Boolean)
  if (parts.length === 0) return null
  const layer = parts[0]
  if (layer === 'features' || layer === 'entities' || layer === 'shared') {
    const slice = parts[1] ?? null
    const rest = parts.slice(2)
    return { layer, slice, barrel: Boolean(slice) && isBarrelRest(rest), rel }
  }
  if (layer === 'app' || layer === 'pages' || layer === 'locales') {
    return { layer, slice: null, barrel: false, rel }
  }
  return { layer, slice: null, barrel: false, rel }
}

function violation(importer, imported) {
  if (!importer || !imported) return null

  const from = `${importer.layer}/${importer.slice ?? ''}`.replace(/\/$/, '')

  // Layer direction
  if (importer.layer === 'shared' && imported.layer !== 'shared') {
    return `Keep ${from} imports inside shared (use a shared slice barrel).`
  }
  if (
    importer.layer === 'entities' &&
    imported.layer !== 'entities' &&
    imported.layer !== 'shared'
  ) {
    return `Keep ${from} imports to entity barrels or shared.`
  }
  if (importer.layer === 'features' && (imported.layer === 'app' || imported.layer === 'pages')) {
    return `Keep ${from} imports to features, entities, or shared — not ${imported.layer}.`
  }

  // Public barrels for a different slice
  const sliced = new Set(['features', 'entities', 'shared'])
  if (sliced.has(imported.layer) && imported.slice) {
    const sameSlice = importer.layer === imported.layer && importer.slice === imported.slice
    if (!sameSlice && !imported.barrel) {
      return `Import the public barrel @/${imported.layer}/${imported.slice} instead of ${imported.rel}.`
    }
  }
  return null
}

const rule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Require public barrels for cross-slice imports and keep layer imports downward.',
    },
    schema: [],
    messages: {
      layerBoundary: '{{detail}}',
    },
  },
  create(context) {
    const filename = context.filename || context.getFilename()
    if (!filename || filename === '<input>') return {}
    const srcRoot = srcRootFrom(filename)
    if (!srcRoot) return {}
    const importerRel = srcRelative(filename, srcRoot)
    if (importerRel.startsWith('..')) return {}
    const importer = describeSrcFile(importerRel)

    function check(node, source) {
      if (typeof source !== 'string') return
      const resolved = resolveImportedFile(filename, source, srcRoot)
      if (!resolved) return
      const importedRel = srcRelative(resolved, srcRoot)
      if (importedRel.startsWith('..')) return
      const imported = describeSrcFile(importedRel)
      const detail = violation(importer, imported)
      if (detail) {
        context.report({ node, messageId: 'layerBoundary', data: { detail } })
      }
    }

    function fromLiteral(node) {
      if (!node) return
      if (node.type === 'Literal' && typeof node.value === 'string') {
        check(node, node.value)
        return
      }
      if (node.type === 'TemplateLiteral' && node.expressions.length === 0 && node.quasis[0]) {
        check(node, node.quasis[0].value.cooked)
      }
    }

    return {
      ImportDeclaration(node) {
        fromLiteral(node.source)
      },
      ImportExpression(node) {
        fromLiteral(node.source)
      },
      ExportNamedDeclaration(node) {
        fromLiteral(node.source)
      },
      ExportAllDeclaration(node) {
        fromLiteral(node.source)
      },
      TSImportType(node) {
        const arg = node.argument ?? node.parameter
        fromLiteral(arg)
      },
    }
  },
}

export default {
  rules: {
    'layer-boundaries': rule,
  },
}
