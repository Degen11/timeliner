import { useEffect, useRef, useState } from 'react'
import useTimelineStore from '@/store/useTimelineStore'
import { findNearDuplicates } from '@/utils/dedupeHelpers'
import { matchPhotoNames } from '@/utils/readImages'
import { IMPORT_SETTLE_MS, MAX_PARSE_PHOTOS, PARSE_CHUNK_CONCURRENCY, PARSE_CHUNK_SIZE, generateId, prefersReducedMotion } from '@/utils/constants'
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
 * total, notice, canRetry, retrying }. `canRetry`: part of the text couldn't be
 * read, and retryMissing() goes back for it.
 */
export default function useTextImport() {
  const [found, setFound] = useState(null)
  const abortRef = useRef(null)
  const jobRef = useRef(null)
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
    const titles = new Map(existing.map((e) => [e.id, e.title]))
    const duplicates = {}
    for (const e of events) if (titles.has(e.id)) duplicates[e.id] = titles.get(e.id)
    for (const match of findNearDuplicates(events, existing)) duplicates[match.newEvent.id] = match.existing.title
    setFound({ events, duplicates, finished: 1, total: 1, notice: null })
  }

  // Reads the given chunks of `job.chunks` and adds what they hold to `found`.
  // `isRepeat(event, chunkIndex)` says whether an event is one it already has.
  const read = async (job, indexes, controller, isRepeat) => {
    const handleEvent = (chunkIndex) => (incoming) => {
      if (controller.signal.aborted || isRepeat(incoming, chunkIndex)) return
      const event = {
        ...incoming,
        ...(job.usedIds.has(incoming.id) && { id: generateId() }),
        photos: matchPhotoNames(incoming.photos, job.photoFilenames),
      }
      job.usedIds.add(event.id)
      job.received.push({ event, chunk: chunkIndex })
      const match = findNearDuplicates([event], job.existing)[0]
      setFound((f) => f && {
        ...f,
        events: [...f.events, event],
        duplicates: match ? { ...f.duplicates, [event.id]: match.existing.title } : f.duplicates,
      })
    }

    return runWithConcurrency(indexes, PARSE_CHUNK_CONCURRENCY, async (i) => {
      let result
      try {
        result = await streamParse({
          text: job.chunks[i],
          photoFilenames: job.photoFilenames,
          signal: controller.signal,
          onEvent: handleEvent(i),
        })
      } catch (err) {
        result = { error: err }
      }
      if (!controller.signal.aborted) setFound((f) => f && { ...f, finished: f.finished + 1 })
      return result
    }, controller.signal)
  }

  // Remembers which chunks failed, for retryMissing, and says so in the notice
  const settle = (job, indexes, results) => {
    const failures = results.filter((r) => r?.error)
    job.missing = indexes.filter((_, n) => results[n]?.error)
    let notice = null
    if (failures.length > 0) {
      const what = job.chunks.length > 1
        ? `${pluralize(failures.length, 'part')} of your text couldn’t be read.`
        : 'The reading stopped partway through.'
      notice = `${what} ${errorMessage(failures[0].error)}`
    } else if (results.some((r) => r?.truncated)) {
      notice = 'Your text was long, so some events may be missing. Pasting it in smaller pieces catches more.'
    }
    return { notice, canRetry: failures.length > 0, retrying: false }
  }

  const start = async ({ text, photoFilenames: allPhotos, compareWithTimeline }) => {
    // The rest still reach the library, to link by hand
    const photoFilenames = allPhotos.slice(0, MAX_PARSE_PHOTOS)
    const chunks = splitTextIntoChunks(text, PARSE_CHUNK_SIZE)
    const controller = new AbortController()
    abortRef.current = controller
    // Events found so far, with the chunk each came from
    const job = {
      chunks,
      photoFilenames,
      existing: compareWithTimeline ? useTimelineStore.getState().events : [],
      received: [],
      usedIds: new Set(),
      missing: [],
    }
    jobRef.current = job
    setFound({ events: [], duplicates: {}, finished: 0, total: chunks.length, notice: null })

    // Chunks don't overlap, but an event told across a paragraph break can be
    // found by both neighbours: drop a near-duplicate of one from another chunk.
    const indexes = chunks.map((_, i) => i)
    const results = await read(job, indexes, controller, (event, chunk) => {
      const others = job.received.filter((r) => r.chunk !== chunk).map((r) => r.event)
      return findNearDuplicates([event], others).length > 0
    })

    if (controller.signal.aborted) return { status: 'stopped' }

    if (job.received.length === 0) {
      abortRef.current = null
      setFound(null)
      const failed = results.find((r) => r?.error)
      return failed ? { status: 'failed', message: errorMessage(failed.error) } : { status: 'none' }
    }

    // Let the last event land before the screen changes
    if (!prefersReducedMotion()) await wait(IMPORT_SETTLE_MS)
    if (controller.signal.aborted) return { status: 'stopped' }
    abortRef.current = null
    const outcome = settle(job, indexes, results)
    setFound((f) => f && { ...f, ...outcome })
    return { status: 'found' }
  }

  // Reads the chunks that failed once more. What's already found stays, picks
  // and all; anything read a second time is dropped.
  const retryMissing = async () => {
    const job = jobRef.current
    if (!job?.missing.length || abortRef.current) return
    const controller = new AbortController()
    abortRef.current = controller
    setFound((f) => f && { ...f, retrying: true })
    const before = job.received.map((r) => r.event)
    const indexes = job.missing
    const results = await read(job, indexes, controller, (event) => findNearDuplicates([event], before).length > 0)
    if (controller.signal.aborted) {
      // Closed halfway: the same parts are still missing
      setFound((f) => f && { ...f, retrying: false })
      return
    }
    abortRef.current = null
    const outcome = settle(job, indexes, results)
    setFound((f) => f && { ...f, ...outcome })
  }

  return { found, start, stop, load, reset, retryMissing }
}
