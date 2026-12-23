import { useRef, useState } from 'react'
import Papa from 'papaparse'
import useTimelineStore from '@/store/useTimelineStore'
import { normalizeCSVEvent, normalizeJSONEvents, normalizeICSEvents, normalizeMarkdownEvents } from '@/utils/importHelpers'
import useImportWorker from '@/hooks/useImportWorker'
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
        if (results.errors.length > 0) {
          reject(new Error(`CSV parse error: ${results.errors[0].message}`))
          return
        }
        const events = results.data.map(normalizeCSVEvent).filter((e) => e.dateStart)
        if (events.length === 0) reject(new Error('No events found in that CSV. It needs at least a dateStart column.'))
        else resolve(events)
      },
      error: (err) => reject(new Error(`CSV error: ${err.message}`)),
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
  const [error, setError] = useState(null)
  const inputRefs = useRef({})
  const { parseInWorker } = useImportWorker()
  const appendEvents = useTimelineStore((s) => s.appendEvents)
  const setEvents = useTimelineStore((s) => s.setEvents)
  const showToast = useTimelineStore((s) => s.showToast)

  const readFile = async (file, kind = kindOf(file)) => {
    if (!kind) throw new Error('That file type won’t work here. Try CSV, ICS, MD or JSON.')
    if (kind === 'csv') return readCSV(file)

    const { label, parse } = KINDS[kind]
    const content = await file.text()
    let events = null
    if (content.length > WORKER_THRESHOLD) {
      // Falls back to the main thread when the worker can't run
      events = await parseInWorker(kind, content).catch(() => null)
    }
    if (!events) {
      try {
        events = parse(content)
      } catch (err) {
        throw new Error(`${label} error: ${err.message}`, { cause: err })
      }
    }
    if (events.length === 0) throw new Error(`No events found in that ${label} file.`)
    return events
  }

  const importNow = async (e, kind) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError(null)
    try {
      const events = await readFile(file, kind)
      if (useTimelineStore.getState().events.length > 0) appendEvents(events)
      else setEvents(events)
      showToast(`Imported ${pluralize(events.length, 'event')} from ${KINDS[kind].label}`, { variant: 'success' })
    } catch (err) {
      setError(err.message)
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

  return { error, setError, pick, inputs, readFile }
}
