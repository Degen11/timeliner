import { describe, it, expect, vi, afterEach } from 'vitest'
import LZString from 'lz-string'
import { loadShare } from '../loadShare'
import { createServerShare } from '../shareEncoder'

const answer = (status, body) => vi.stubGlobal('fetch', vi.fn(async () => ({ ok: status < 400, status, json: async () => body })))
afterEach(() => vi.unstubAllGlobals())

describe('loadShare', () => {
  it.each([[400, 'invalid'], [404, 'not-found'], [410, 'expired'], [429, 'busy'], [500, 'failed'], [503, 'failed']])(
    'tells a %i apart as "%s"',
    async (status, reason) => {
      answer(status, {})
      await expect(loadShare({ id: 'abc', hash: '' })).rejects.toMatchObject({ reason })
    }
  )

  it('reports a dropped connection as something to try again', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))))
    await expect(loadShare({ id: 'abc', hash: '' })).rejects.toMatchObject({ reason: 'failed' })
    vi.stubGlobal('navigator', { onLine: false })
    await expect(loadShare({ id: 'abc', hash: '' })).rejects.toMatchObject({ reason: 'offline' })
  })

  it('reads a timeline packed into the link, and calls a broken one invalid', async () => {
    const hash = LZString.compressToEncodedURIComponent(JSON.stringify({ events: [{ title: 'Born', dateStart: '1990' }] }))
    expect((await loadShare({ id: null, hash })).events[0].title).toBe('Born')
    await expect(loadShare({ id: null, hash: 'garbage!' })).rejects.toMatchObject({ reason: 'invalid' })
    await expect(loadShare({ id: null, hash: '' })).rejects.toMatchObject({ reason: 'invalid' })
  })
})

it('createServerShare says why in words that can go on screen', async () => {
  answer(413, { error: 'Timeline too large for sharing (900KB)' })
  await expect(createServerShare([])).rejects.toThrow('This timeline is too big for a link.')
  answer(500, {})
  await expect(createServerShare([])).rejects.toThrow('The server didn’t answer.')
})
