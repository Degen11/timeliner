import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, render as rtlRender, screen, fireEvent } from '@testing-library/react'
import { TooltipProvider } from '@/components/ui/Tooltip'

vi.mock('@/utils/haptics', () => ({ haptic: vi.fn() }))
vi.mock('@/lib/photoSync', () => ({ getRemotePhotoUrl: vi.fn(() => Promise.resolve(null)), uploadPhotos: vi.fn(), deleteRemotePhoto: vi.fn() }))

import useTimelineStore from '@/store/useTimelineStore'
import AddEventModal from '../timeline/AddEventModal'
import EditEventModal from '../timeline/EditEventModal'
import InsightsPanel from '../timeline/InsightsPanel'
import SearchInput from '../filters/SearchInput'

const render = (ui) => rtlRender(ui, { wrapper: TooltipProvider })
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const ev = (over = {}) => ({
  id: 'e1', title: 'Moved', description: null, dateStart: '1990', dateEnd: null, dateRaw: null, datePrecision: 'year',
  people: [], tags: [], photos: [], attachments: [], recurrence: null, flagged: false, flagReason: null, location: null, ...over,
})
const saved = () => useTimelineStore.getState().events

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  useTimelineStore.setState({ events: [], timelines: [{ id: 'tl_1', name: 'T', events: [] }], activeTimelineId: 'tl_1', _hydrating: false, showToast: vi.fn() })
})
afterEach(() => vi.useRealTimers())

describe('saving an event takes everything that was typed', () => {
  const fill = () => {
    type(/^Title/, 'Moved')
    type(/^When/, '1990')
  }

  it('keeps a place without waiting for the field to lose focus', () => {
    render(<AddEventModal open onClose={() => {}} />)
    fill()
    type('Where', 'Lisbon')
    fireEvent.click(screen.getByRole('button', { name: 'Add event' }))
    expect(saved()[0].location).toBe('Lisbon')
  })

  it('keeps a link that was typed but not added, as one that opens', () => {
    render(<AddEventModal open onClose={() => {}} />)
    fill()
    fireEvent.click(screen.getByRole('button', { name: /Links & attachments/ }))
    const url = screen.getByLabelText('Attachment URL')
    act(() => url.focus())
    type('Attachment URL', 'example.com/letter')
    act(() => screen.getByRole('button', { name: 'Add event' }).focus())
    fireEvent.click(screen.getByRole('button', { name: 'Add event' }))
    expect(saved()[0].attachments).toEqual([{ type: 'link', url: 'https://example.com/letter', label: undefined }])
  })

  it('says so when a link can’t be read, and doesn’t save without it', () => {
    render(<AddEventModal open onClose={() => {}} />)
    fill()
    fireEvent.click(screen.getByRole('button', { name: /Links & attachments/ }))
    type('Attachment URL', 'my scanned letter')
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(screen.getByRole('alert')).toHaveTextContent('That isn’t a web address')
    expect(screen.getByLabelText('Attachment URL')).toBeInvalid()
  })

  it('saves with Ctrl+Enter from the link field', async () => {
    render(<AddEventModal open onClose={() => {}} />)
    fill()
    fireEvent.click(screen.getByRole('button', { name: /Links & attachments/ }))
    act(() => screen.getByLabelText('Attachment URL').focus())
    type('Attachment URL', 'example.com')
    fireEvent.keyDown(document.activeElement, { key: 'Enter', code: 'Enter', ctrlKey: true })
    await act(() => vi.advanceTimersByTimeAsync(50))
    expect(saved()[0].attachments).toHaveLength(1)
  })
})

it('leaves names with a comma alone when an event is edited', () => {
  const event = ev({ people: ['Martin Luther King, Jr.', 'Ada'] })
  useTimelineStore.setState({ events: [event] })
  render(<EditEventModal event={event} onClose={() => {}} />)
  type(/^Title/, 'Marched')
  fireEvent.click(screen.getByRole('button', { name: /^Save/ }))
  expect(saved()[0]).toMatchObject({ title: 'Marched', people: ['Martin Luther King, Jr.', 'Ada'] })
})

it('adds a suggestion once, however often its button is pressed', () => {
  useTimelineStore.setState({
    events: [ev()], insightsPanelOpen: true, insightsLoading: false, insightsError: null, dismissedInsightIds: [],
    insightsData: { insights: [{ id: 'ins_1', type: 'gap', title: 'Gap', suggestedEvent: { title: 'School', dateStart: '1985' } }] },
  })
  render(<InsightsPanel />)
  const add = screen.getByRole('button', { name: 'Add to timeline' })
  fireEvent.click(add)
  fireEvent.click(add)
  expect(saved().filter((e) => e.title === 'School')).toHaveLength(1)
})

describe('SearchInput', () => {
  it('doesn’t bring a search back after it was cleared', () => {
    const onChange = vi.fn()
    const { rerender } = render(<SearchInput value="" onChange={onChange} />)
    const input = screen.getByLabelText('Search events')
    act(() => input.focus())
    fireEvent.change(input, { target: { value: 'boat' } })
    act(() => vi.advanceTimersByTime(300))
    expect(onChange).toHaveBeenLastCalledWith('boat')
    rerender(<SearchInput value="boat" onChange={onChange} />)
    // "Clear all" takes the focus, then empties the filter
    act(() => input.blur())
    rerender(<SearchInput value="" onChange={onChange} />)
    act(() => vi.advanceTimersByTime(300))
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('applies what was typed as soon as the field is left', () => {
    const onChange = vi.fn()
    render(<SearchInput value="" onChange={onChange} />)
    const input = screen.getByLabelText('Search events')
    act(() => input.focus())
    fireEvent.change(input, { target: { value: 'boat' } })
    act(() => input.blur())
    expect(onChange).toHaveBeenCalledWith('boat')
    act(() => vi.advanceTimersByTime(300))
    expect(onChange).toHaveBeenCalledTimes(1)
  })
})
