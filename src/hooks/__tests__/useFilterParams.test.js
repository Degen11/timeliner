import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook } from '@testing-library/react'

// Control the store selector and the nuqs URL state directly so we can assert
// the bidirectional mapping without a real router or the whole store.
let mockState
vi.mock('@/store/useTimelineStore', () => ({
  default: (selector) => selector(mockState),
}))

let urlState
const setUrlFilters = vi.fn()
vi.mock('nuqs', () => ({
  useQueryStates: () => [urlState, setUrlFilters],
  parseAsString: { withDefault: () => ({}) },
  parseAsArrayOf: () => ({ withDefault: () => ({}) }),
}))

import useFilterParams from '../useFilterParams'

const emptyStoreFilters = { search: '', people: [], tags: [], dateFrom: '', dateTo: '' }
const emptyUrl = { q: '', people: [], tags: [], from: '', to: '' }

beforeEach(() => {
  setUrlFilters.mockClear()
})

describe('useFilterParams', () => {
  it('hydrates store filters from URL params on mount (incl. from/to)', () => {
    const setFilters = vi.fn()
    mockState = { filters: { ...emptyStoreFilters }, setFilters }
    urlState = { ...emptyUrl, from: '1950', to: '1960', tags: ['family'] }

    renderHook(() => useFilterParams())

    expect(setFilters).toHaveBeenCalledWith(
      expect.objectContaining({ dateFrom: '1950', dateTo: '1960', tags: ['family'] })
    )
  })

  it('does not hydrate when the URL has no filter params', () => {
    const setFilters = vi.fn()
    mockState = { filters: { ...emptyStoreFilters }, setFilters }
    urlState = { ...emptyUrl }

    renderHook(() => useFilterParams())

    expect(setFilters).not.toHaveBeenCalled()
  })

  it('writes a store date-range filter out to the URL', () => {
    const setFilters = vi.fn()
    mockState = { filters: { ...emptyStoreFilters, dateFrom: '1950' }, setFilters }
    urlState = { ...emptyUrl }

    renderHook(() => useFilterParams())

    expect(setUrlFilters).toHaveBeenCalledWith(expect.objectContaining({ from: '1950' }))
  })

  it('nulls a URL param when its store filter is cleared', () => {
    mockState = { filters: { ...emptyStoreFilters, dateFrom: '1950' }, setFilters: vi.fn() }
    urlState = { ...emptyUrl, from: '1950' }
    const { rerender } = renderHook(() => useFilterParams())

    mockState = { ...mockState, filters: { ...emptyStoreFilters } }
    rerender()
    expect(setUrlFilters).toHaveBeenCalledWith(expect.objectContaining({ from: null }))
  })

  // On phones Back closes a sheet by stepping to an entry with the older URL
  it('keeps a filter picked in a sheet when closing it steps back', () => {
    const setFilters = vi.fn()
    mockState = { filters: { ...emptyStoreFilters, search: 'boat' }, setFilters }
    urlState = { ...emptyUrl, q: 'boat' }
    const { rerender } = renderHook(() => useFilterParams())
    setFilters.mockClear()

    urlState = { ...emptyUrl }
    rerender()
    expect(setFilters).not.toHaveBeenCalled()
    expect(setUrlFilters).toHaveBeenCalledWith(expect.objectContaining({ q: 'boat' }))
  })
})
