import { readFileSync } from 'node:fs'
import { MemoryRouter } from 'react-router-dom'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render as rtlRender, screen, fireEvent, within } from '@testing-library/react'
import { TooltipProvider } from '@/components/ui/Tooltip'

const render = (ui) => rtlRender(ui, { wrapper: TooltipProvider })

const NO_FILTERS = { search: '', people: [], tags: [], dateFrom: '', dateTo: '' }
let state
vi.mock('@/store/useTimelineStore', () => {
  const hook = (selector) => selector(state)
  hook.getState = () => state
  return { default: hook }
})
vi.mock('@/lib/photoSync', () => ({ getRemotePhotoUrl: vi.fn(() => Promise.resolve(null)) }))

import EventCard from '../timeline/EventCard'
import VerticalView from '../timeline/VerticalView'
import GraphView from '../timeline/GraphView'
import StatsModal from '../timeline/StatsModal'
import DuplicatesModal from '../timeline/DuplicatesModal'
import EventDetailView from '../timeline/EventDetailView'
import SidebarContent from '../layout/SidebarContent'
import Landing from '../landing/Landing'
import { LANDING_FAQ } from '../landing/data'

let n = 0
const ev = (over = {}) => ({
  id: `e${++n}`, title: `Event ${n}`, description: null, dateStart: '1900', dateEnd: null, dateRaw: null,
  datePrecision: 'year', people: [], tags: [], photos: [], attachments: [], flagged: false, location: null, ...over,
})

beforeEach(() => {
  n = 0
  state = {
    events: [], timelines: [], activeTimelineId: 'tl_1', photoMap: {}, customTags: [], filters: NO_FILTERS,
    sortOrder: 'date-asc', yearJumpCounter: 0, detailEvent: null, draftText: '',
    setFilters: vi.fn(), clearFilters: vi.fn(), setSortOrder: vi.fn(), openEventDetail: vi.fn(),
    closeEventDetail: vi.fn(), mergeEvents: vi.fn(), toggleReviewMode: vi.fn(), setDraftText: vi.fn(),
  }
})

describe('EventCard under a year heading', () => {
  it.each([
    [{ dateStart: '1905-07-14', datePrecision: 'day' }, 'Jul 14'],
    [{ dateStart: '1905-07', datePrecision: 'month' }, 'Jul'],
    [{ dateStart: '1880', dateEnd: '1889' }, 'to 1889'],
    [{ dateStart: '1905' }, 'Year only'],
  ])('leads with what the heading leaves out: %o', (date, text) => {
    render(<EventCard event={ev(date)} underYear />)
    expect(screen.getByText(text)).toBeInTheDocument()
    expect(screen.queryByText(date.dateStart.slice(0, 4))).toBeNull()
  })

  it('keeps the year for approximate dates and for cards on their own', () => {
    render(<EventCard event={ev({ dateStart: '1950', datePrecision: 'approximate' })} underYear />)
    expect(screen.getByText(/1950/)).toBeInTheDocument()
    render(<EventCard event={ev({ dateStart: '1905-07-14', datePrecision: 'day' })} />)
    expect(screen.getByText('1905')).toBeInTheDocument()
  })
})

describe('VerticalView quiet years', () => {
  it('names a long gap by year and not by decade', () => {
    const events = [ev({ dateStart: '1880' }), ev({ dateStart: '1896' }), ev({ dateStart: '1898' })]
    const { unmount } = render(<VerticalView events={events} />)
    expect(screen.getAllByText(/years pass/).map((el) => el.textContent)).toEqual(['16 years pass'])
    unmount()
    render(<VerticalView events={events} groupZoom="decade" />)
    expect(screen.queryByText(/years pass/)).toBeNull()
  })
})

describe('People over time', () => {
  const events = () => [
    ev({ id: 'm', title: 'Wedding', dateStart: '1903-01', datePrecision: 'month', people: ['Ana', 'Ben'] }),
    ev({ id: 'k', title: 'Move', dateStart: '1905', people: ['Ana', 'Ben|Smith, Jr'] }),
    ev({ id: 'u', title: 'Someday', dateStart: null, people: ['Ana'] }),
  ]

  it('puts each event on every row it belongs to and opens it on click', () => {
    render(<GraphView events={events()} />)
    const dots = screen.getAllByRole('button', { name: /^Wedding, Jan(uary)? 1903, with Ana, Ben$/ })
    expect(dots).toHaveLength(2)
    expect(dots.map((d) => d.tabIndex)).toEqual([0, -1])
    fireEvent.click(dots[1])
    expect(state.openEventDetail).toHaveBeenCalledWith(expect.objectContaining({ id: 'm' }))
  })

  it('counts undated events and keeps odd characters in names', () => {
    render(<GraphView events={events()} />)
    expect(screen.getByText("1 event without a date isn't shown.")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Ana and Ben\|Smith, Jr/ })).toBeInTheDocument()
  })

  it('separates events that share a person and a date', () => {
    render(<GraphView events={[ev({ title: 'One', people: ['Ana'] }), ev({ title: 'Two', people: ['Ana'] })]} />)
    const left = (name) => parseFloat(screen.getByRole('button', { name }).style.left)
    expect(left(/^Two/) - left(/^One/)).toBeGreaterThanOrEqual(7)
  })

  it('says so when nobody has a dated event', () => {
    render(<GraphView events={[ev({ dateStart: null, people: ['Ana'] })]} />)
    expect(screen.getByText('No dates to place people on')).toBeInTheDocument()
  })
})

