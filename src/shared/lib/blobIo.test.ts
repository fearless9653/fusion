import { describe, expect, it, vi } from 'vitest'
import { DOWNLOAD_URL_REVOKE_DELAY_MS, downloadBlob } from './blobIo'

describe('downloadBlob', () => {
  it('clicks a download link and delays revoking the object URL', async () => {
    vi.useFakeTimers()
    const url = 'blob:https://example.test/fusion-download'
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue(url)
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const blob = new Blob(['img'], { type: 'image/png' })

    downloadBlob(blob, 'fusion-test.png')

    expect(create).toHaveBeenCalledWith(blob)
    expect(click).toHaveBeenCalledTimes(1)
    const clicked = click.mock.instances[0] as HTMLAnchorElement
    expect(clicked.download).toBe('fusion-test.png')
    expect(clicked.href).toBe(url)
    expect(clicked.isConnected).toBe(false)
    expect(revoke).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(DOWNLOAD_URL_REVOKE_DELAY_MS - 1)
    expect(revoke).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(revoke).toHaveBeenCalledTimes(1)
    expect(revoke).toHaveBeenCalledWith(url)
    expect(DOWNLOAD_URL_REVOKE_DELAY_MS).toBe(2_000)
  })
})
