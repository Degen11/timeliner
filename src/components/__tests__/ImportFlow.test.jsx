import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { TooltipProvider } from '@/components/ui/Tooltip'

// Store mock: the import screens read draftText and the event actions through
// individual selectors, and getState() for duplicate detection.
let state
const makeState = (overrides = {}) => ({
  draftText: 'In 1990 Ana moved to Lisbon. In 1995 she started a bakery.',
  events: [],
  timelines: [{ id: 'tl_1', name: 'Mine' }],
  activeTimelineId: 'tl_1',
  photoMap: {},
  setDraftText: vi.fn((t) => { state.draftText = t }),
  setEvents: vi.fn(),
  appendEvents: vi.fn(() => ({ duplicatesSkipped: 0 })),
  addToPhotoMap: vi.fn(),
  createNewTimeline: vi.fn(),
  showToast: vi.fn(),
  ...overrides,
})
vi.mock('@/store/useTimelineStore', () => {
  const hook = (selector) => selector(state)
  hook.getState = () => state
  return { default: hook }
})
vi.mock('@/lib/photoSync', () => ({ getRemotePhotoUrl: vi.fn(() => Promise.resolve(null)) }))

import { PARSE_CHUNK_SIZE } from '@/utils/constants'
import ImportFlow from '../import/ImportFlow'

const PARSED = [
  { id: 'evt_a', title: 'Moved to Lisbon', dateStart: '1990', datePrecision: 'year', people: ['Ana'], tags: [], photos: [], flagged: false },
  { id: 'evt_b', title: 'Opened a bakery', dateStart: '1995', datePrecision: 'year', people: ['Ana'], tags: [], photos: [], flagged: false },
]

const renderFlow = (props) => {
  const onClose = vi.fn()
  const onRenameTimeline = vi.fn()
  render(
    <ImportFlow open onClose={onClose} timelineName="Untitled timeline" onRenameTimeline={onRenameTimeline} {...props} />,
    { wrapper: TooltipProvider }
  )
  return { onClose, onRenameTimeline }
}
const press = (name) => fireEvent.click(screen.getByRole('button', { name }))

beforeEach(() => {
  state = makeState()
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
    ok: true,
    json: () => Promise.resolve({ events: PARSED, truncated: false }),
  })))
})

afterEach(() => {
  vi.unstubAllGlobals()
})

// Checking only starts once the whole text has been read
const waitForConfirm = (name = 'Add 2 events') => screen.findByRole('button', { name }, { timeout: 5000 })

async function parseAndOpenReview() {
  press('Make my timeline')
  return waitForConfirm()
}

describe('ImportFlow check step', () => {
  it('does not commit parsed events until the review is confirmed', async () => {
    renderFlow()
    const confirm = await parseAndOpenReview()
    expect(fetch).toHaveBeenCalledWith('/api/parse', expect.objectContaining({ method: 'POST' }))
    expect(state.setEvents).not.toHaveBeenCalled()
    expect(state.appendEvents).not.toHaveBeenCalled()

    fireEvent.click(confirm)
    expect(state.setEvents).toHaveBeenCalledWith(PARSED)
    expect(state.appendEvents).not.toHaveBeenCalled()
  })

  it('commits only the events left included', async () => {
    renderFlow()
    await parseAndOpenReview()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Keep Moved to Lisbon' }))
    press('Add 1 event')
    expect(state.setEvents).toHaveBeenCalledWith([PARSED[1]])
  })

  it('commits nothing when going back to the text', async () => {
    renderFlow()
    await parseAndOpenReview()
    fireEvent.click(screen.getByRole('button', { name: /Back to my text/ }))
    expect(screen.queryByRole('button', { name: /Add 2 events/ })).toBeNull()
    expect(screen.getByRole('textbox', { name: /Text/ })).toHaveValue(state.draftText)
    expect(state.setEvents).not.toHaveBeenCalled()
    expect(state.appendEvents).not.toHaveBeenCalled()
  })

  it('appends instead of replacing when the timeline already has events', async () => {
    state = makeState({
      events: [{ id: 'evt_old', title: 'Born', dateStart: '1970', people: [], tags: [], photos: [] }],
    })
    renderFlow()
    fireEvent.click(await parseAndOpenReview())
    expect(state.appendEvents).toHaveBeenCalledWith(PARSED, { keepDuplicates: true })
    expect(state.setEvents).not.toHaveBeenCalled()
  })
})

function ndjson(lines) {
  const bytes = new TextEncoder().encode(lines.map((l) => JSON.stringify(l)).join('\n') + '\n')
  let sent = false
  return {
    ok: true,
    headers: { get: () => 'application/x-ndjson' },
    body: {
      getReader: () => ({
        read: () => {
          if (sent) return Promise.resolve({ value: undefined, done: true })
          sent = true
          return Promise.resolve({ value: bytes, done: false })
        },
      }),
    },
  }
}

