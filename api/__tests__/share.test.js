// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'

// Set env vars before any imports so supabase client initialises with them
const { mockSupabase } = vi.hoisted(() => {
  const chain = {
    from: vi.fn(),
    select: vi.fn(),
    eq: vi.fn(),
    single: vi.fn(),
    insert: vi.fn(),
    delete: vi.fn(),
  }
  // Make every chainable method return the chain itself by default
  chain.from.mockReturnValue(chain)
  chain.select.mockReturnValue(chain)
  chain.eq.mockReturnValue(chain)
  chain.single.mockResolvedValue({ data: null, error: null })
  chain.insert.mockResolvedValue({ error: null })
  chain.delete.mockReturnValue(chain)
  return { mockSupabase: chain }
})

vi.hoisted(() => {
  process.env.VITE_SUPABASE_URL = 'https://test.supabase.co'
  process.env.VITE_SUPABASE_ANON_KEY = 'test-anon-key'
})

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => mockSupabase),
}))

vi.mock('../_rateLimit.js', () => ({
  getClientIP: vi.fn(() => '127.0.0.1'),
  limitRequest: vi.fn(() => ({ allowed: true, remaining: 19 })),
  applySecurityHeaders: vi.fn(),
  applyCorsHeaders: vi.fn(),
}))

import handler from '../share.js'
import { limitRequest } from '../_rateLimit.js'

// ─── Helpers ─────────────────────────────────────────────

function makeReq(method, { body, query, headers } = {}) {
  return {
    method,
    body: body ?? null,
    query: query ?? {},
    headers: { host: 'timeliner.app', ...headers },
  }
}

function makeRes() {
  const res = { statusCode: 200, headers: {}, body: null }
  res.status = vi.fn((code) => { res.statusCode = code; return res })
  res.json = vi.fn((data) => { res.body = data; return res })
  res.send = vi.fn((data) => { res.body = data; return res })
  res.setHeader = vi.fn((k, v) => { res.headers[k.toLowerCase()] = v })
  res.end = vi.fn(() => res)
  return res
}

const SAMPLE_EVENTS = [
  { id: 'evt_1', title: 'Born', dateStart: '1990-01-01' },
  { id: 'evt_2', title: 'Graduated', dateStart: '2012-06-01' },
]

// ─── Tests ───────────────────────────────────────────────

