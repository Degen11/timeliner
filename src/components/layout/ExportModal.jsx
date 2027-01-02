import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Link2, FileText, Table, Braces, CalendarDays, Printer, FileDown, Share, ImageDown, Copy, Check, Loader2, TriangleAlert } from 'lucide-react'
import useTimelineStore from '@/store/useTimelineStore'
import {
  exportJSON,
  exportCSV,
  exportPlainText,
  exportMarkdown,
  exportICS,
  printTimeline,
  downloadPDF,
  downloadPoster,
} from '@/utils/exportHelpers'
import { encodeTimeline, createServerShare } from '@/utils/shareEncoder'
import AnimatedModal from '@/components/shared/AnimatedModal'
import { Button } from '@/components/ui/Button'
import { Tooltip } from '@/components/ui/Tooltip'
import { SPRING } from '@/utils/constants'
import { getFilteredEvents } from '@/store/selectors'
import { isOffline } from '@/utils/request'
import { pluralize } from '@/utils/ui'
import { isIOS, isStandalone, isTouchDevice } from '@/utils/platform'

const EXPIRY_OPTIONS = [
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
  { days: 365, label: '1 year' },
]

function Segmented({ name, legend, options, value, onChange }) {
  return (
    <fieldset className="inline-flex rounded-[9px] bg-soft-accent p-[3px] dark:bg-surface-raised">
      <legend className="sr-only">{legend}</legend>
      {options.map((o) => (
        <label key={o.value} className="relative">
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={value === o.value}
            onChange={() => onChange(o.value)}
            className="peer sr-only"
          />
          <span className="flex h-8 sm:h-7 items-center whitespace-nowrap rounded-[6px] px-2.5 text-xs text-text-default transition-colors duration-150 cursor-pointer peer-checked:bg-surface peer-checked:font-semibold peer-checked:text-text-strong peer-checked:shadow-sm peer-focus-visible:ring-2 peer-focus-visible:ring-focus-ring dark:peer-checked:bg-surface">
            {o.label}
          </span>
        </label>
      ))}
    </fieldset>
  )
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const input = document.createElement('input')
    input.value = text
    document.body.appendChild(input)
    input.select()
    const ok = Boolean(document.execCommand?.('copy'))
    document.body.removeChild(input)
    return ok
  }
}

// PDF and poster fetch their own code first, which needs a connection
const NOT_DOWNLOADED = /dynamically imported module|module script|error loading/i
function exportErrorMessage(err) {
  if (isOffline()) return 'You’re offline, and this export needs a connection. Backup and Spreadsheet work without one.'
  if (NOT_DOWNLOADED.test(err?.message)) return 'Part of the export didn’t download. Check your connection and try again.'
  return 'That file couldn’t be made. Try again, or pick another format.'
}

