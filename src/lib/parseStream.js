// Client for /api/parse in streaming mode. The endpoint answers with
// newline-delimited JSON (one line per extracted event, then a "done" line),
// so events reach the review list while Claude is still writing the rest.
// A plain JSON reply (older deploys, or a proxy that buffers) is handled too.

import { REQUEST_TIMEOUT_MS } from '@/utils/constants'

export class ParseRequestError extends Error {
  constructor(message, { status = null, partial = false } = {}) {
    super(message)
    this.name = 'ParseRequestError'
    this.status = status
    // true when some events already came through before the failure
    this.partial = partial
  }
}

const NO_ANSWER = 'Timeliner couldn’t get an answer. Please try again.'
const TOO_SLOW = 'Timeliner waited a while and got no answer. Please try again.'
const GARBLED = 'The answer came back garbled. Please try again.'
const STATUS_MESSAGES = {
  408: TOO_SLOW,
  413: 'That’s too much text for one go. Try it in smaller pieces.',
  504: TOO_SLOW,
}

async function readErrorMessage(res) {
  try {
    const data = await res.json()
    if (data?.error) return data.error
  } catch {
    // Not JSON (e.g. the host's own HTML error page)
  }
  return STATUS_MESSAGES[res.status] || NO_ANSWER
}

/**
 * Parse one piece of text. Calls onEvent(event) for every event as it
 * arrives and resolves with { truncated, count }. Throws ParseRequestError,
 * also when nothing at all has arrived for REQUEST_TIMEOUT_MS.STREAM_IDLE.
 */
export async function streamParse({ text, photoFilenames, signal, onEvent }) {
  const controller = new AbortController()
  let count = 0
  let timer
  let timedOut = false
  const stillAlive = () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, REQUEST_TIMEOUT_MS.STREAM_IDLE)
  }
  const abort = () => controller.abort()
  if (signal?.aborted) abort()
  signal?.addEventListener('abort', abort, { once: true })
  stillAlive()
  try {
    return await readReply({
      text,
      photoFilenames,
      signal: controller.signal,
      onData: stillAlive,
      onEvent: (event) => {
        count++
        onEvent?.(event)
      },
    })
  } catch (err) {
    if (timedOut) throw new ParseRequestError(TOO_SLOW, { partial: count > 0 })
    throw err
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }
}

async function readReply({ text, photoFilenames = [], signal, onData, onEvent }) {
  const res = await fetch('/api/parse', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, photoFilenames, stream: true }),
    signal,
  })

  if (!res.ok) {
    throw new ParseRequestError(await readErrorMessage(res), { status: res.status })
  }

  let count = 0
  const deliver = (event) => {
    count++
    onEvent?.(event)
  }

  const contentType = res.headers?.get?.('content-type') || ''
  if (!contentType.includes('ndjson') || !res.body?.getReader) {
    const data = await res.json().catch((err) => {
      throw err instanceof SyntaxError ? new ParseRequestError(GARBLED) : err
    })
    for (const event of data.events || []) deliver(event)
    return { truncated: Boolean(data.truncated), count }
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let pending = ''
  let finished = null

  const handleLine = (line) => {
    if (!line.trim()) return
    let msg
    try {
      msg = JSON.parse(line)
    } catch {
      return
    }
    if (msg.type === 'event' && msg.event) deliver(msg.event)
    else if (msg.type === 'done') finished = { truncated: Boolean(msg.truncated), count }
    else if (msg.type === 'error') {
      throw new ParseRequestError(msg.error || NO_ANSWER, { partial: count > 0 })
    }
  }

  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    onData()
    pending += decoder.decode(value, { stream: true })
    let nl
    while ((nl = pending.indexOf('\n')) !== -1) {
      handleLine(pending.slice(0, nl))
      pending = pending.slice(nl + 1)
    }
  }
  handleLine(pending)

  if (!finished) {
    throw new ParseRequestError('The connection closed before the import finished.', { partial: count > 0 })
  }
  return finished
}

/**
 * Run fn over items with at most `limit` in flight. Results come back in
 * input order. Stops starting new items once signal aborts.
 */
export async function runWithConcurrency(items, limit, fn, signal) {
  const results = new Array(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length && !signal?.aborted) {
      const i = next++
      results[i] = await fn(items[i], i)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}
