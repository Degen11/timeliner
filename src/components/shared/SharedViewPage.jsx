import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ExternalLink, Link2Off, List, GripHorizontal, LayoutGrid, MapPin, GitBranch, Clock, Copy, Sun, Moon } from 'lucide-react'
import { pluralize } from '@/utils/ui'
import { VIEWS, SITE_URL, applyDarkMode } from '@/utils/constants'
import useTimelineStore from '@/store/useTimelineStore'
import useDocumentMeta from '@/hooks/useDocumentMeta'
import TimelineViewRenderer from '@/components/timeline/TimelineViewRenderer'
import EventDetailView from '@/components/timeline/EventDetailView'
import EmptyState from './EmptyState'
import ErrorState from './ErrorState'
import SharedSkeleton from './SharedSkeleton'
import { getYearSpan } from '@/store/selectors'
import { Tooltip } from '@/components/ui/Tooltip'
import { Button } from '@/components/ui/Button'
import { loadShare } from '@/utils/loadShare'

const VIEW_OPTIONS = [
  { key: VIEWS.VERTICAL, label: 'Vertical', icon: List },
  { key: VIEWS.HORIZONTAL, label: 'Horizontal', icon: GripHorizontal },
  { key: VIEWS.GRID, label: 'Grid', icon: LayoutGrid },
  { key: VIEWS.MAP, label: 'Map', icon: MapPin },
  { key: VIEWS.GRAPH, label: 'Graph', icon: GitBranch },
]

// The link may be fine: it's worth asking again
const RETRYABLE = {
  offline: { title: 'You\u2019re offline', description: 'Reconnect to the internet and try again. The link itself may be fine.' },
  busy: { title: 'Too many tries at once', description: 'Wait a minute, then try again. The link itself is fine.' },
  failed: { title: 'This timeline didn\u2019t load', description: 'The connection dropped or the server is having trouble. The link itself may be fine, so try again in a moment.' },
}
// Nothing here will bring these back
const DEAD_LINK = {
  expired: { title: 'This link has expired', description: 'Shared timelines are only kept for a set time. Ask the person who sent it to share it again.' },
  'not-found': { title: 'This timeline isn\u2019t here', description: 'It may have been deleted. Ask the person who sent the link to share it again.' },
  invalid: { title: 'This link doesn\u2019t work', description: 'Part of it may be missing. Check you copied the whole link, or ask the person who sent it for a new one.' },
}

export default function SharedViewPage() {
  const [events, setEvents] = useState(null)
  const [meta, setMeta] = useState(null)
  const [error, setError] = useState(null) // null or a ShareError reason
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
    canonical: shareId ? `${SITE_URL}/share/${shareId}` : undefined,
    ogImage: shareId ? `${SITE_URL}/og/${encodeURIComponent(shareId)}` : undefined,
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

  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    loadShare({ id: shareId, hash: window.location.hash.slice(1) }, controller.signal).then(
      (shared) => {
        if (controller.signal.aborted) return
        setEvents(shared.events)
        setMeta(shared.meta)
      },
      (err) => {
        if (!controller.signal.aborted) setError(err.reason || 'failed')
      }
    )
    return () => controller.abort()
  }, [shareId, attempt])

  const retry = () => {
    setError(null)
    setAttempt((n) => n + 1)
  }

  const handleCopyToTimelines = async () => {
    if (!events || events.length === 0 || copied) return
    setCopied(true)
    const name = meta?.title || 'Imported Timeline'
    // Pass events directly so they're saved into the new timeline without
    // polluting or depending on the current working state.
    if (!(await saveCurrentAsTimeline(name, events))) {
      setCopied(false)
      showToast('Your browser couldn’t open your saved timelines, so nothing was copied. Try again.', { variant: 'error' })
      return
    }
    showToast(`Copied ${pluralize(events.length, 'event')} to “${name}”`, { variant: 'success' })
    setTimeout(() => setCopied(false), 3000)
  }

  if (RETRYABLE[error]) {
    const { title, description } = RETRYABLE[error]
    return <ErrorState headingLevel={1} title={title} description={description} offline={error === 'offline'} onRetry={retry} />
  }
  if (error) {
    const { title, description } = DEAD_LINK[error]
    return (
      <EmptyState headingLevel={1} icon={Link2Off} title={title} description={description}>
        <Button asChild>
          <Link to="/">Start your own timeline</Link>
        </Button>
      </EmptyState>
    )
  }

  if (!events) return <SharedSkeleton />

  if (events.length === 0) {
    return (
      <EmptyState
        headingLevel={1}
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
            <h1 className="font-display text-3xl sm:text-4xl font-medium text-text-strong">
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
            className="rounded-[10px] font-semibold"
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