function ShareSection({ events, showToast }) {
  const [shareUrl, setShareUrl] = useState(null)
  const [isSharing, setIsSharing] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState(null)
  // The whole timeline sits in the link because the server couldn't keep it
  const [packed, setPacked] = useState(false)
  const [expiresInDays, setExpiresInDays] = useState(90)

  const timelines = useTimelineStore((s) => s.timelines)
  const activeTimelineId = useTimelineStore((s) => s.activeTimelineId)
  const timelineName = (() => {
    if (activeTimelineId) {
      const tl = timelines.find((t) => t.id === activeTimelineId)
      return tl?.name || 'Timeline'
    }
    return 'Timeline'
  })()

  const copyUrl = async (url) => {
    const ok = await copyText(url)
    if (ok) {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
    return ok
  }

  const handleShare = async () => {
    setIsSharing(true)
    setError(null)
    let url
    let offlineLink = false
    try {
      url = (await createServerShare(events, { title: timelineName, eventCount: events.length }, expiresInDays)).url
    } catch (err) {
      // Small timelines fit inside the link itself, which needs no server
      url = encodeTimeline(events).url
      offlineLink = true
      if (!url) {
        setError(`${err.message} Your timeline is safe. Try again, or send a Backup file from below.`)
        setIsSharing(false)
        return
      }
    }
    setShareUrl(url)
    setPacked(offlineLink)
    if (await copyUrl(url)) showToast('Share link created and copied', { variant: 'success' })
    else showToast('Share link created. Copy it from the field.')
    setIsSharing(false)
  }

  const handleCopy = async () => {
    if (!shareUrl) return
    if (await copyUrl(shareUrl)) showToast('Link copied', { variant: 'success' })
    else showToast('Your browser blocked copying. Select the link and copy it yourself.', { variant: 'error' })
  }

  // Phones have a share menu of their own, with the person's contacts in it
  const canSend = isTouchDevice() && Boolean(navigator.share)
  const handleSend = async () => {
    try {
      await navigator.share({ title: timelineName, url: shareUrl })
    } catch (err) {
      if (err?.name !== 'AbortError') showToast('The share menu didn’t open. Copy the link instead.', { variant: 'error' })
    }
  }

  return (
    <section aria-labelledby="share-heading" className="space-y-3 rounded-2xl border border-gray-200 p-4">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-orange-100 text-orange-800 dark:bg-orange-500/15 dark:text-orange-300" aria-hidden="true">
          <Link2 size={16} />
        </span>
        <div className="min-w-0 space-y-0.5">
          <h3 id="share-heading" className="text-[15px] font-semibold text-text-strong">Share a link</h3>
          <p className="text-[13px] text-text-default">
            A read-only snapshot of {pluralize(events.length, 'event')}. Anyone with the link can view it and copy it into their own Timeliner.
          </p>
        </div>
      </div>

      {shareUrl ? (
        <div className="flex items-center gap-2 sm:pl-12">
          <input
            type="text"
            readOnly
            value={shareUrl}
            aria-label="Share link"
            className="h-10 min-w-0 flex-1 truncate rounded-lg border border-gray-200 bg-surface-raised px-3 text-sm text-text-default"
            onClick={(e) => e.target.select()}
          />
          <Tooltip label={copied ? 'Copied!' : 'Copy link'}>
            <button
              onClick={handleCopy}
              className="flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-gray-200 px-3 text-[13px] font-medium text-text-strong hover:bg-surface-raised transition-colors duration-150 cursor-pointer"
              aria-label="Copy share link"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={copied ? 'check' : 'copy'}
                  initial={{ scale: 0.5, rotate: -90, opacity: 0 }}
                  animate={{ scale: 1, rotate: 0, opacity: 1 }}
                  exit={{ scale: 0.5, rotate: 90, opacity: 0 }}
                  transition={SPRING.BOUNCY}
                  className="inline-flex"
                >
                  {copied ? <Check size={14} className="text-success" /> : <Copy size={14} className="text-text-muted" />}
                </motion.span>
              </AnimatePresence>
              {copied ? 'Copied' : 'Copy'}
            </button>
          </Tooltip>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 sm:pl-12">
          <span className="text-xs text-text-default" aria-hidden="true">Expires</span>
          <Segmented
            name="share-expiry"
            legend="Link expires in"
            options={EXPIRY_OPTIONS.map((o) => ({ value: o.days, label: o.label }))}
            value={expiresInDays}
            onChange={setExpiresInDays}
          />
          <span className="flex-1" />
          <button
            onClick={handleShare}
            disabled={isSharing || events.length === 0}
            className="inline-flex h-11 sm:h-9 items-center gap-2 rounded-[10px] bg-highlight px-4 text-[13px] font-semibold text-ink transition-colors duration-150 hover:bg-highlight-hover disabled:opacity-50 cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2"
          >
            {isSharing && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
            {isSharing ? 'Creating link…' : error ? 'Try again' : 'Create & copy link'}
          </button>
        </div>
      )}
      {shareUrl && canSend && (
        <div className="sm:pl-12">
          <button
            type="button"
            onClick={handleSend}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-highlight px-4 text-[13px] font-semibold text-ink active:bg-highlight-hover cursor-pointer sm:w-auto"
          >
            <Share size={14} aria-hidden="true" />
            Send link
          </button>
        </div>
      )}
      {shareUrl && packed && (
        <p className="text-[13px] text-text-default sm:pl-12">
          The server didn’t answer, so this long link holds the whole timeline itself. It works the same, but never expires.
        </p>
      )}
      {error && (
        <p role="alert" className="flex items-start gap-1.5 text-[13px] text-error sm:pl-12">
          <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
    </section>
  )
}

function ExportRow({ item, exportingKey }) {
  const isExporting = exportingKey === item.key
  const Icon = item.icon
  return (
    <button
      onClick={item.action}
      disabled={!!exportingKey}
      className={`-mx-2 flex items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors duration-150 hover:bg-surface-raised cursor-pointer disabled:cursor-default ${
        exportingKey && !isExporting ? 'opacity-50' : ''
      }`}
    >
      {isExporting ? (
        <Loader2 size={16} className="shrink-0 animate-spin text-text-default" aria-hidden="true" />
      ) : (
        <Icon size={16} className="shrink-0 text-text-default" aria-hidden="true" />
      )}
      <span className="flex min-w-0 flex-col">
        <span className="text-sm font-medium text-text-strong">{isExporting ? 'Exporting…' : item.label}</span>
        <span className="text-xs text-text-default">{item.hint}</span>
      </span>
    </button>
  )
}

export default function ExportModal({ open, onClose }) {
  const allEvents = useTimelineStore((s) => s.events)
  const filters = useTimelineStore((s) => s.filters)
  const showToast = useTimelineStore((s) => s.showToast)
  const timelineName = useTimelineStore((s) => {
    const tl = s.activeTimelineId ? s.timelines.find((t) => t.id === s.activeTimelineId) : null
    return tl?.name || 'Timeline'
  })
  const [exportingKey, setExportingKey] = useState(null)
  const [scope, setScope] = useState('all')

  // Only offer "filtered" when filters actually narrow the timeline
  const filtered = open ? getFilteredEvents(allEvents, filters) : allEvents
  const canScope = open && filtered.length !== allEvents.length
  const events = canScope && scope === 'filtered' ? filtered : allEvents

  const handleExport = async (key, fn, toastMsg) => {
    setExportingKey(key)
    try {
      const result = await fn()
      if (result === 'cancelled') {
        setExportingKey(null)
        return
      }
      // After the share sheet, the person knows where it went
      if (result !== 'shared') showToast(toastMsg, { variant: 'success' })
    } catch (err) {
      // Keep the modal open so the user can retry without reopening it
      console.error('[Timeliner] Export failed:', err)
      showToast(exportErrorMessage(err), { variant: 'error' })
      setExportingKey(null)
      return
    }
    await new Promise((r) => setTimeout(r, 250))
    setExportingKey(null)
    onClose()
  }

  // The home screen app on an iPhone can't open the print window, but its share
  // sheet prints a PDF
  const printFromSheet = isIOS() && isStandalone()

  const readItems = [
    { key: 'pdf', label: 'PDF', hint: 'Formatted pages', icon: FileDown, action: () => handleExport('pdf', () => downloadPDF(events), 'PDF saved to downloads') },
    { key: 'poster', label: 'Poster image', hint: 'One PNG to post or frame', icon: ImageDown, action: () => handleExport('poster', () => downloadPoster(events, timelineName), 'Poster saved to downloads') },
    {
      key: 'print',
      label: 'Print',
      hint: printFromSheet
        ? 'Choose Print in the share menu'
        : `Opens the print dialog${isTouchDevice() ? '' : ` · ${navigator.platform?.includes('Mac') ? '⌘P' : 'Ctrl+P'}`}`,
      icon: Printer,
      action: () => {
        if (printFromSheet) return handleExport('print', () => downloadPDF(events), 'PDF saved to downloads')
        printTimeline(events, showToast)
        onClose()
      },
    },
  ]

  const dataItems = [
    { key: 'csv', label: 'Spreadsheet', hint: 'CSV for Excel or Google Sheets', icon: Table, action: () => handleExport('csv', () => exportCSV(events), 'Exported as CSV') },
    { key: 'ics', label: 'Calendar', hint: '.ics for Google, Apple or Outlook', icon: CalendarDays, action: () => handleExport('ics', () => exportICS(events), 'Exported as calendar') },
    { key: 'json', label: 'Backup', hint: 'JSON you can import back here', icon: Braces, action: () => handleExport('json', () => exportJSON(events), 'Exported as JSON') },
  ]

  const minorItems = [
    { key: 'md', label: 'Markdown', action: () => handleExport('md', () => exportMarkdown(events), 'Exported as Markdown') },
    { key: 'txt', label: 'Plain text', action: () => handleExport('txt', () => exportPlainText(events), 'Exported as plain text') },
  ]

  return (
    <AnimatedModal
      label="Share and export"
      open={open}
      onClose={onClose}
      className="bg-surface sm:rounded-2xl shadow-2xl max-w-xl w-full sm:mx-4 max-h-[92dvh] sm:max-h-[88vh] flex flex-col overflow-hidden modal-surface"
    >
      <div className="flex shrink-0 items-start justify-between gap-4 px-5 sm:px-6 pt-4 sm:pt-5 pb-3">
        <div className="min-w-0 space-y-1">
          <h2 className="font-display text-3xl font-medium text-text-strong">Share &amp; export</h2>
          <p className="truncate text-[13px] text-text-default">
            {timelineName} · {pluralize(allEvents.length, 'event')}
          </p>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close" className="-mr-2">
          <X size={16} />
        </Button>
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 sm:px-6 pb-6 app-scroll">
        {canScope && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[10px] bg-soft-accent py-2 pl-3 pr-2 dark:bg-surface-raised">
            <span className="min-w-0 flex-1 text-[13px] text-text-default">Filters are on. What should go out?</span>
            <Segmented
              name="export-scope"
              legend="Events to include"
              options={[
                { value: 'all', label: `All ${allEvents.length} events` },
                { value: 'filtered', label: `Only ${filtered.length} filtered` },
              ]}
              value={scope}
              onChange={setScope}
            />
          </div>
        )}

        {/* A link holds one choice of events, so changing it starts over */}
        <ShareSection key={canScope ? scope : 'all'} events={events} showToast={showToast} />

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <section aria-labelledby="export-read" className="flex flex-col gap-0.5">
            <h3 id="export-read" className="mb-1.5 text-xs font-semibold text-text-default">To read or print</h3>
            {readItems.map((item) => <ExportRow key={item.key} item={item} exportingKey={exportingKey} />)}
          </section>
          <section aria-labelledby="export-data" className="flex flex-col gap-0.5">
            <h3 id="export-data" className="mb-1.5 text-xs font-semibold text-text-default">To use in other apps</h3>
            {dataItems.map((item) => <ExportRow key={item.key} item={item} exportingKey={exportingKey} />)}
            <div className="flex items-center gap-3 py-2">
              <FileText size={16} className="shrink-0 text-text-default" aria-hidden="true" />
              <span className="flex min-w-0 flex-col">
                <span className="text-sm font-medium text-text-strong">Text</span>
                <span className="flex gap-2.5 text-xs text-text-default">
                  {minorItems.map((item) => (
                    <button
                      key={item.key}
                      onClick={item.action}
                      disabled={!!exportingKey}
                      className="tap-pad underline underline-offset-2 hover:text-text-strong disabled:opacity-50 cursor-pointer"
                    >
                      {exportingKey === item.key ? 'Exporting…' : item.label}
                    </button>
                  ))}
                </span>
              </span>
            </div>
          </section>
        </div>
      </div>
    </AnimatedModal>
  )
}
