import { isValidISODate, parseDatePhrase, shiftISODate } from '@/utils/dateUtils'
import { generateId } from '@/utils/constants'
import { eventSchema, looseEventSchema } from '@/schemas/event'

/**
 * Run the assembled event through Zod. A file can hold anything, so when the
 * strict schema refuses, the loose one keeps the fields that are usable: the
 * views rely on every event having the right types.
 */
function buildEvent(raw) {
  const result = eventSchema.safeParse(raw)
  if (result.success) return result.data
  return { ...looseEventSchema.parse(raw), id: raw.id, title: raw.title }
}

// Numbers count as text: years and even titles often arrive as 1984
const asText = (value) => (typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '')

/** Give events a fresh id when theirs is missing or repeats an earlier one. */
export function withUniqueIds(events) {
  const used = new Set()
  return events.map((e) => {
    const id = e.id && !used.has(e.id) ? e.id : generateId()
    used.add(id)
    return id === e.id ? e : { ...e, id }
  })
}

function validateDates(dateStart, dateEnd) {
  const dateInvalid = dateStart && !isValidISODate(dateStart)
  const endInvalid = dateEnd && !isValidISODate(dateEnd)
  const anyInvalid = dateInvalid || endInvalid
  const reasons = []
  if (dateInvalid) reasons.push(`Invalid start date: "${dateStart}"`)
  if (endInvalid) reasons.push(`Invalid end date: "${dateEnd}"`)
  return { dateInvalid, endInvalid, anyInvalid, reasons }
}

// A file that only gives a year means the year, not January 1
function precisionOf(date) {
  if (/^\d{4}$/.test(date)) return 'year'
  return /^\d{4}-\d{2}$/.test(date) ? 'month' : 'day'
}

const PRECISIONS = new Set(['day', 'month', 'year', 'decade', 'approximate'])
const readPrecision = (value, date) => {
  const precision = asText(value).toLowerCase()
  return PRECISIONS.has(precision) ? precision : precisionOf(date)
}

// Column names as they're compared: letters only, lower case. Covers our own
// export ("Date start"), the field names ("dateStart") and common wordings.
const CSV_COLUMNS = {
  title: ['title', 'event', 'name'],
  description: ['description', 'details', 'notes'],
  dateStart: ['datestart', 'startdate', 'start', 'date', 'year'],
  dateEnd: ['dateend', 'enddate', 'end'],
  dateRaw: ['dateraw'],
  datePrecision: ['dateprecision', 'precision'],
  flagged: ['flagged'],
  flagReason: ['flagreason'],
  people: ['people', 'person'],
  location: ['location', 'place', 'where'],
  tags: ['tags', 'tag'],
}

const splitList = (value) => asText(value).split(';').map((s) => s.trim()).filter(Boolean)

export function normalizeCSVEvent(row) {
  const cells = {}
  for (const [name, value] of Object.entries(row)) {
    const key = name.toLowerCase().replace(/[^a-z]/g, '')
    if (asText(value)) cells[key] ??= asText(value)
  }
  const cell = (field) => cells[CSV_COLUMNS[field].find((name) => cells[name])] ?? null

  const rawDate = cell('dateStart')
  const rawEnd = cell('dateEnd')
  const { dateInvalid, endInvalid, anyInvalid, reasons } = validateDates(rawDate, rawEnd)

  return buildEvent({
    id: generateId(),
    title: cell('title') || 'Untitled',
    description: cell('description'),
    dateStart: dateInvalid ? null : rawDate,
    dateEnd: endInvalid ? null : rawEnd,
    dateRaw: cell('dateRaw') || rawDate || '',
    datePrecision: readPrecision(cell('datePrecision'), rawDate),
    flagged: anyInvalid || /^(yes|true)$/i.test(cell('flagged') ?? ''),
    flagReason: anyInvalid ? reasons.join('; ') : cell('flagReason'),
    people: splitList(cell('people')),
    location: cell('location'),
    tags: splitList(cell('tags')),
    photos: [],
    recurrence: null,
    attachments: [],
  })
}

export function normalizeJSONEvents(data) {
  const events = data?.events || data
  if (!Array.isArray(events)) return []
  const normalized = events.filter((e) => e && typeof e === 'object').map((e) => {
    const rawDate = asText(e.dateStart || e.date) || null
    const rawEnd = asText(e.dateEnd) || null
    const { dateInvalid, endInvalid, anyInvalid, reasons } = validateDates(rawDate, rawEnd)

    return buildEvent({
      id: asText(e.id) || generateId(),
      title: asText(e.title) || 'Untitled',
      description: e.description || null,
      dateStart: dateInvalid ? null : rawDate,
      dateEnd: endInvalid ? null : rawEnd,
      dateRaw: asText(e.dateRaw) || rawDate || '',
      datePrecision: readPrecision(e.datePrecision, rawDate),
      flagged: anyInvalid || Boolean(e.flagged),
      flagReason: anyInvalid ? reasons.join('; ') : e.flagReason || null,
      people: Array.isArray(e.people) ? e.people : [],
      location: typeof e.location === 'string' && e.location.trim() ? e.location.trim() : null,
      tags: Array.isArray(e.tags) ? e.tags : [],
      photos: Array.isArray(e.photos) ? e.photos : [],
      recurrence: e.recurrence || null,
      attachments: Array.isArray(e.attachments) ? e.attachments : [],
    })
  })
  return withUniqueIds(normalized)
}

