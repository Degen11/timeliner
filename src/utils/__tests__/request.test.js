import { describe, it, expect, vi, afterEach } from 'vitest'
import { fetchWithTimeout, RequestTimeoutError, withTimeout } from '../request'

// A server that never answers, like fetch: only aborting ends it
const hang = (_url, { signal }) => new Promise((_, reject) => {
  signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('fetchWithTimeout', () => {
  it('gives up on a request that never answers', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', hang)
    const result = fetchWithTimeout('/x', { timeoutMs: 1000 }).catch((e) => e)
    await vi.advanceTimersByTimeAsync(1000)
    expect(await result).toBeInstanceOf(RequestTimeoutError)
  })

  it('counts a reply that stalls halfway through its body', async () => {
    vi.useFakeTimers()
    let signal
    vi.stubGlobal('fetch', async (_url, init) => {
      signal = init.signal
      return { json: () => hang('', { signal }) }
    })
    const result = fetchWithTimeout('/x', { timeoutMs: 1000 }, (res) => res.json()).catch((e) => e)
    await vi.advanceTimersByTimeAsync(1000)
    expect(await result).toBeInstanceOf(RequestTimeoutError)
  })

  it('passes the caller’s own abort through as an abort', async () => {
    vi.stubGlobal('fetch', hang)
    const controller = new AbortController()
    const result = fetchWithTimeout('/x', { signal: controller.signal }).catch((e) => e)
    controller.abort()
    expect((await result).name).toBe('AbortError')
  })
})

it('withTimeout rejects work that takes too long and passes results through', async () => {
  expect(await withTimeout(Promise.resolve(4), 50)).toBe(4)
  await expect(withTimeout(new Promise(() => {}), 5)).rejects.toBeInstanceOf(RequestTimeoutError)
})
