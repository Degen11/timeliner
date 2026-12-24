import LZString from 'lz-string'
import { fetchWithTimeout, isOffline } from './request'

const MAX_URL_LENGTH = 8000

const UNAVAILABLE = 'The server didn’t answer.'
const STATUS_MESSAGES = {
  413: 'This timeline is too big for a link.',
  429: 'That’s a lot of links in a short time. Wait a minute first.',
}

export class ShareLinkError extends Error {}

export function encodeTimeline(events) {
  const json = JSON.stringify({ events })
  const compressed = LZString.compressToEncodedURIComponent(json)
  const url = `${window.location.origin}/s#${compressed}`

  if (url.length > MAX_URL_LENGTH) {
    return { url: null, tooLarge: true }
  }

  return { url, tooLarge: false }
}

/**
 * Create a server-side share link via the /api/share endpoint.
 * Returns { id, url, expiresAt }, or throws an error whose message can go on screen.
 */
export async function createServerShare(events, meta = {}, expiresInDays = 90) {
  try {
    return await fetchWithTimeout('/api/share', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ events, meta, expiresInDays }),
    }, async (res) => {
      if (!res.ok) throw new ShareLinkError(STATUS_MESSAGES[res.status] || UNAVAILABLE)
      return res.json()
    })
  } catch (err) {
    if (err instanceof ShareLinkError) throw err
    throw new ShareLinkError(isOffline() ? 'You’re offline.' : UNAVAILABLE, { cause: err })
  }
}
