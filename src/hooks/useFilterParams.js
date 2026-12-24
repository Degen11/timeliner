import { useEffect, useRef } from 'react'
import { useQueryStates, parseAsString, parseAsArrayOf } from 'nuqs'
import useTimelineStore from '@/store/useTimelineStore'

const filterParsers = {
  q: parseAsString.withDefault(''),
  people: parseAsArrayOf(parseAsString, ',').withDefault([]),
  tags: parseAsArrayOf(parseAsString, ',').withDefault([]),
  from: parseAsString.withDefault(''),
  to: parseAsString.withDefault(''),
}

const nuqsOptions = { history: 'push', shallow: false }

const keyOf = (filters) => JSON.stringify([filters.search, filters.people, filters.tags, filters.dateFrom, filters.dateTo])
const NO_FILTERS_KEY = keyOf({ search: '', people: [], tags: [], dateFrom: '', dateTo: '' })

/**
 * Bidirectional sync between URL search params and Zustand filter state.
 * - URL params → Zustand on mount (restores filters from shared URLs)
 * - Zustand → URL params on filter changes (keeps URL in sync)
 * - URL params → Zustand when the browser's Back or Forward moved the URL
 */
export default function useFilterParams() {
  const [urlFilters, setUrlFilters] = useQueryStates(filterParsers, nuqsOptions)
  const filters = useTimelineStore((s) => s.filters)
  const setFilters = useTimelineStore((s) => s.setFilters)
  // The filters both sides last agreed on, to tell which one moved
  const agreed = useRef(null)

  const fromUrl = {
    search: urlFilters.q || '',
    people: urlFilters.people || [],
    tags: urlFilters.tags || [],
    dateFrom: urlFilters.from || '',
    dateTo: urlFilters.to || '',
  }
  const urlKey = keyOf(fromUrl)
  const storeKey = keyOf(filters)

  useEffect(() => {
    const starting = agreed.current === null
    if (urlKey === storeKey) {
      agreed.current = storeKey
      return
    }
    // On start, filters in the link win over the remembered ones
    const urlMoved = starting ? urlKey !== NO_FILTERS_KEY : agreed.current === storeKey
    if (urlMoved) {
      agreed.current = urlKey
      const [search, people, tags, dateFrom, dateTo] = JSON.parse(urlKey)
      setFilters({ search, people, tags, dateFrom, dateTo })
      return
    }
    agreed.current = storeKey
    const [search, people, tags, dateFrom, dateTo] = JSON.parse(storeKey)
    setUrlFilters(
      {
        q: search || null,
        people: people.length > 0 ? people : null,
        tags: tags.length > 0 ? tags : null,
        from: dateFrom || null,
        to: dateTo || null,
      },
      // Remembered filters aren't a step to go back over
      ...(starting ? [{ history: 'replace' }] : [])
    )
  }, [urlKey, storeKey, setFilters, setUrlFilters])
}