describe('ImportFlow streaming', () => {
  it('fills the review from a streamed reply', async () => {
    fetch.mockImplementation(() => Promise.resolve(ndjson([
      ...PARSED.map((event) => ({ type: 'event', event })),
      { type: 'done', truncated: false, count: 2 },
    ])))
    renderFlow()
    const confirm = await parseAndOpenReview()
    expect(JSON.parse(fetch.mock.calls[0][1].body).stream).toBe(true)
    fireEvent.click(confirm)
    expect(state.setEvents).toHaveBeenCalledWith(PARSED)
  })

  it('splits long text into several requests and drops an event found twice', async () => {
    const paragraph = 'In 1990 Ana moved to Lisbon and worked in a small bakery near the river. '.repeat(20)
    state = makeState({ draftText: Array.from({ length: 60 }, () => paragraph).join('\n\n') })
    let call = 0
    fetch.mockImplementation(() => {
      call++
      // Every part "finds" Lisbon; only the first part also finds the bakery
      const events = [{ ...PARSED[0], id: `evt_lisbon_${call}` }]
      if (call === 1) events.push(PARSED[1])
      return Promise.resolve(ndjson([
        ...events.map((event) => ({ type: 'event', event })),
        { type: 'done', truncated: false, count: events.length },
      ]))
    })
    renderFlow()
    const confirm = await parseAndOpenReview()
    expect(fetch.mock.calls.length).toBeGreaterThan(1)
    for (const [, init] of fetch.mock.calls) {
      expect(JSON.parse(init.body).text.length).toBeLessThanOrEqual(40_000)
    }
    fireEvent.click(confirm)
    expect(state.setEvents.mock.calls[0][0].map((e) => e.title)).toEqual(['Moved to Lisbon', 'Opened a bakery'])
  })

  it('shows the error when every part fails', async () => {
    fetch.mockImplementation(() => Promise.resolve({
      ok: false,
      status: 429,
      json: () => Promise.resolve({ error: 'Rate limit exceeded. Try again in 30 seconds.' }),
    }))
    renderFlow()
    press('Make my timeline')
    expect(await screen.findByText(/Try again in 30 seconds/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(state.setEvents).not.toHaveBeenCalled()
  })
})

describe('ImportFlow other endings', () => {
  it('asks for text instead of sending an empty request', () => {
    state = makeState({ draftText: '  ' })
    renderFlow()
    press('Make my timeline')
    expect(screen.getByRole('alert')).toHaveTextContent('Paste some text first')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('says so when the text has no dates', async () => {
    fetch.mockImplementation(() => Promise.resolve(ndjson([{ type: 'done', truncated: false, count: 0 }])))
    renderFlow()
    press('Make my timeline')
    expect(await screen.findByRole('heading', { name: 'No dates in there' })).toBeInTheDocument()
  })

  it('names a first timeline after its events', async () => {
    const { onRenameTimeline } = renderFlow()
    fireEvent.click(await parseAndOpenReview())
    await screen.findByRole('heading', { name: 'Your timeline is ready' })
    expect(onRenameTimeline).toHaveBeenCalledTimes(1)
  })

  it('keeps a name someone chose', async () => {
    const { onRenameTimeline } = renderFlow({ timelineName: 'Grandpa' })
    fireEvent.click(await parseAndOpenReview())
    await screen.findByRole('heading', { name: 'Your timeline is ready' })
    expect(onRenameTimeline).not.toHaveBeenCalled()
  })

  it('goes back for the part that failed and keeps what was picked', async () => {
    // Two chunks: the second one fails the first time
    state.draftText = `In 1990 Ana moved to Lisbon. ${'a '.repeat(PARSE_CHUNK_SIZE / 2)}\n\nIn 1995 she started a bakery.`
    let down = true
    vi.stubGlobal('fetch', vi.fn(async (_url, { body }) => {
      const isSecond = JSON.parse(body).text.includes('1995')
      if (isSecond && down) return { ok: false, status: 502, json: async () => ({ error: 'No answer. Please try again.' }) }
      return { ok: true, json: async () => ({ events: [PARSED[isSecond ? 1 : 0]], truncated: false }) }
    }))
    renderFlow()
    press('Make my timeline')
    await waitForConfirm('Add 1 event')
    expect(screen.getByText(/1 part of your text couldn’t be read/)).toBeInTheDocument()

    down = false
    press('Read the missing part')
    await waitForConfirm('Add 2 events')
    expect(screen.queryByText(/couldn’t be read/)).not.toBeInTheDocument()
  })
})
