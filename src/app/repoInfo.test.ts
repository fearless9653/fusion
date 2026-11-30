import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { logRepoInfo } from './repoInfo'

describe('logRepoInfo', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('prints the package.json version in the startup banner', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf-8')) as { version: string }
    expect(__APP_VERSION__).toBe(pkg.version)

    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    logRepoInfo()
    const banner = String(info.mock.calls[0]?.[0] ?? '')
    expect(banner).toContain(`Fusion ${pkg.version}`)
  })
})
