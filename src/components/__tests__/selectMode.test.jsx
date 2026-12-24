import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { TooltipProvider } from '@/components/ui/Tooltip'
import EventCard from '../timeline/EventCard'
import useTimelineStore from '@/store/useTimelineStore'

const EVENT = {
  id: 'evt_1', title: 'First job', description: null, dateStart: '1994', dateEnd: null, dateRaw: null,
  datePrecision: 'year', flagged: false, flagReason: null, people: ['Tom'], location: null, tags: ['work'],
  photos: [], recurrence: null, attachments: [],
}

const show = (props) =>
  render(<TooltipProvider><EventCard event={EVENT} editable {...props} /></TooltipProvider>)

describe('touch select mode', () => {
  afterEach(() => {
    cleanup()
    useTimelineStore.setState({ detailEvent: null })
  })

  it.each([false, true])('a tap picks the card instead of opening it (compact: %s)', (compact) => {
    const onSelect = vi.fn()
    show({ compact, onSelect, isSelected: false })
    const card = screen.getByRole('button', { name: 'Select First job' })
    expect(card.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(card)
    expect(onSelect).toHaveBeenCalledWith('evt_1')
    expect(useTimelineStore.getState().detailEvent).toBeNull()
  })

  it('a tap on a person inside the card picks it too, without filtering', () => {
    const onSelect = vi.fn()
    show({ onSelect })
    fireEvent.click(screen.getByText('Tom'))
    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(useTimelineStore.getState().filters.people).toEqual([])
  })

  it('opens the card otherwise', () => {
    show({})
    fireEvent.click(screen.getByRole('button', { name: 'View details for First job' }))
    expect(useTimelineStore.getState().detailEvent?.id).toBe('evt_1')
  })
})
