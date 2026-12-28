// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('../_rateLimit.js', () => ({
  getClientIP: vi.fn(() => '127.0.0.1'),
  limitRequest: vi.fn(() => ({ allowed: true, remaining: 4 })),
  applySecurityHeaders: vi.fn(),
  applyCorsHeaders: vi.fn(),
}))

import handler from '../analyze.js'
import { limitRequest } from '../_rateLimit.js'

// ─── Helpers ─────────────────────────────────────────────

function makeReq(method, body, headers = {}) {
  return { method, body, headers: { 'content-type': 'application/json', ...headers }, query: {} }
}

function makeRes() {
  const res = { statusCode: 200, headers: {}, body: null }
  res.status = vi.fn((code) => { res.statusCode = code; return res })
  res.json = vi.fn((data) => { res.body = data; return res })
  res.setHeader = vi.fn((k, v) => { res.headers[k.toLowerCase()] = v })
  res.end = vi.fn(() => res)
  return res
}

const SAMPLE_EVENTS = [
  { title: 'Born', description: 'Birth event', dateStart: '1950-01-01', dateEnd: null, tags: ['family'], people: ['James'], location: '' },
  { title: 'Graduated', description: null, dateStart: '1972-06-01', dateEnd: null, tags: ['education'], people: ['James'], location: 'Boston' },
]

// ─── Tests ───────────────────────────────────────────────

