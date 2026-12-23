import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { applyDarkMode, THEME_COLOR } from '@/utils/constants'
import { createUISlice } from '../slices/uiSlice'

describe('applyDarkMode — dark mode application', () => {
  let root

  beforeEach(() => {
    root = document.documentElement
    root.classList.remove('dark')
    document.head.insertAdjacentHTML('beforeend', '<meta name="theme-color" content="#f5f5f4" />')
  })

  afterEach(() => {
    root.classList.remove('dark')
    document.querySelector('meta[name="theme-color"]')?.remove()
    delete document.startViewTransition
    vi.restoreAllMocks()
  })

  it('toggles the dark class and syncs theme-color', () => {
    applyDarkMode(true)
    expect(root.classList.contains('dark')).toBe(true)
    expect(document.querySelector('meta[name="theme-color"]').getAttribute('content')).toBe(THEME_COLOR.DARK)

    applyDarkMode(false)
    expect(root.classList.contains('dark')).toBe(false)
    expect(document.querySelector('meta[name="theme-color"]').getAttribute('content')).toBe(THEME_COLOR.LIGHT)
  })

  it('applies instantly without animate (does not call startViewTransition)', () => {
    document.startViewTransition = vi.fn((cb) => cb())
    applyDarkMode(true)
    expect(document.startViewTransition).not.toHaveBeenCalled()
    expect(root.classList.contains('dark')).toBe(true)
  })

  it('wraps the switch in startViewTransition when animate is true and supported', () => {
    document.startViewTransition = vi.fn((cb) => cb())
    applyDarkMode(true, { animate: true })
    expect(document.startViewTransition).toHaveBeenCalledTimes(1)
    expect(root.classList.contains('dark')).toBe(true)
  })

  it('falls back to an instant switch when startViewTransition is unsupported', () => {
    // jsdom has no startViewTransition by default
    expect(typeof document.startViewTransition).toBe('undefined')
    applyDarkMode(true, { animate: true })
    expect(root.classList.contains('dark')).toBe(true)
  })

  it('skips the animation when the user prefers reduced motion', () => {
    document.startViewTransition = vi.fn((cb) => cb())
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true })
    applyDarkMode(true, { animate: true })
    expect(document.startViewTransition).not.toHaveBeenCalled()
    expect(root.classList.contains('dark')).toBe(true)
  })
})

describe('openEventDetail — recently opened events', () => {
  it('keeps the most recent first, without duplicates, capped', async () => {
    const { createUISlice } = await import('@/store/slices/uiSlice')
    const { RECENT_EVENTS_MAX } = await import('@/utils/constants')
    let state
    const set = (partial) => {
      state = { ...state, ...(typeof partial === 'function' ? partial(state) : partial) }
    }
    const get = () => state
    state = createUISlice(set, get, { persist: () => {}, sync: () => {} })

    const open = (id) => state.openEventDetail({ id })
    open('a')
    open('b')
    open('a')
    expect(state.recentEventIds).toEqual(['a', 'b'])
    expect(state.detailEvent).toEqual({ id: 'a' })

    for (let i = 0; i < RECENT_EVENTS_MAX + 3; i++) open(`e${i}`)
    expect(state.recentEventIds).toHaveLength(RECENT_EVENTS_MAX)
    expect(state.recentEventIds[0]).toBe(`e${RECENT_EVENTS_MAX + 2}`)
  })
})

describe('fetchInsights errors', () => {
  const run = async (fetchMock) => {
    vi.stubGlobal('fetch', fetchMock)
    let state = { events: [{ id: 'e1' }] }
    const set = (patch) => { state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) } }
    await createUISlice(set, () => state, { persist: vi.fn() }).fetchInsights()
    vi.unstubAllGlobals()
    return state.insightsError
  }

  it('never shows a status code when the server sends no message', async () => {
    const error = await run(vi.fn(async () => new Response('timeout', { status: 504 })))
    expect(error).toBe('Timeliner didn’t get an answer this time.')
  })

  it('keeps the message the API wrote', async () => {
    const error = await run(vi.fn(async () => Response.json({ error: 'Too many events.' }, { status: 400 })))
    expect(error).toBe('Too many events.')
  })

  it('points at the connection when the network is down', async () => {
    const error = await run(vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    expect(error).toMatch(/internet connection/)
  })

  it('hides the parser error when a reply isn’t JSON', async () => {
    const error = await run(vi.fn(async () => new Response('<html>')))
    expect(error).toBe('Timeliner didn’t get an answer this time.')
  })
})
