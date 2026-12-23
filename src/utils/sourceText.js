// Reading the text someone pasted: which dates it mentions, and which sentence
// an extracted event came from. Used by the import screens to show the source
// next to what was found. Rough matching for display, not a parser: the dates
// that get saved come from /api/parse and dateUtils.

const MONTHS = '(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)\\.?'
const YEAR = '(?:1\\d{3}|20\\d{2})'
const SOFT = '(?:early|mid|late|about|around|circa|c\\.)[ -]'

const DATE_MENTION = new RegExp(
  [
    `(?:${SOFT})?${MONTHS} \\d{1,2}(?:st|nd|rd|th)?,? ${YEAR}\\b`,
    `\\d{1,2}(?:st|nd|rd|th)? ${MONTHS} ${YEAR}\\b`,
    `(?:spring|summer|autumn|fall|winter) (?:of )?${YEAR}\\b`,
    `(?:${SOFT})?${MONTHS} ${YEAR}\\b`,
    `\\b${YEAR}-\\d{2}(?:-\\d{2})?\\b`,
    `(?:\\b${SOFT}(?:the )?)?\\b${YEAR}s?\\b`,
  ].join('|'),
  'gi'
)
const VAGUE = /spring|summer|autumn|fall|winter|early|mid|late|about|around|circa|\bc\.|\d{3}0s$/i

/** Every date the text mentions, in order: [{ index, text, vague }]. */
export function findDateMentions(text) {
  if (!text) return []
  return Array.from(text.matchAll(DATE_MENTION), (m) => ({
    index: m.index,
    text: m[0],
    vague: VAGUE.test(m[0]),
  }))
}

const ABBREVIATION = /(?:^|[\s(])(?:St|Mr|Mrs|Ms|Dr|Jr|Sr|Prof|No|vs|[A-Z])$/

function isSentenceEnd(text, i) {
  if (text[i] === '\n') return true
  if (!'.!?'.includes(text[i])) return false
  if (i + 1 < text.length && !/\s/.test(text[i + 1])) return false
  return text[i] !== '.' || !ABBREVIATION.test(text.slice(Math.max(0, i - 6), i))
}

function sentenceBounds(text, from, to) {
  let start = from
  while (start > 0 && !isSentenceEnd(text, start - 1)) start--
  let end = to
  while (end < text.length && !isSentenceEnd(text, end)) end++
  if (end < text.length && text[end] !== '\n') end++
  return [start, end]
}

const MAX_CANDIDATES = 40
const MAX_SIDE = 140

function clipStart(s) {
  if (s.length <= MAX_SIDE) return s
  return `…${s.slice(-MAX_SIDE).replace(/^\S*\s/, '')}`
}
function clipEnd(s) {
  if (s.length <= MAX_SIDE) return s
  return `${s.slice(0, MAX_SIDE).replace(/\s\S*$/, '')}…`
}

/**
 * Where an event's date phrase (`dateRaw`) sits in the source text. The same
 * year can come up more than once, so the sentence sharing the most words with
 * the event wins. Returns { index, length, before, match, after }, the sentence
 * split around the phrase, or null when the phrase isn't in the text.
 */
export function locateEvent(text, event) {
  const phrase = event?.dateRaw?.trim()
  if (!text || !phrase) return null
  const haystack = text.toLowerCase()
  const needle = phrase.toLowerCase()
  const words = `${event.title || ''} ${(event.people || []).join(' ')} ${event.location || ''}`
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 3)

  let best = null
  let at = haystack.indexOf(needle)
  for (let n = 0; at !== -1 && n < MAX_CANDIDATES; n++) {
    const [start, end] = sentenceBounds(text, at, at + needle.length)
    const sentence = haystack.slice(start, end)
    const score = words.filter((w) => sentence.includes(w)).length
    if (!best || score > best.score) best = { at, start, end, score }
    at = haystack.indexOf(needle, at + needle.length)
  }
  if (!best) return null
  const stop = best.at + needle.length
  return {
    index: best.at,
    length: needle.length,
    before: clipStart(text.slice(best.start, best.at).trimStart()),
    match: text.slice(best.at, stop),
    after: clipEnd(text.slice(stop, best.end).trimEnd()),
  }
}

/**
 * Cut text into runs for highlighting: [{ text, mark }]. `spots` are
 * { index, length }; overlapping ones are merged into the first.
 */
export function markText(text, spots) {
  const runs = []
  let at = 0
  for (const { index, length } of [...spots].sort((a, b) => a.index - b.index)) {
    if (index < at) continue
    if (index > at) runs.push({ text: text.slice(at, index), mark: false })
    runs.push({ text: text.slice(index, index + length), mark: true })
    at = index + length
  }
  if (at < text.length) runs.push({ text: text.slice(at), mark: false })
  return runs
}

/** A name for a new timeline: whoever is in at least half of the events. */
export function suggestTimelineName(events, fallback = 'My timeline') {
  const counts = new Map()
  for (const e of events) for (const p of e.people || []) counts.set(p, (counts.get(p) || 0) + 1)
  const [name, n] = [...counts].sort((a, b) => b[1] - a[1])[0] || []
  return name && n > 1 && n >= events.length / 2 ? name : fallback
}
