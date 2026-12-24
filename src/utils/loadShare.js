import LZString from 'lz-string'
import { parseLooseEvents } from '@/schemas/event'
import { withUniqueIds } from './importHelpers'
import { fetchWithTimeout, isOffline } from './request'

/** Why a shared timeline didn't open: 'invalid' | 'expired' | 'not-found' | 'offline' | 'busy' | 'failed'. */
export class ShareError extends Error {
  constructor(reason) {
    super(`Share: ${reason}`)
    this.name = 'ShareError'
    this.reason = reason
  }
}

const REASON_BY_STATUS = { 400: 'invalid', 404: 'not-found', 410: 'expired', 429: 'busy' }

// Shared data is untrusted (anyone can create a share), so it always goes
// through the loose schema before it's rendered or copied
async function loadFromServer(id, signal) {
  try {
    return await fetchWithTimeout(`/api/share?id=${encodeURIComponent(id)}`, { signal }, async (res) => {
      if (!res.ok) throw new ShareError(REASON_BY_STATUS[res.status] || 'failed')
      const result = await res.json()
      if (!Array.isArray(result?.events)) throw new ShareError('failed')
      return { events: withUniqueIds(parseLooseEvents(result.events)), meta: result.meta || {} }
    })
  } catch (err) {
    if (err instanceof ShareError || signal?.aborted) throw err
    throw new ShareError(isOffline() ? 'offline' : 'failed')
  }
}

function loadFromHash(hash) {
  try {
    const data = JSON.parse(LZString.decompressFromEncodedURIComponent(hash))
    if (!data) throw new Error('empty')
    return { events: withUniqueIds(parseLooseEvents(data)), meta: {} }
  } catch {
    throw new ShareError('invalid')
  }
}

/** The timeline behind a share link: by id from the server, or packed into the link itself. */
export async function loadShare({ id, hash }, signal) {
  if (id) {
    try {
      return await loadFromServer(id, signal)
    } catch (err) {
      if (!hash || signal?.aborted) throw err
    }
  }
  if (!hash) throw new ShareError('invalid')
  return loadFromHash(hash)
}
