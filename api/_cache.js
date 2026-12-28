// ─── CDN caching for shared timelines ────────────────────
// A share never changes once created, so Vercel's CDN can answer repeat visits
// without running a function. Each deployment starts with an empty cache.
// The one thing that does change is that a share expires, and the privacy policy
// says the link stops working at once: no lifetime here, stale time included, may
// run past expires_at.
//
// The leading underscore keeps this file from being deployed as an endpoint.

export const DAY_S = 86_400
export const YEAR_S = 31_536_000
export const NO_STORE = 'no-store'
// Nothing at this address, and random ids are never reused
export const MISSING_CACHE_CONTROL = `public, max-age=0, s-maxage=${DAY_S}`

/** Cache-Control for a live share, cut short so nothing outlives `expiresAt`. */
export function shareCacheControl(expiresAt, { browser = 0, cdn = DAY_S } = {}) {
  const left = expiresAt ? Math.floor((new Date(expiresAt) - Date.now()) / 1000) : Infinity
  if (!(left > 0)) return NO_STORE
  // A stale copy may be served for a day after the CDN lifetime, so that day has to fit too
  const stale = left > 2 * DAY_S ? DAY_S : 0
  // A browser can pick up a copy the CDN is about to drop, so its own lifetime also comes off the end
  const maxAge = left > stale + 2 * browser ? browser : 0
  const sMaxAge = Math.min(cdn, left - stale - maxAge)
  return `public, max-age=${maxAge}, s-maxage=${sMaxAge}${stale ? `, stale-while-revalidate=${stale}` : ''}`
}

/** Lets one share be cleared from the CDN by hand, by purging its tag. */
export function tagShare(res, id) {
  res.setHeader('Vercel-Cache-Tag', `share-${id}`)
}