describe('share.js handler', () => {
  let res

  beforeEach(() => {
    res = makeRes()
    limitRequest.mockReturnValue({ allowed: true, remaining: 19 })
    // Reset chain mock defaults
    mockSupabase.from.mockReturnValue(mockSupabase)
    mockSupabase.select.mockReturnValue(mockSupabase)
    mockSupabase.eq.mockReturnValue(mockSupabase)
    mockSupabase.single.mockResolvedValue({ data: null, error: null })
    mockSupabase.insert.mockResolvedValue({ error: null })
    mockSupabase.delete.mockReturnValue(mockSupabase)
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  // ── Rate limiting ──────────────────────────────────────

  it('returns 429 when rate limited', async () => {
    limitRequest.mockReturnValue({ allowed: false, remaining: 0, retryAfter: 30 })
    await handler(makeReq('POST', { body: { events: SAMPLE_EVENTS } }), res)
    expect(res.statusCode).toBe(429)
    expect(res.headers['retry-after']).toBe(30)
  })

  it('returns 405 for unsupported methods', async () => {
    await handler(makeReq('DELETE'), res)
    expect(res.statusCode).toBe(405)
  })

  it('returns 204 for OPTIONS preflight', async () => {
    await handler(makeReq('OPTIONS'), res)
    expect(res.statusCode).toBe(204)
  })

  // ── POST — create share ────────────────────────────────

  it('POST returns 400 when events is missing', async () => {
    await handler(makeReq('POST', { body: {} }), res)
    expect(res.statusCode).toBe(400)
    expect(res.body.error).toMatch(/Events array/)
  })

  it('POST returns 400 when events is empty', async () => {
    await handler(makeReq('POST', { body: { events: [] } }), res)
    expect(res.statusCode).toBe(400)
  })

  it('POST returns 413 when payload exceeds 500 KB', async () => {
    const hugeEvents = [{ id: 'x', title: 'X', data: 'A'.repeat(500_001) }]
    await handler(makeReq('POST', { body: { events: hugeEvents } }), res)
    expect(res.statusCode).toBe(413)
    expect(res.body.error).toMatch(/too large/)
  })

  it('POST creates a share and returns id + url', async () => {
    await handler(makeReq('POST', { body: { events: SAMPLE_EVENTS } }), res)
    expect(res.statusCode).toBe(201)
    expect(res.body.id).toBeTruthy()
    expect(res.body.url).toContain(res.body.id)
    expect(res.body.expiresAt).toBeTruthy()
  })

  it('POST uses custom expiresInDays when valid', async () => {
    await handler(makeReq('POST', { body: { events: SAMPLE_EVENTS, expiresInDays: 30 } }), res)
    expect(res.statusCode).toBe(201)
    const expiresAt = new Date(res.body.expiresAt)
    const diff = expiresAt - Date.now()
    // Should be ~30 days from now (within a 1-day tolerance)
    expect(diff).toBeGreaterThan(29 * 86_400_000)
    expect(diff).toBeLessThan(31 * 86_400_000)
  })

  it('POST falls back to 90-day expiry for invalid expiresInDays', async () => {
    await handler(makeReq('POST', { body: { events: SAMPLE_EVENTS, expiresInDays: 999 } }), res)
    expect(res.statusCode).toBe(201)
    const diff = new Date(res.body.expiresAt) - Date.now()
    expect(diff).toBeGreaterThan(89 * 86_400_000)
    expect(diff).toBeLessThan(91 * 86_400_000)
  })

  it('POST returns 500 when supabase insert fails', async () => {
    mockSupabase.insert.mockResolvedValueOnce({ error: new Error('db error') })
    await handler(makeReq('POST', { body: { events: SAMPLE_EVENTS } }), res)
    expect(res.statusCode).toBe(500)
    expect(res.body.error).toMatch(/couldn’t be created/)
  })

  // ── GET — retrieve share ───────────────────────────────

  it('GET returns 400 for missing id', async () => {
    await handler(makeReq('GET', { query: {} }), res)
    expect(res.statusCode).toBe(400)
    expect(res.body.error).toMatch(/Invalid share ID/)
  })

  it('GET returns 400 for oversized id', async () => {
    await handler(makeReq('GET', { query: { id: 'x'.repeat(21) } }), res)
    expect(res.statusCode).toBe(400)
  })

  it('GET returns 503, not 404, when the database fails', async () => {
    mockSupabase.single.mockResolvedValueOnce({ data: null, error: { code: '57014', message: 'statement timeout' } })
    await handler(makeReq('GET', { query: { id: 'abc123' } }), res)
    expect(res.statusCode).toBe(503)
  })

  it('GET returns 404 when share is not found', async () => {
    mockSupabase.single.mockResolvedValueOnce({ data: null, error: { code: 'PGRST116', message: 'no rows' } })
    await handler(makeReq('GET', { query: { id: 'abc123' } }), res)
    expect(res.statusCode).toBe(404)
  })

  it('GET returns 410 when share has expired', async () => {
    mockSupabase.single.mockResolvedValueOnce({
      data: { id: 'abc123', data: { events: [] }, meta: {}, expires_at: new Date(Date.now() - 1000).toISOString() },
      error: null,
    })
    await handler(makeReq('GET', { query: { id: 'abc123' } }), res)
    expect(res.statusCode).toBe(410)
    expect(res.body.error).toMatch(/expired/)
  })

  it('GET purges the row when an expired share is visited', async () => {
    mockSupabase.single.mockResolvedValueOnce({
      data: { id: 'abc123', data: { events: [] }, meta: {}, expires_at: new Date(Date.now() - 1000).toISOString() },
      error: null,
    })
    await handler(makeReq('GET', { query: { id: 'abc123' } }), res)
    expect(mockSupabase.delete).toHaveBeenCalled()
    expect(mockSupabase.eq).toHaveBeenCalledWith('id', 'abc123')
  })

  it('GET returns events JSON for normal browser', async () => {
    const shareData = {
      id: 'abc123',
      data: { events: SAMPLE_EVENTS },
      meta: { title: 'My Timeline', eventCount: 2 },
      expires_at: new Date(Date.now() + 86_400_000).toISOString(),
    }
    mockSupabase.single.mockResolvedValueOnce({ data: shareData, error: null })

    await handler(makeReq('GET', { query: { id: 'abc123' }, headers: { 'user-agent': 'Mozilla/5.0' } }), res)

    expect(res.statusCode).toBe(200)
    expect(res.body.events).toHaveLength(2)
    expect(res.body.meta.title).toBe('My Timeline')
  })

  it('GET returns OG HTML for crawler user-agents', async () => {
    const shareData = {
      id: 'abc123',
      data: { events: SAMPLE_EVENTS },
      meta: { title: 'My Timeline', description: 'A great timeline', eventCount: 2 },
      expires_at: new Date(Date.now() + 86_400_000).toISOString(),
    }
    mockSupabase.single.mockResolvedValueOnce({ data: shareData, error: null })

    await handler(
      makeReq('GET', { query: { id: 'abc123' }, headers: { 'user-agent': 'Twitterbot/1.0', host: 'timeliner.app' } }),
      res,
    )

    expect(res.statusCode).toBe(200)
    expect(typeof res.body).toBe('string')
    expect(res.body).toContain('<meta property="og:title"')
    expect(res.body).toContain('My Timeline')
    // og:image with dimensions should be present
    expect(res.body).toContain('<meta property="og:image"')
    expect(res.body).toContain('og:image:width')
    expect(res.body).toContain('og:image:height')
    // Per-share preview image served from the public /og/:id path
    expect(res.body).toMatch(/<meta property="og:image" content="[^"]*\/og\/[^"]+">/)
  })

  it('GET OG HTML escapes HTML in title/description', async () => {
    const shareData = {
      id: 'abc123',
      data: { events: SAMPLE_EVENTS },
      meta: { title: '<script>alert(1)</script>', description: '&evil', eventCount: 2 },
      expires_at: new Date(Date.now() + 86_400_000).toISOString(),
    }
    mockSupabase.single.mockResolvedValueOnce({ data: shareData, error: null })

    await handler(
      makeReq('GET', { query: { id: 'abc123' }, headers: { 'user-agent': 'facebookexternalhit/1.1', host: 'timeliner.app' } }),
      res,
    )

    expect(res.body).not.toContain('<script>')
    expect(res.body).toContain('&lt;script&gt;')
    expect(res.body).toContain('&amp;evil')
  })

  it('GET redirects _r=1 requests to SPA URL', async () => {
    await handler(makeReq('GET', { query: { id: 'abc123', _r: '1' }, headers: { 'user-agent': 'Mozilla/5.0' } }), res)
    expect(res.statusCode).toBe(302)
    expect(res.headers['location']).toMatch(/\/s\?id=abc123/)
  })

  // ── Assistants reading a link someone gave them ────────

  const share = (events, meta = { title: 'My Timeline', eventCount: events.length }) => ({
    data: { id: 'abc123', data: { events }, meta, expires_at: new Date(Date.now() + 86_400_000).toISOString() },
    error: null,
  })
  const get = (userAgent, query = {}) =>
    handler(makeReq('GET', { query: { id: 'abc123', _r: '1', ...query }, headers: { 'user-agent': userAgent } }), res)

  it('GET gives assistants the events as HTML, in date order, without a redirect', async () => {
    mockSupabase.single.mockResolvedValueOnce(share([
      { title: 'Undated' },
      { title: 'Later', dateStart: '1990', people: ['Ann', 'Bo'], location: 'Paris', description: 'A <b>note</b>' },
      { title: 'Rome', dateStart: '-0044' },
    ]))
    await get('Mozilla/5.0 (compatible; Claude-User/1.0)')
    expect(res.statusCode).toBe(200)
    expect([...res.body.matchAll(/<h2>(.*?)<\/h2>/g)].map((m) => m[1])).toEqual(['Rome', 'Later', 'Undated'])
    expect(res.body).toContain('People: Ann, Bo')
    expect(res.body).toContain('Place: Paris')
    expect(res.body).toContain('A &lt;b&gt;note&lt;/b&gt;')
    expect(res.body).not.toContain('http-equiv="refresh"')
    expect(res.body).toContain('noindex')
  })

  it('GET keeps photo names, source text and flags out of the HTML', async () => {
    mockSupabase.single.mockResolvedValueOnce(share([
      { title: 'Trip', dateStart: '1990', photos: ['secret.jpg'], dateRaw: 'raw words', flagReason: 'unsure' },
    ]))
    await get('ChatGPT-User/1.0')
    expect(res.body).toContain('Trip')
    expect(res.body).not.toMatch(/secret\.jpg|raw words|unsure/)
  })

  it('GET shows link previews the title but not the events', async () => {
    mockSupabase.single.mockResolvedValueOnce(share([{ title: 'Private detail', dateStart: '1990' }]))
    await get('Twitterbot/1.0')
    expect(res.body).toContain('My Timeline')
    expect(res.body).not.toContain('Private detail')
  })

  it.each(['GPTBot/1.2', 'ClaudeBot/1.0', 'CCBot/2.0'])('GET gives training crawler %s no content', async (ua) => {
    await get(ua)
    expect(res.statusCode).toBe(302)
    expect(mockSupabase.from).not.toHaveBeenCalled()
  })

  it('GET marks every response noindex, errors included', async () => {
    await get('Googlebot/2.1')
    expect(res.statusCode).toBe(404)
    expect(res.headers['x-robots-tag']).toBe('noindex')
  })

  // ── CDN caching ────────────────────────────────────────

  it.each(['Twitterbot/1.0', 'Claude-User/1.0'])('GET lets the CDN keep the page for %s, apart from other user agents', async (ua) => {
    const found = share(SAMPLE_EVENTS)
    found.data.expires_at = new Date(Date.now() + 30 * 86_400_000).toISOString()
    mockSupabase.single.mockResolvedValueOnce(found)
    await get(ua)
    expect(res.headers['cache-control']).toBe('public, max-age=0, s-maxage=86400, stale-while-revalidate=86400')
    expect(res.headers.vary).toContain('User-Agent')
    expect(res.headers['vercel-cache-tag']).toBe('share-abc123')
  })

  it('GET only loads the events for answers that show them', async () => {
    mockSupabase.single.mockResolvedValue(share(SAMPLE_EVENTS))
    await get('Twitterbot/1.0')
    expect(mockSupabase.select).toHaveBeenLastCalledWith('meta, expires_at')
    await get('Claude-User/1.0')
    expect(mockSupabase.select).toHaveBeenLastCalledWith('data, meta, expires_at')
  })

  it('GET caches a missing share but not a database failure or a rate limit', async () => {
    await get('Twitterbot/1.0')
    expect(res.statusCode).toBe(404)
    expect(res.headers['cache-control']).toContain('s-maxage=86400')

    res = makeRes()
    mockSupabase.single.mockResolvedValueOnce({ data: null, error: { code: '57014' } })
    await get('Twitterbot/1.0')
    expect(res.statusCode).toBe(503)
    expect(res.headers['cache-control']).toBeUndefined()

    res = makeRes()
    limitRequest.mockReturnValue({ allowed: false, retryAfter: 30 })
    await get('Twitterbot/1.0')
    expect(res.statusCode).toBe(429)
    expect(res.headers['cache-control']).toBeUndefined()
  })

  it('answers HEAD like GET', async () => {
    mockSupabase.single.mockResolvedValueOnce(share(SAMPLE_EVENTS))
    await handler({ ...makeReq('HEAD', { query: { id: 'abc123' } }) }, res)
    expect(res.statusCode).toBe(200)
  })

  // A crawler name missing here would send that crawler to the app instead of its preview
  it('vercel.json redirects browsers on /share/:id and leaves every crawler to this handler', () => {
    const { redirects } = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'))
    const redirect = redirects.find((r) => r.source === '/share/:id')
    const listed = /\(\?:(.*)\)/.exec(redirect.missing[0].value)[1].split('|')
    const source = readFileSync(new URL('../share.js', import.meta.url), 'utf8')
    const names = [...source.matchAll(/_UA_RE =\s*\/(.*)\/i/g)].flatMap((m) => m[1].split('|'))
    expect(listed.sort()).toEqual(names.sort())
  })

  // A name only vercel.json knows would be sent back to /s, in a loop
  const { rewrites } = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'))
  const crawlers = rewrites.find((r) => r.source === '/s' && r.has).has.find((h) => h.key === 'user-agent')
  it.each(/\(\?:(.*)\)/.exec(crawlers.value)[1].split('|'))('answers %s when /s?id= is rewritten here', async (ua) => {
    mockSupabase.single.mockResolvedValueOnce(share(SAMPLE_EVENTS))
    await get(`Mozilla/5.0 (compatible; ${ua}/1.0)`)
    expect(res.statusCode).toBe(200)
  })
})
