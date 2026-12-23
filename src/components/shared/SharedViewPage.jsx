import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ExternalLink, Link2Off, List, GripHorizontal, LayoutGrid, MapPin, GitBranch, Clock, Copy, Sun, Moon } from 'lucide-react'
import LZString from 'lz-string'
import { pluralize } from '@/utils/ui'
import { VIEWS, applyDarkMode } from '@/utils/constants'
import useTimelineStore from '@/store/useTimelineStore'
import useDocumentMeta from '@/hooks/useDocumentMeta'
import TimelineViewRenderer from '@/components/timeline/TimelineViewRenderer'
import EventDetailView from '@/components/timeline/EventDetailView'
import EmptyState from './EmptyState'
import { getYearSpan } from '@/store/selectors'
import { Tooltip } from '@/components/ui/Tooltip'
import { Button } from '@/components/ui/Button'
import { parseLooseEvents } from '@/schemas/event'

const VIEW_OPTIONS = [
  { key: VIEWS.VERTICAL, label: 'Vertical', icon: List },
  { key: VIEWS.HORIZONTAL, label: 'Horizontal', icon: GripHorizontal },
  { key: VIEWS.GRID, label: 'Grid', icon: LayoutGrid },
  { key: VIEWS.MAP, label: 'Map', icon: MapPin },
  { key: VIEWS.GRAPH, label: 'Graph', icon: GitBranch },
]

