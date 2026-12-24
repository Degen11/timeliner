import { REQUEST_TIMEOUT_MS } from '@/utils/constants'

/** The request took longer than its time limit and was dropped. */
export class RequestTimeoutError extends Error {
  constructor() {
    super('The request took too long')
    this.name = 'RequestTimeoutError'
  }
}

/** True when the browser knows it has no connection (false can still mean a dead network). */
export const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false

/**
 * fetch with a time limit, so nothing on screen can wait forever. `read` turns
 * the response into the result and counts towards the limit, since a reply can
 * stall halfway through its body. Rejects with RequestTimeoutError when time
 * runs out, and like fetch for everything else (including the caller's abort).
 */
export async function fetchWithTimeout(url, { timeoutMs = REQUEST_TIMEOUT_MS.DEFAULT, signal, ...init } = {}, read = (res) => res) {
  const controller = new AbortController()
  let timedOut = false
  const abort = () => controller.abort(signal?.reason)
  if (signal?.aborted) abort()
  signal?.addEventListener('abort', abort, { once: true })
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)
  try {
    return await read(await fetch(url, { ...init, signal: controller.signal }))
  } catch (err) {
    if (timedOut) throw new RequestTimeoutError()
    throw err
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }
}

/** Reject when a promise takes longer than `ms` (for work that can't be aborted). */
export function withTimeout(promise, ms) {
  let timer
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new RequestTimeoutError()), ms)
  })
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer))
}
