// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'

const { mockSupabase } = vi.hoisted(() => {
  const chain = { from: vi.fn(), select: vi.fn(), eq: vi.fn(), single: vi.fn() }
  chain.from.mockReturnValue(chain)
  chain.select.mockReturnValue(chain)
  chain.eq.mockReturnValue(chain)
  chain.single.mockResolvedValue({ data: null, error: null })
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
  limitRequest: vi.fn(() => ({ allowed: true, remaining: 59 })),
  applySecurityHeaders: vi.fn(),
}))

vi.mock('@vercel/og', () => ({
  ImageResponse: vi.fn(function ImageResponse(tree, options) {
    this.tree = tree
    this.options = options
    this.arrayBuffer = async () => new Uint8Array([137, 80, 78, 71]).buffer
  }),
}))

import handler, { describeDates, pickCardEvents, getDateSpan, buildShareImageTree } from '../og.js'
import { limitRequest } from '../_rateLimit.js'
import { ImageResponse } from '@vercel/og'

function makeReq(query = {}, method = 'GET') {
  return { method, query, headers: { host: 'timeliner.app' } }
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

function collectText(node) {
  if (node === null || node === undefined) return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  const c = node.props?.children
  return (Array.isArray(c) ? c : [c]).map(collectText).join(' ')
}

describe('og helpers', () => {
  it('leads with the year and keeps the rest for the card', () => {
    expect(describeDates([
      { dateStart: '1962' },
      { dateStart: '1984-08' },
      { dateStart: '2019-09-07' },
      { dateStart: null },
      { dateStart: '1950', datePrecision: 'decade' },
      { dateStart: '1946', datePrecision: 'approximate' },
    ])).toEqual([
      { lead: '1962', detail: '' },
      { lead: '1984', detail: 'August' },
      { lead: '2019', detail: 'September 7' },
      { lead: '', detail: '' },
      { lead: '1950s', detail: '' },
      { lead: '1946', detail: 'About 1946' },
    ])
  })

  it('leads with months when every card is in the same year', () => {
    expect(describeDates([{ dateStart: '2024-01-09' }, { dateStart: '2024-04' }])).toEqual([
      { lead: 'Jan', detail: 'January 9' },
      { lead: 'Apr', detail: 'April' },
    ])
  })

  it('picks the first, last and evenly spaced dated events between', () => {
    const events = [
      { title: 'C', dateStart: '2000' },
      { title: 'A', dateStart: '1950' },
      { title: 'E', dateStart: '2020' },
      { title: 'B', dateStart: '1970' },
      { title: 'D', dateStart: '2010' },
      { title: 'Undated' },
    ]
    expect(pickCardEvents(events).map((e) => e.title)).toEqual(['A', 'B', 'D', 'E'])
  })

  it('fills with undated events when there are too few dated ones', () => {
    const events = [{ title: 'Undated' }, { title: 'Dated', dateStart: '1990' }]
    expect(pickCardEvents(events).map((e) => e.title)).toEqual(['Dated', 'Undated'])
    expect(pickCardEvents(null)).toEqual([])
  })

  it('builds a year span', () => {
    expect(getDateSpan([{ dateStart: '1962-03' }, { dateStart: '2019' }, {}])).toBe('1962 – 2019')
    expect(getDateSpan([{ dateStart: '1825' }])).toBe('1825')
    expect(getDateSpan([])).toBe('')
  })

  it('never leaves an empty children array on a node (Satori rejects it)', () => {
    const tree = buildShareImageTree({ title: 'T', eventCount: 1, span: '', cards: [{ lead: '', detail: '', title: 'x' }] })
    const walk = (n) => {
      if (!n || typeof n !== 'object') return
      expect(Array.isArray(n.props.children) && n.props.children.length === 0).toBe(false)
      const c = n.props.children
      ;(Array.isArray(c) ? c : [c]).forEach(walk)
    }
    walk(tree)
  })

  it('sets the box model and positioning on every box, not leaving them to Satori', () => {
    const tree = buildShareImageTree({ title: 'T', eventCount: 1, span: '1990', cards: [{ lead: '1990', detail: 'May', title: 'x' }] })
    const positions = []
    const walk = (n) => {
      if (!n || typeof n !== 'object' || n.type === 'img') return
      expect(n.props.style.boxSizing).toBe('border-box')
      positions.push(n.props.style.position)
      const c = n.props.children
      ;(Array.isArray(c) ? c : [c]).forEach(walk)
    }
    walk(tree)
    expect(positions.filter((p) => p === 'absolute')).toHaveLength(1)
    expect(positions.every((p) => p === 'relative' || p === 'absolute')).toBe(true)
  })
})

describe('GET /api/og', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    limitRequest.mockReturnValue({ allowed: true, remaining: 59 })
    mockSupabase.from.mockReturnValue(mockSupabase)
    mockSupabase.select.mockReturnValue(mockSupabase)
    mockSupabase.eq.mockReturnValue(mockSupabase)
    mockSupabase.single.mockResolvedValue({ data: null, error: null })
  })

  it('rejects a missing or oversized id with 400', async () => {
    const res = makeRes()
    await handler(makeReq({}), res)
    expect(res.statusCode).toBe(400)

    const res2 = makeRes()
    await handler(makeReq({ id: 'x'.repeat(21) }), res2)
    expect(res2.statusCode).toBe(400)
  })

  it('rejects non-GET methods with 405', async () => {
    const res = makeRes()
    await handler(makeReq({ id: 'abc' }, 'POST'), res)
    expect(res.statusCode).toBe(405)
  })

  it('returns 429 with Retry-After when rate limited', async () => {
    limitRequest.mockReturnValue({ allowed: false, retryAfter: 30 })
    const res = makeRes()
    await handler(makeReq({ id: 'abc' }), res)
    expect(res.statusCode).toBe(429)
    expect(res.headers['retry-after']).toBe(30)
  })

  it('redirects to the static image when the share does not exist', async () => {
    const res = makeRes()
    await handler(makeReq({ id: 'missing' }), res)
    expect(res.statusCode).toBe(302)
    expect(res.headers.location).toMatch(/^\/og-image\.png/)
  })

  it('redirects to the static image when the share has expired', async () => {
    mockSupabase.single.mockResolvedValue({
      data: { data: { events: [] }, meta: { title: 'Old' }, expires_at: '2000-01-01T00:00:00Z' },
      error: null,
    })
    const res = makeRes()
    await handler(makeReq({ id: 'expired' }), res)
    expect(res.statusCode).toBe(302)
  })

  it('caches the fallback for a missing share but not for a database failure', async () => {
    const missing = makeRes()
    await handler(makeReq({ id: 'gone' }), missing)
    expect(missing.headers['cache-control']).toContain('s-maxage=86400')

    mockSupabase.single.mockResolvedValue({ data: null, error: { code: '57014', message: 'statement timeout' } })
    const failed = makeRes()
    await handler(makeReq({ id: 'gone' }), failed)
    expect(failed.statusCode).toBe(302)
    expect(failed.headers['cache-control']).toBe('no-store')
  })

  it('draws an image once per instance, until the share expires', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-01-01') })
    try {
      mockSupabase.single.mockResolvedValue({
        data: { data: { events: [{ title: 'A', dateStart: '1990' }] }, meta: { title: 'T' }, expires_at: '2026-01-31T00:00:00Z' },
        error: null,
      })
      await handler(makeReq({ id: 'repeat' }), makeRes())
      const again = makeRes()
      await handler(makeReq({ id: 'repeat' }), again)
      expect(again.statusCode).toBe(200)
      expect(ImageResponse).toHaveBeenCalledTimes(1)
      expect(mockSupabase.single).toHaveBeenCalledTimes(1)

      vi.setSystemTime(new Date('2026-02-01'))
      const late = makeRes()
      await handler(makeReq({ id: 'repeat' }), late)
      expect(late.statusCode).toBe(302)
    } finally {
      vi.useRealTimers()
    }
  })

  it('renders a cacheable PNG with the share title and events', async () => {
    mockSupabase.single.mockResolvedValue({
      data: {
        data: { events: [{ title: 'Born in Portland', dateStart: '1962' }, { title: 'Joins the paper', dateStart: '1984-08' }] },
        meta: { title: 'A Reporter’s Life', eventCount: 2 },
        expires_at: '2999-01-01T00:00:00Z',
      },
      error: null,
    })
    const res = makeRes()
    await handler(makeReq({ id: 'abc123' }), res)

    expect(res.statusCode).toBe(200)
    expect(res.headers['content-type']).toBe('image/png')
    expect(res.headers['cache-control']).toBe('public, max-age=86400, s-maxage=31536000, stale-while-revalidate=86400')
    expect(Buffer.isBuffer(res.body)).toBe(true)

    const { tree, options } = ImageResponse.mock.instances[0]
    expect(options).toMatchObject({ width: 1200, height: 630 })
    expect(options.fonts.length).toBeGreaterThan(0)
    const text = collectText(tree)
    expect(text).toContain('A Reporter’s Life')
    expect(text).toContain('2 events · 1962 – 1984')
    expect(text).toContain('August')
    expect(text).toContain('Joins the paper')
  })
})