// ─── ICS (Google Calendar / iCal) Import ─────────────────────

/**
 * Parse an ICS date string (e.g. "20240115T120000Z" or "20240115")
 * into an ISO date string (YYYY-MM-DD).
 */
function parseICSDate(icsDate) {
  if (!icsDate) return null
  // Strip VALUE=DATE: prefix if present
  const clean = icsDate.replace(/^[A-Z;=]+:/, '')
  // YYYYMMDD or YYYYMMDDTHHmmssZ
  const match = clean.match(/^(\d{4})(\d{2})(\d{2})/)
  if (!match) return null
  const iso = `${match[1]}-${match[2]}-${match[3]}`
  return isValidISODate(iso) ? iso : null
}

/**
 * Parse ICS file content into timeline events.
 */
export function normalizeICSEvents(text) {
  const events = []
  // Unfold RFC 5545 continuation lines (a CRLF followed by a space/tab) so
  // long SUMMARY/DESCRIPTION values aren't truncated at the fold.
  const unfolded = text.replace(/\r?\n[ \t]/g, '')
  const blocks = unfolded.split('BEGIN:VEVENT')

  // An ICS value is "all-day" when it carries no time component (VALUE=DATE).
  // For all-day events DTEND is exclusive per RFC 5545, so a one-day event has
  // DTEND = DTSTART + 1 day — subtract a day to get the real (inclusive) end.
  const isAllDay = (raw) => !!raw && !/T\d/.test(raw)

  for (let i = 1; i < blocks.length; i++) {
    // A reminder has a DESCRIPTION of its own, which isn't the event's
    const block = blocks[i].split('END:VEVENT')[0].replace(/BEGIN:VALARM[\s\S]*?END:VALARM/g, '')
    if (!block) continue

    const getField = (name) => {
      // Handle both folded and unfolded lines
      const regex = new RegExp(`^${name}[;:](.*)$`, 'im')
      const match = block.match(regex)
      return match ? match[1].replace(/\\([nN;,\\])/g, (_, c) => (c.toLowerCase() === 'n' ? '\n' : c)).trim() : null
    }

    const title = getField('SUMMARY') || 'Untitled'
    const description = getField('DESCRIPTION') || null
    const location = getField('LOCATION') || null
    const dtStart = getField('DTSTART')
    const dtEnd = getField('DTEND')

    const dateStart = parseICSDate(dtStart)
    let dateEnd = parseICSDate(dtEnd)
    if (dateEnd && isAllDay(dtStart) && isAllDay(dtEnd)) {
      dateEnd = shiftISODate(dateEnd, -1, 'day')
    }

    // Detect recurrence
    const rrule = getField('RRULE')
    let recurrence = null
    if (rrule) {
      const freqMatch = rrule.match(/FREQ=(\w+)/)
      const freq = freqMatch?.[1]?.toLowerCase()
      if (freq === 'yearly') recurrence = { type: 'yearly', interval: 1, endDate: null }
      else if (freq === 'monthly') recurrence = { type: 'monthly', interval: 1, endDate: null }
      else if (freq === 'weekly') recurrence = { type: 'weekly', interval: 1, endDate: null }

      if (recurrence) {
        const intervalMatch = rrule.match(/INTERVAL=(\d+)/)
        if (intervalMatch) recurrence.interval = parseInt(intervalMatch[1], 10)
        const untilMatch = rrule.match(/UNTIL=(\d{8})/)
        if (untilMatch) {
          const u = untilMatch[1]
          const untilIso = `${u.slice(0, 4)}-${u.slice(4, 6)}-${u.slice(6, 8)}`
          if (isValidISODate(untilIso)) recurrence.endDate = untilIso
        }
      }
    }

    if (dateStart) {
      events.push(buildEvent({
        id: generateId(),
        title,
        description,
        dateStart,
        dateEnd: dateEnd && dateEnd !== dateStart ? dateEnd : null,
        dateRaw: dtStart || '',
        datePrecision: 'day',
        flagged: false,
        flagReason: null,
        people: [],
        location,
        tags: [],
        photos: [],
        recurrence,
        attachments: [],
      }))
    }
  }

  return events
}

// ─── Markdown Import ─────────────────────────────────────────