describe('StatsModal', () => {
  it('ranks the main person with everyone else', () => {
    const events = [ev({ people: ['Ana', 'Ben'] }), ev({ people: ['Ana'] }), ev({ people: ['Ana'] })]
    render(<StatsModal open onClose={() => {}} events={events} photoCount={0} />)
    const list = screen.getByRole('region', { name: 'Who appears most' })
    expect(within(list).getByText('of 3 events')).toBeInTheDocument()
    expect(within(list).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([
      'Ana: 3 events. Filter timeline', 'Ben: 1 event. Filter timeline',
    ])
  })
})

describe('DuplicatesModal', () => {
  it('merges into whichever title is picked', () => {
    const events = [
      ev({ id: 'a', title: 'Moved to Lima', dateStart: '2010', people: ['Ana'] }),
      ev({ id: 'b', title: 'Moved to Lima, Peru', dateStart: '2010', people: ['Ben'] }),
    ]
    render(<DuplicatesModal open onClose={() => {}} events={events} />)
    expect(screen.getByText('2 people')).toBeInTheDocument()
    for (const [title, source, target] of [['Moved to Lima', 'b', 'a'], ['Moved to Lima, Peru', 'a', 'b']]) {
      fireEvent.click(screen.getAllByRole('radio').find((r) => within(r.closest('label')).queryByText(title)))
      fireEvent.click(screen.getByRole('button', { name: 'Merge' }))
      expect(state.mergeEvents).toHaveBeenLastCalledWith(source, target)
    }
  })
})

describe('EventDetailView', () => {
  it('lists the events nearest in time, whatever the sort order', () => {
    const years = [1850, 1860, 1898, 1899, 1900, 1901, 1902, 1903, 1950]
    const events = years.map((y) => ev({ title: `In ${y}`, dateStart: String(y), people: ['Ana'] }))
    const current = events.find((e) => e.dateStart === '1900')
    state.detailEvent = current
    // Title order would put these neighbours far away
    const sequence = [current, ...events.filter((e) => e !== current).reverse()]
    render(<EventDetailView events={events} sequence={sequence} onEdit={() => {}} />)
    const section = screen.getByRole('region', { name: 'Around this time with Ana' })
    const titles = within(section).getAllByText(/^In \d+$/).map((el) => el.textContent)
    expect(titles).not.toContain('In 1850')
    expect(titles).toContain('In 1901')
    expect(titles).toEqual([...titles].sort())
    expect(within(section).getByRole('button', { name: 'See all 9' })).toBeInTheDocument()
  })

  it('says "same day" only for full dates that match', () => {
    const events = [
      ev({ dateStart: '1900-05-02', datePrecision: 'day' }),
      ev({ dateStart: '1900-05-02', datePrecision: 'day' }),
      ev({ dateStart: '1900-05-20', datePrecision: 'day' }),
    ]
    state.detailEvent = events[1]
    render(<EventDetailView events={events} />)
    expect(screen.getByText('same day')).toBeInTheDocument()
    expect(screen.getByText('same month')).toBeInTheDocument()
  })
})

describe('SidebarContent', () => {
  it.each([['unfiltered', NO_FILTERS], ['filtered', { ...NO_FILTERS, people: ['Ana'] }]])(
    'offers sorting exactly once while %s', (_, filters) => {
      state.events = [ev({ people: ['Ana'] }), ev({ people: ['Ben'] })]
      state.filters = filters
      render(<SidebarContent />)
      expect(screen.getAllByRole('combobox', { name: /^Sort order/ })).toHaveLength(1)
    })
})

describe('Landing page', () => {
  const renderLanding = () => {
    const onPaste = vi.fn()
    const onUpload = vi.fn()
    render(<MemoryRouter><Landing onPaste={onPaste} onUpload={onUpload} /></MemoryRouter>)
    return { onPaste, onUpload }
  }

  it('opens the import screens from its buttons', () => {
    const { onPaste, onUpload } = renderLanding()
    fireEvent.click(screen.getAllByRole('button', { name: 'Paste your own text' })[0])
    fireEvent.click(screen.getByRole('button', { name: 'Paste your text' }))
    expect(onPaste).toHaveBeenCalledTimes(2)
    fireEvent.click(screen.getAllByRole('button', { name: 'Upload a file' })[0])
    expect(onUpload).toHaveBeenCalledTimes(1)
  })

  it('never says how the reading is done', () => {
    renderLanding()
    expect(document.body.textContent).not.toMatch(/Claude|Anthropic|\bAI\b|API/)
  })

  it('shows the same questions as the structured data in index.html', () => {
    const html = readFileSync('index.html', 'utf8')
    const data = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])
    const faq = data['@graph'].find((n) => n['@type'] === 'FAQPage').mainEntity
    expect(faq.map((q) => ({ question: q.name, answer: q.acceptedAnswer.text }))).toEqual(LANDING_FAQ)
  })
})