export default function SharedViewPage() {
  const [events, setEvents] = useState(null)
  const [meta, setMeta] = useState(null)
  const [error, setError] = useState(null) // null | 'invalid' | 'expired' | 'not-found'
  const [activeView, setActiveView] = useState(VIEWS.VERTICAL)
  const [copied, setCopied] = useState(false)
  const [darkMode, setDarkMode] = useState(() => document.documentElement.classList.contains('dark'))
  const [searchParams] = useSearchParams()

  const saveCurrentAsTimeline = useTimelineStore((s) => s.saveCurrentAsTimeline)
  const showToast = useTimelineStore((s) => s.showToast)

  const sharedTitle = meta?.title || 'Shared Timeline'
  const shareId = searchParams.get('id')
  useDocumentMeta({
    title: events ? `${sharedTitle} — Timeliner` : 'Timeliner',
    description: events
      ? `View "${sharedTitle}" — a timeline with ${events.length} event${events.length !== 1 ? 's' : ''}, created with Timeliner.`
      : undefined,
    canonical: shareId ? `https://timeliner.app/share/${shareId}` : undefined,
    ogImage: shareId ? `https://timeliner.app/og/${encodeURIComponent(shareId)}` : undefined,
    // Shared timelines are user content, not site pages — keep them out of search
    // (matches the noindex on the crawler HTML served by api/share.js).
    noindex: true,
  })

  const toggleDarkMode = () => {
    setDarkMode((prev) => {
      const next = !prev
      applyDarkMode(next, { animate: true })
      return next
    })
  }

  useEffect(() => {
    async function loadShare() {
      // Check for server-side share ID first
      const shareId = searchParams.get('id')
      if (shareId) {
        try {
          const res = await fetch(`/api/share?id=${encodeURIComponent(shareId)}`)
          if (res.ok) {
            const result = await res.json()
            if (result && result.events) {
              // Shared data is untrusted (anyone can create a share) — coerce it
              // through the loose schema before rendering or copying it.
              setEvents(parseLooseEvents(result.events))
              setMeta(result.meta || {})
              return
            }
          } else if (res.status === 410) {
            setError('expired')
            return
          } else if (res.status === 404) {
            setError('not-found')
            return
          }
        } catch {
          // fall through to hash-based
        }
      }

      // Fall back to hash-based LZ decoding
      try {
        const hash = window.location.hash.slice(1)
        if (!hash) {
          setError('invalid')
          return
        }
        const json = LZString.decompressFromEncodedURIComponent(hash)
        const data = JSON.parse(json)
        setEvents(parseLooseEvents(data))
      } catch {
        setError('invalid')
      }
    }

    loadShare()
  }, [searchParams])

  const handleCopyToTimelines = () => {
    if (!events || events.length === 0) return
    const name = meta?.title || 'Imported Timeline'
    // Pass events directly so they're saved into the new timeline without
    // polluting or depending on the current working state.
    saveCurrentAsTimeline(name, events)
    setCopied(true)
    showToast(`Copied ${events.length} events to "${name}"`)
    setTimeout(() => setCopied(false), 3000)
  }

  if (error) {
    const errorMessages = {
      expired: { title: 'This link has expired', description: 'Shared timelines are only kept for a set time. Ask the person who sent it to share it again.' },
      'not-found': { title: 'We can\u2019t find this timeline', description: 'It may have been deleted. Ask the person who sent the link to share it again.' },
      invalid: { title: 'This link doesn\u2019t work', description: 'Part of it may be missing. Check you copied the whole link, or ask the person who sent it for a new one.' },
    }
    const { title, description } = errorMessages[error] || errorMessages.invalid
    return (
      <EmptyState icon={Link2Off} title={title} description={description}>
        <Button asChild>
          <Link to="/">Start your own timeline</Link>
        </Button>
      </EmptyState>
    )
  }

  if (!events) {
    return (
      <div className="flex items-center justify-center py-16">
        <span className="animate-spin h-6 w-6 border-2 border-gray-300 border-t-primary rounded-full" />
      </div>
    )
  }

  if (events.length === 0) {
    return (
      <EmptyState
        icon={Clock}
        title="This timeline is empty"
        description="The shared timeline doesn't contain any events."
      >
        <Link
          to="/"
          className="text-sm text-secondary hover:underline inline-flex items-center gap-1"
        >
          Create your own timeline <ExternalLink size={12} />
        </Link>
      </EmptyState>
    )
  }

  const span = getYearSpan(events)

  return (
    <div>
      <div className="mb-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-text-strong tracking-tight">
              {meta?.title || 'Shared Timeline'}
            </h1>
            <p className="text-sm text-text-default mt-0.5">
              {pluralize(events.length, 'event')}
              {span && <> · {span.min === span.max ? span.min : `${span.min}–${span.max}`}</>}
              {' · '}View only
            </p>
          </div>
          <Button
            onClick={handleCopyToTimelines}
            disabled={copied}
            className="rounded-[10px] bg-text-strong text-canvas dark:text-canvas font-semibold hover:bg-text-strong hover:opacity-90"
          >
            <Copy size={14} />
            {copied ? 'Copied' : 'Copy to my timelines'}
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
          <div className="flex items-center gap-0.5 rounded-[10px] bg-soft-accent dark:bg-surface-raised p-0.5">
            {VIEW_OPTIONS.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveView(key)}
                className={`flex h-10 sm:h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium transition-all cursor-pointer ${
                  activeView === key ? 'bg-surface text-text-strong shadow-sm' : 'text-text-default hover:text-text-strong'
                }`}
                aria-label={label}
                aria-pressed={activeView === key}
              >
                <Icon size={14} />
                <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-1">
            <Link to="/" className="text-[13px] text-text-default underline decoration-gray-300 underline-offset-4 hover:text-text-strong hover:decoration-current">
              Make your own
            </Link>
            <Tooltip label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}>
              <Button variant="ghost" size="icon" onClick={toggleDarkMode} aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}>
                {darkMode ? <Sun size={16} /> : <Moon size={16} />}
              </Button>
            </Tooltip>
          </div>
        </div>
      </div>

      {/* Same dispatcher as the editor, so the shared page gets its per-view
          error boundary and skeletons, read-only */}
      <TimelineViewRenderer activeView={activeView} events={events} editable={false} />

      {/* Read-only detail view (no onEdit — shared timelines aren't editable) */}
      <EventDetailView events={events} />
    </div>
  )
}
