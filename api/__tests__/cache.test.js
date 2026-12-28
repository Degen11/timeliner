// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { shareCacheControl, DAY_S, YEAR_S } from '../_cache.js'

const image = { browser: DAY_S, cdn: YEAR_S }
const inSeconds = (s) => new Date(Date.now() + s * 1000).toISOString()
const total = (header) => [...header.matchAll(/=(\d+)/g)].reduce((sum, [, n]) => sum + Number(n), 0)

describe('shareCacheControl', () => {
  it('uses the full lifetimes for a share that never expires', () => {
    expect(shareCacheControl(null, image)).toBe('public, max-age=86400, s-maxage=31536000, stale-while-revalidate=86400')
    expect(shareCacheControl(null)).toBe('public, max-age=0, s-maxage=86400, stale-while-revalidate=86400')
  })

  // The privacy policy: "Once expired, the link stops working immediately"
  it.each([5, 3600, DAY_S, 2 * DAY_S, 2 * DAY_S + 5, 3 * DAY_S, 4 * DAY_S, 30 * DAY_S, 365 * DAY_S])(
    'never lets a copy outlive a share with %i seconds left',
    (left) => {
      for (const opts of [undefined, image]) {
        const header = shareCacheControl(inSeconds(left), opts)
        expect(Number(/s-maxage=(\d+)/.exec(header)[1])).toBeGreaterThan(0)
        expect(total(header)).toBeLessThanOrEqual(left)
      }
    }
  )

  it('stores nothing once expired or when the date is unreadable', () => {
    expect(shareCacheControl(inSeconds(-1))).toBe('no-store')
    expect(shareCacheControl('nonsense')).toBe('no-store')
  })
})
