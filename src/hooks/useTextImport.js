import { useEffect, useRef, useState } from 'react'
import useTimelineStore from '@/store/useTimelineStore'
import { findNearDuplicates } from '@/utils/dedupeHelpers'
import { IMPORT_SETTLE_MS, PARSE_CHUNK_CONCURRENCY, PARSE_CHUNK_SIZE, prefersReducedMotion } from '@/utils/constants'
import { splitTextIntoChunks } from '@/utils/chunkText'
import { streamParse, runWithConcurrency, ParseRequestError } from '@/lib/parseStream'
import { pluralize } from '@/utils/ui'

const OFFLINE_MESSAGE = 'Timeliner couldn’t connect. Check your internet and try again in a moment.'

// A failed fetch has no useful message of its own; the server's do
const errorMessage = (err) => (err instanceof ParseRequestError ? err.message : OFFLINE_MESSAGE)

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Reads pasted text through /api/parse. `start` resolves with
 * { status: 'found' | 'none' | 'failed' | 'stopped', message } once every
 * request has ended; `found` fills up while they stream. Nothing here touches
 * the timeline: the caller adds events after the person has checked them.
 *
 * found: { events, duplicates: { [eventId]: titleOfExistingEvent }, finished,
 * total, notice }
 */
export default function useTextImport() {
  const [found, setFound] = useState(null)
  const abortRef = useRef(null)
  useEffect(() => () => abortRef.current?.abort(), [])

  const stop = () => {
    abortRef.current?.abort()
    abortRef.current = null
  }

  const reset = () => {
    stop()
    setFound(null)
  }

  // Events from a file go through the same check as events from text
  const load = (events, { compareWithTimeline }) => {
    const existing = compareWithTimeline ? useTimelineStore.getState().events : []
    const duplicates = {}
    for (const match of findNearDuplicates(events, existing)) duplicates[match.newEvent.id] = match.existing.title
    setFound({ events, duplicates, finished: 1, total: 1, notice: null })
  }

  const start = async ({ text, photoFilenames, compareWithTimeline }) => {
    const chunks = splitTextIntoChunks(text, PARSE_CHUNK_SIZE)
    const existing = compareWithTimeline ? useTimelineStore.getState().events : []
    const controller = new AbortController()
    abortRef.current = controller
    setFound({ events: [], duplicates: {}, finished: 0, total: chunks.length, notice: null })

    // Events found so far, with the chunk each came from. Chunks don't overlap,
    // but an event told across a paragraph break can be found by both
    // neighbours: drop a near-duplicate of one from another chunk.
    const received = []
    const usedIds = new Set()
    const handleEvent = (chunkIndex) => (incoming) => {
      if (controller.signal.aborted) return
      if (chunks.length > 1) {
        const fromOtherChunks = received.filter((r) => r.chunk !== chunkIndex).map((r) => r.event)
        if (findNearDuplicates([incoming], fromOtherChunks).length > 0) return
      }
      const event = usedIds.has(incoming.id)
        ? { ...incoming, id: `evt_${crypto.randomUUID().slice(0, 12)}` }
        : incoming
      usedIds.add(event.id)
      received.push({ event, chunk: chunkIndex })
      const match = findNearDuplicates([event], existing)[0]
      setFound((f) => f && {
        ...f,
        events: [...f.events, event],
        duplicates: match ? { ...f.duplicates, [event.id]: match.existing.title } : f.duplicates,
      })
    }

    const results = await runWithConcurrency(chunks, PARSE_CHUNK_CONCURRENCY, async (chunk, i) => {
      let result
      try {
        result = await streamParse({ text: chunk, photoFilenames, signal: controller.signal, onEvent: handleEvent(i) })
      } catch (err) {
        result = { error: err }
      }
      if (!controller.signal.aborted) setFound((f) => f && { ...f, finished: f.finished + 1 })
      return result
    }, controller.signal)

    if (controller.signal.aborted) return { status: 'stopped' }

    const failures = results.filter((r) => r?.error)
    if (received.length === 0) {
      abortRef.current = null
      setFound(null)
      return failures.length > 0
        ? { status: 'failed', message: errorMessage(failures[0].error) }
        : { status: 'none' }
    }

    // Let the last event land before the screen changes
    if (!prefersReducedMotion()) await wait(IMPORT_SETTLE_MS)
    if (controller.signal.aborted) return { status: 'stopped' }
    abortRef.current = null

    let notice = null
    if (failures.length > 0) {
      const what = chunks.length > 1
        ? `${pluralize(failures.length, 'part')} of your text couldn’t be read.`
        : 'The reading stopped partway through.'
      notice = `${what} ${errorMessage(failures[0].error)} You can add these events now and paste the rest later.`
    } else if (results.some((r) => r?.truncated)) {
      notice = 'Your text was long, so some events may be missing. Pasting it in smaller pieces catches more.'
    }
    setFound((f) => f && { ...f, notice })
    return { status: 'found' }
  }

  return { found, start, stop, load, reset }
}
