import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import YearRangeFilter from '@/components/filters/YearRangeFilter'
import DatePicker from '@/components/shared/DatePicker'

const events = [
  { id: 'evt_a', dateStart: '1867-11-07' },
  { id: 'evt_b', dateStart: '1934-07-04' },
]

describe('Exact dates', () => {
  it('opens the date pickers in a popover that stays tappable inside the phone drawer', () => {
    render(<YearRangeFilter events={events} dateFrom="" dateTo="" onChange={() => {}} />)
    expect(screen.queryByText('Any date')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Exact dates' }))
    expect(screen.getAllByText('Any date')).toHaveLength(2)
    // The drawer sets pointer-events: none on the body, which portaled popovers inherit
    expect(screen.getByRole('dialog')).toHaveClass('pointer-events-auto')
  })

  it('opens the calendars at the first and last event instead of today', () => {
    const withRange = [...events, { id: 'evt_c', dateStart: '1920', dateEnd: '1936' }]
    render(<YearRangeFilter events={withRange} dateFrom="" dateTo="" onChange={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Exact dates' }))
    const [from, to] = screen.getAllByText('Any date')
    fireEvent.click(from)
    expect(screen.getByRole('button', { name: 'November 1867' })).toBeInTheDocument()
    fireEvent.click(from)
    fireEvent.click(to)
    expect(screen.getByRole('button', { name: 'December 1936' })).toBeInTheDocument()
  })

  it('keeps the whole year when only a year is picked', () => {
    const onChange = vi.fn()
    render(<YearRangeFilter events={events} dateFrom="" dateTo="1880-05-03" onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: 'Exact dates' }))
    fireEvent.click(screen.getByText('May 3, 1880'))
    fireEvent.click(screen.getByRole('button', { name: 'May 1880' }))
    fireEvent.click(screen.getByRole('button', { name: '1880' }))
    fireEvent.click(screen.getByRole('button', { name: '1884' }))
    fireEvent.click(screen.getByRole('button', { name: 'Use 1884' }))
    expect(onChange).toHaveBeenCalledWith('dateTo', '1884')
  })
})

describe('DatePicker', () => {
  it('saves just the year with the Use button', () => {
    const onChange = vi.fn()
    render(<DatePicker value="1880" precision="year" onChange={onChange} />)
    fireEvent.click(screen.getByText('1880'))
    fireEvent.click(screen.getByRole('button', { name: '1884' }))
    fireEvent.click(screen.getByRole('button', { name: 'Use 1884' }))
    expect(onChange).toHaveBeenCalledWith('1884-01-01', 'year')
  })
})