/**
 * Parse markdown with timeline-like structure into events.
 * Supports patterns like:
 * - "## 2024-01-15 - Event Title" (heading with date)
 * - "- **2024-01-15**: Event Title" (list with date)
 * - "- 2024 - Event Title" (list with year)
 * and our own export: "## 1994" above "### Title", a bold line with the date,
 * then **People:**, **Tags:** and a "> ⚠" flag.
 */
export function normalizeMarkdownEvents(text) {
  const events = []
  const lines = text.split('\n')
  const dateRegex = /(\d{4}(?:-\d{2}(?:-\d{2})?)?)/

  let currentEvent = null

  // The date of the last heading that was only a date ("## 1994")
  let sectionDate = ''

  const flush = () => {
    const isSection = currentEvent?.isSection && !currentEvent.description
    if (currentEvent && currentEvent.title && !isSection) {
      const { date } = currentEvent
      const dateMatch = (currentEvent.dateRaw || currentEvent.sectionDate).match(dateRegex)
      const dateStart = date?.dateStart ?? (dateMatch && isValidISODate(dateMatch[1]) ? dateMatch[1] : null)
      events.push(buildEvent({
        id: generateId(),
        title: currentEvent.title,
        description: currentEvent.description?.trim() || null,
        dateStart,
        dateEnd: date?.dateEnd ?? null,
        dateRaw: currentEvent.dateRaw || currentEvent.sectionDate,
        datePrecision: date?.datePrecision ?? precisionOf(dateStart),
        flagged: !dateStart || Boolean(currentEvent.flagReason),
        flagReason: !dateStart ? 'Could not extract date' : currentEvent.flagReason ?? null,
        people: currentEvent.people ?? [],
        location: null,
        tags: currentEvent.tags ?? [],
        photos: [],
        recurrence: null,
        attachments: [],
      }))
    }
    currentEvent = null
  }

  for (const line of lines) {
    const trimmed = line.trim()

    // Heading pattern: ## 2024-01-15 - Title or ## Title (2024)
    const headingMatch = trimmed.match(/^#{1,6}\s+(.+)$/)
    if (headingMatch) {
      flush()
      const content = headingMatch[1]
      const dateMatch = content.match(dateRegex)
      // Strip ALL date-like tokens (global), not just the first, so the end of
      // a date range ("2024-01-15 to 2024-01-20: Trip") doesn't leak into the title.
      const title = content
        .replace(new RegExp(dateRegex.source, 'g'), '')
        .replace(/^[\s\-–—:]+|[\s\-–—:]+$/g, '')
        .replace(/\*\*/g, '')
        .trim()
      // "# My life" names the document, and so does the "3 events" under it
      if (!dateMatch && /^#\s/.test(trimmed)) continue
      if (!title) sectionDate = dateMatch?.[0] || ''
      currentEvent = {
        title: title || content,
        isSection: !title,
        dateRaw: dateMatch?.[0] || '',
        sectionDate: title ? sectionDate : '',
        description: '',
      }
      continue
    }

    // List item with date: - **2024-01-15**: Title or - 2024 - Title
    const listMatch = trimmed.match(/^[-*]\s+(?:\*\*)?(\d{4}(?:-\d{2}(?:-\d{2})?)?)(?:\*\*)?[\s:–—-]+(.+)$/)
    if (listMatch) {
      flush()
      currentEvent = {
        title: listMatch[2].replace(/\*\*/g, '').trim(),
        dateRaw: listMatch[1],
        sectionDate: '',
        description: '',
      }
      continue
    }

    if (currentEvent && /^-{3,}$/.test(trimmed)) continue
    const bold = currentEvent && trimmed.match(/^\*\*([^*]+)\*\*\s*(.*)$/)
    if (bold) {
      const [, label, value] = bold
      const list = value.split(',').map((s) => s.trim()).filter(Boolean)
      if (label === 'People:') { currentEvent.people = list; continue }
      if (label === 'Tags:') { currentEvent.tags = list; continue }
      const date = !value && !currentEvent.dateRaw && !currentEvent.isSection
        ? parseDatePhrase(label.replace(/^c\.\s*/, 'about '))
        : null
      if (date) {
        currentEvent.date = date
        currentEvent.dateRaw = label
        continue
      }
    }
    const flag = currentEvent && trimmed.match(/^>\s*⚠\s*(.+)$/)
    if (flag) {
      currentEvent.flagReason = flag[1]
      continue
    }

    // Description lines (non-empty, non-heading, non-list-with-date)
    if (currentEvent && trimmed && !trimmed.startsWith('#')) {
      // Strip leading "- " or "* " for sub-items
      const descLine = trimmed.replace(/^[-*]\s+/, '')
      currentEvent.description += (currentEvent.description ? '\n' : '') + descLine
    }
  }

  flush()
  return events
}
