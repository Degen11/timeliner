import { useRef } from 'react'
import Papa from 'papaparse'
import useTimelineStore from '@/store/useTimelineStore'
import { normalizeCSVEvent, normalizeJSONEvents, normalizeICSEvents, normalizeMarkdownEvents } from '@/utils/importHelpers'
import useImportWorker from '@/hooks/useImportWorker'
import { TOAST_DURATION } from '@/utils/constants'
import { pluralize } from '@/utils/ui'

const WORKER_THRESHOLD = 50_000 // Use worker for files > 50KB

const KINDS = {
  csv: { label: 'CSV', accept: '.csv,text/csv', extensions: ['csv'] },
  json: { label: 'JSON', accept: '.json,application/json', extensions: ['json'], parse: (text) => normalizeJSONEvents(JSON.parse(text)) },
  ics: { label: 'Calendar', accept: '.ics,.ical,text/calendar', extensions: ['ics', 'ical'], parse: normalizeICSEvents },
  markdown: { label: 'Markdown', accept: '.md,.markdown,text/markdown', extensions: ['md', 'markdown'], parse: normalizeMarkdownEvents },
}

// Every type at once, for a single "Choose a file" button
export const FILE_ACCEPT = Object.values(KINDS).map((k) => k.accept).join(',')

const UNREADABLE = 'Your browser couldn’t open that file. Check that it’s still there, then choose it again.'

function kindOf(file) {
  const ext = file.name.split('.').pop().toLowerCase()
  return Object.keys(KINDS).find((kind) => KINDS[kind].extensions.includes(ext)) ?? null
}

function readCSV(file) {
  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        // Papa also reports small things, like a row with a cell too many, that
        // it read fine: only a file without a single date is a failure. Rows whose
        // date can't be read come in flagged, to fix by hand.
        const events = results.data
          .map(normalizeCSVEvent)
          .filter((e) => e.dateStart || e.dateRaw || e.title !== 'Untitled')
        if (!events.some((e) => e.dateStart)) reject(new Error('No events found in that spreadsheet. Its first row needs column names, with dates like 1994-06-14 under “Date start”.'))
        else resolve(events)
      },
      error: () => reject(new Error(UNREADABLE)),
    })
  })
}

/**
 * File import (JSON, CSV, Calendar, Markdown). `readFile(file)` returns the
 * events in a file, picking the reader by extension, and commits nothing; the
 * import screens show them for checking first. `pick(kind)` opens the file
 * chooser and adds what's in the file straight away (the toolbar menu); render
 * `inputs` somewhere in the tree for its hidden file inputs.
 */
export default function useFileImport() {
  const inputRefs = useRef({})
  const { parseInWorker } = useImportWorker()
  const appendEvents = useTimelineStore((s) => s.appendEvents)
  const setEvents = useTimelineStore((s) => s.setEvents)
  const showToast = useTimelineStore((s) => s.showToast)

  const readFile = async (file, kind = kindOf(file)) => {
    if (!kind) throw new Error('That file type won’t work here. Try CSV, ICS, MD or JSON.')
    if (kind === 'csv') return readCSV(file)

    const { label, parse } = KINDS[kind]
    const content = await file.text().catch((err) => {
      throw new Error(UNREADABLE, { cause: err })
    })
    let events = null
    if (content.length > WORKER_THRESHOLD) {
      // Falls back to the main thread when the worker can't run
      events = await parseInWorker(kind, content).catch(() => null)
    }
    if (!events) {
      try {
        events = parse(content)
      } catch (err) {
        throw new Error(`That isn’t a working ${label} file. It may be damaged or cut short.`, { cause: err })
      }
    }
    if (events.length === 0) throw new Error(`No events found in that ${label} file.`)
    return events
  }

  const importNow = async (e, kind) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const events = await readFile(file, kind)
      if (useTimelineStore.getState().events.length > 0) {
        // Skipped duplicates get a toast of their own, with the right count
        if (appendEvents(events).duplicatesSkipped > 0) return
      } else {
        setEvents(events)
      }
      showToast(`Imported ${pluralize(events.length, 'event')} from ${KINDS[kind].label}`, { variant: 'success' })
    } catch (err) {
      // A toast, because the menu this started from may be closed by now
      showToast(err.message, { variant: 'error', duration: TOAST_DURATION.LONG })
    }
  }

  const pick = (kind) => inputRefs.current[kind]?.click()

  const inputs = Object.entries(KINDS).map(([kind, { accept }]) => (
    <input
      key={kind}
      ref={(el) => { inputRefs.current[kind] = el }}
      type="file"
      accept={accept}
      onChange={(e) => importNow(e, kind)}
      className="hidden"
    />
  ))

  return { pick, inputs, readFile }
}