describe('analyze.js handler', () => {
  let res

  beforeEach(() => {
    res = makeRes()
    vi.stubGlobal('fetch', vi.fn())
    process.env.ANTHROPIC_API_KEY = 'test-key'
    limitRequest.mockReturnValue({ allowed: true, remaining: 4 })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    delete process.env.ANTHROPIC_API_KEY
  })

  it('returns 405 for non-POST methods', async () => {
    await handler(makeReq('GET', null), res)
    expect(res.statusCode).toBe(405)
    expect(res.body).toEqual({ error: 'Method not allowed' })
  })

  it('returns 204 for OPTIONS preflight', async () => {
    await handler(makeReq('OPTIONS', null), res)
    expect(res.statusCode).toBe(204)
  })

  it('returns 400 when events is missing', async () => {
    await handler(makeReq('POST', {}), res)
    expect(res.statusCode).toBe(400)
    expect(res.body.error).toMatch(/Events array/)
  })

  it('returns 400 when events is an empty array', async () => {
    await handler(makeReq('POST', { events: [] }), res)
    expect(res.statusCode).toBe(400)
    expect(res.body.error).toMatch(/Events array/)
  })

  it('returns 400 when events exceeds the 500-item limit', async () => {
    const tooMany = Array.from({ length: 501 }, (_, i) => ({ title: `Event ${i}`, dateStart: `2000-01-0${i % 9 + 1}` }))
    await handler(makeReq('POST', { events: tooMany }), res)
    expect(res.statusCode).toBe(400)
    expect(res.body.error).toMatch(/up to 500 events/)
  })

  it('returns 429 when rate limited', async () => {
    limitRequest.mockReturnValue({ allowed: false, remaining: 0, retryAfter: 120 })
    await handler(makeReq('POST', { events: SAMPLE_EVENTS }), res)
    expect(res.statusCode).toBe(429)
    expect(res.headers['retry-after']).toBe(120)
  })

  it('returns 500 when ANTHROPIC_API_KEY is absent', async () => {
    delete process.env.ANTHROPIC_API_KEY
    await handler(makeReq('POST', { events: SAMPLE_EVENTS }), res)
    expect(res.statusCode).toBe(500)
  })

  it('returns 502 when Claude API returns a non-OK response', async () => {
    fetch.mockResolvedValueOnce({ ok: false, text: async () => 'upstream error' })
    await handler(makeReq('POST', { events: SAMPLE_EVENTS }), res)
    expect(res.statusCode).toBe(502)
    expect(res.body.error).toMatch(/couldn’t get an answer/)
  })

  it('returns 502 when Claude returns no content', async () => {
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ content: [] }),
    })
    await handler(makeReq('POST', { events: SAMPLE_EVENTS }), res)
    expect(res.statusCode).toBe(502)
    expect(res.body.error).toMatch(/got no answer back/)
  })

  it('returns 502 when Claude response is not valid JSON', async () => {
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ content: [{ text: '<<not json>>' }] }),
    })
    await handler(makeReq('POST', { events: SAMPLE_EVENTS }), res)
    expect(res.statusCode).toBe(502)
    expect(res.body.error).toMatch(/garbled/)
  })

  it('returns 200 with normalized insights on success', async () => {
    const mockInsights = [
      { type: 'gap', severity: 'high', title: 'Gap: 1950–1972', description: 'No events for 22 years.' },
    ]
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        content: [{ text: JSON.stringify({ insights: mockInsights }) }],
        usage: { input_tokens: 100, output_tokens: 50, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
      }),
    })

    await handler(makeReq('POST', { events: SAMPLE_EVENTS }), res)

    expect(res.statusCode).toBe(200)
    expect(res.body.insights).toHaveLength(1)
    expect(res.body.insights[0].type).toBe('gap')
    expect(res.body.insights[0].id).toMatch(/^ins_/)
  })

  it('assigns sequential ids to each insight', async () => {
    const mockInsights = [
      { type: 'gap', severity: 'low', title: 'Gap A', description: '' },
      { type: 'missing_context', severity: 'medium', title: 'Missing B', description: '' },
    ]
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        content: [{ text: JSON.stringify({ insights: mockInsights }) }],
        usage: { input_tokens: 10, output_tokens: 10 },
      }),
    })

    await handler(makeReq('POST', { events: SAMPLE_EVENTS }), res)

    const ids = res.body.insights.map((i) => i.id)
    expect(ids[0]).toMatch(/^ins_\d+_0$/)
    expect(ids[1]).toMatch(/^ins_\d+_1$/)
  })

  it('returns usage stats in the response', async () => {
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        content: [{ text: '{"insights":[]}' }],
        usage: { input_tokens: 200, output_tokens: 80, cache_read_input_tokens: 150, cache_creation_input_tokens: 0 },
      }),
    })

    await handler(makeReq('POST', { events: SAMPLE_EVENTS }), res)

    expect(res.body.usage).toMatchObject({
      inputTokens: 200,
      outputTokens: 80,
      cacheRead: 150,
    })
  })

  it('strips event fields beyond the defined limits before sending to Claude', async () => {
    // Verify that oversized fields are truncated by checking Claude is called with a body
    let calledBody
    fetch.mockImplementation(async (_url, opts) => {
      calledBody = JSON.parse(opts.body)
      return { ok: true, json: async () => ({ content: [{ text: '{"insights":[]}' }], usage: {} }) }
    })

    const longEvents = [{ title: 'X'.repeat(500), description: 'D'.repeat(400), dateStart: '2000-01-01', tags: [], people: [], location: 'L'.repeat(200) }]
    await handler(makeReq('POST', { events: longEvents }), res)

    const sentEvent = JSON.parse(calledBody.messages[0].content.split('\n\n')[1])[0]
    expect(sentEvent.title.length).toBeLessThanOrEqual(200)
    expect(sentEvent.description.length).toBeLessThanOrEqual(300)
    expect(sentEvent.location.length).toBeLessThanOrEqual(100)
  })

  it('caps tag, people and date string lengths before sending to Claude', async () => {
    let calledBody
    fetch.mockImplementation(async (_url, opts) => {
      calledBody = JSON.parse(opts.body)
      return { ok: true, json: async () => ({ content: [{ text: '{"insights":[]}' }], usage: {} }) }
    })

    const huge = 'Z'.repeat(100_000)
    const events = [{ title: 'T', dateStart: huge, dateEnd: huge, tags: [huge, 42], people: Array(20).fill(huge) }]
    await handler(makeReq('POST', { events }), res)

    const sentEvent = JSON.parse(calledBody.messages[0].content.split('\n\n')[1])[0]
    expect(sentEvent.dateStart.length).toBeLessThanOrEqual(10)
    expect(sentEvent.dateEnd.length).toBeLessThanOrEqual(10)
    expect(sentEvent.tags).toEqual(['Z'.repeat(100), '42'])
    expect(sentEvent.people).toHaveLength(10)
    expect(sentEvent.people.every((p) => p.length <= 100)).toBe(true)
    expect(calledBody.messages[0].content.length).toBeLessThan(5_000)
  })

  const answer = (text) =>
    fetch.mockResolvedValue({ ok: true, json: async () => ({ content: [{ type: 'text', text }], usage: {} }) })

  it('drops suggestions the timeline couldn’t hold', async () => {
    answer(JSON.stringify({
      insights: [
        null,
        { type: 'gap', description: 'no title' },
        { type: 'gap', title: 'Bad dates', suggestedEvent: { title: 'X', dateStart: '1990-02-31' } },
        { type: 'gap', title: 'Good', dateStart: '1990', suggestedEvent: { title: ' Y ', dateStart: '1990', dateEnd: 'later', datePrecision: 'century', people: ['Ada', 4], tags: 'x', location: 7 } },
        {
          type: 'inconsistency', title: 'Fixes', suggestedFixes: [
            { eventTitle: 'Born', field: 'id', newValue: 'evt_1' },
            { eventTitle: 'Born', field: 'dateStart', newValue: 'soon' },
            { eventTitle: 'Born', field: 'dateStart', newValue: '1951-02', datePrecision: 'month' },
            { eventTitle: 'Born', field: 'location' },
          ],
        },
      ],
    }))
    await handler(makeReq('POST', { events: SAMPLE_EVENTS }), res)
    const { insights } = res.body
    expect(insights.map((i) => i.title)).toEqual(['Bad dates', 'Good', 'Fixes'])
    expect(insights[0].suggestedEvent).toBeUndefined()
    expect(insights[1].suggestedEvent).toEqual({
      title: 'Y', description: null, dateStart: '1990', dateEnd: null, datePrecision: 'year', people: ['Ada'], tags: [], location: null,
    })
    expect(insights[2].suggestedFixes).toEqual([
      { eventTitle: 'Born', field: 'dateStart', oldValue: null, newValue: '1951-02', datePrecision: 'month' },
      { eventTitle: 'Born', field: 'location', oldValue: null, newValue: null },
    ])
  })

  it('keeps the finished insights when the answer was cut short', async () => {
    answer('{ "insights": [{ "type": "gap", "title": "Whole" }, { "type": "gap", "title": "Cut o')
    await handler(makeReq('POST', { events: SAMPLE_EVENTS }), res)
    expect(res.statusCode).toBe(200)
    expect(res.body.insights.map((i) => i.title)).toEqual(['Whole'])
  })

  it('handles markdown-fenced JSON from Claude', async () => {
    const fenced = '```json\n{"insights":[{"type":"gap","severity":"low","title":"No gap"}]}\n```'
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ content: [{ text: fenced }], usage: {} }),
    })

    await handler(makeReq('POST', { events: SAMPLE_EVENTS }), res)
    expect(res.statusCode).toBe(200)
    expect(res.body.insights[0].type).toBe('gap')
  })
})
