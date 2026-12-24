import { useState } from 'react'
import { useHotkeys } from 'react-hotkeys-hook'
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Copy, Check, Flag, Pencil, X } from 'lucide-react'
import useTimelineStore from '@/store/useTimelineStore'
import AnimatedModal from '@/components/shared/AnimatedModal'
import { Button } from '@/components/ui/Button'
import { Tooltip } from '@/components/ui/Tooltip'
import { getSortedEvents } from '@/store/selectors'
import { personInitials } from '@/utils/ui'
import { describeGap, formatEventDate, getDateRangeDuration, getRelativeDate, getISOYear, formatEventDateShort, safeDateCompare, toYearFraction } from '@/utils/dateUtils'
import { SORT_OPTIONS, VIEWS, getEventColor, getTagPalette } from '@/utils/constants'
import { formatEventForClipboard } from '@/utils/exportText'
import { useResolvedPhotos } from '@/hooks/useResolvedPhotos'
import renderLightbox from '@/hooks/useLightbox'

const EMPTY_PHOTOS = []
const MAX_SHARED_PEOPLE_EVENTS = 3
const PRECISION_NOTE = {
  month: 'month only',
  year: 'year only',
  decade: 'decade only',
  approximate: 'approximate',
}

function NeighborCard({ event, direction, from, onOpen }) {
  const isBefore = direction === 'before'
  const sameDay = event && from?.length === 10 && from === event.dateStart
  const gap = sameDay ? 'same day' : event ? describeGap(from, event.dateStart) : null
  if (!event) {
    return (
      <div className="flex flex-col justify-center rounded-xl border border-dashed border-gray-200 px-3.5 py-3 text-xs text-text-muted">
        {isBefore ? 'Nothing earlier' : 'Nothing later'}
      </div>
    )
  }
  return (
    <button
      type="button"
      onClick={() => onOpen(event)}
      aria-label={`${isBefore ? 'Previous' : 'Next'} event: ${event.title}`}
      className="flex min-w-0 flex-col gap-1 rounded-xl border border-gray-200 bg-surface-raised px-3.5 py-3 items-start text-left transition-colors duration-150 hover:border-gray-300 hover:bg-soft-accent cursor-pointer"
    >
      <span className={`flex w-full items-center gap-1.5 text-xs text-text-muted ${isBefore ? '' : 'justify-between'}`}>
        {isBefore && <ArrowLeft size={12} aria-hidden="true" />}
        {gap ? (gap.startsWith('same') ? gap : `${gap} ${isBefore ? 'earlier' : 'later'}`) : isBefore ? 'Before' : 'After'}
        {!isBefore && <ArrowRight size={12} aria-hidden="true" />}
      </span>
      <span className="line-clamp-2 text-sm font-semibold leading-snug text-text-strong">{event.title}</span>
      <span className="text-[13px] text-text-default">{formatEventDate(event)}</span>
    </button>
  )
}

/**
 * Read-only event detail view. Opens from any card click (via the store's
 * detailEvent); editing is an explicit action via the Edit button (main app
 * only — omit onEdit for read-only contexts like the shared view).
 * `sequence` is the order the timeline shows events in, for prev/next.
 */
export default function EventDetailView({ events = [], sequence, onEdit }) {
  const storedEvent = useTimelineStore((s) => s.detailEvent)
  const closeEventDetail = useTimelineStore((s) => s.closeEventDetail)
  const openEventDetail = useTimelineStore((s) => s.openEventDetail)
  const setFilters = useTimelineStore((s) => s.setFilters)

  const [lightboxIndex, setLightboxIndex] = useState(null)
  const [copied, setCopied] = useState(false)

  const open = !!storedEvent
  // Prefer the live copy so edits made elsewhere show here
  const event = open ? events.find((e) => e.id === storedEvent.id) || storedEvent : null
  const order = open ? sequence || getSortedEvents(events, SORT_OPTIONS.DATE_ASC) : []
  const index = open ? order.findIndex((e) => e.id === event.id) : -1
  const prev = index > 0 ? order[index - 1] : null
  const next = index >= 0 && index < order.length - 1 ? order[index + 1] : null

  const resolvedPhotos = useResolvedPhotos(event?.photos || EMPTY_PHOTOS)
  const lightboxPhotos = resolvedPhotos.filter((p) => p.url)
  const duration = open && event.dateStart && event.dateEnd ? getDateRangeDuration(event.dateStart, event.dateEnd) : null
  const relative = open ? getRelativeDate(event.dateStart) : null
  const precisionNote = open ? PRECISION_NOTE[event.datePrecision] : null

  // Other events with this event's first person, not already shown as neighbors
  const sharedPerson = open ? event.people?.[0] : null
  const withPerson = sharedPerson ? order.filter((e) => e.people?.includes(sharedPerson)) : []
  const eventTime = open ? toYearFraction(event.dateStart) : null
  const distance = (e) => {
    const time = toYearFraction(e.dateStart)
    return time == null || eventTime == null ? Infinity : Math.abs(time - eventTime)
  }
  // Closest in time, then listed oldest first
  const sharedEvents = withPerson
    .filter((e) => e.id !== event.id && e.id !== prev?.id && e.id !== next?.id)
    .map((e) => ({ event: e, distance: distance(e) }))
    .sort((a, b) => (a.distance === b.distance ? 0 : a.distance - b.distance))
    .slice(0, MAX_SHARED_PEOPLE_EVENTS)
    .map((r) => r.event)
    .sort((a, b) => safeDateCompare(a.dateStart, b.dateStart))
  const sharedHeading = `${eventTime == null ? 'More' : 'Around this time'} with ${sharedPerson}`

  // Filters, map and review only make sense in the main app
  const inApp = !!onEdit

  const go = (target) => {
    if (!target) return
    setLightboxIndex(null)
    setCopied(false)
    openEventDetail(target)
  }

  useHotkeys('left', () => go(prev), { enabled: open && lightboxIndex === null }, [prev, lightboxIndex])
  useHotkeys('right', () => go(next), { enabled: open && lightboxIndex === null }, [next, lightboxIndex])

  const filterBy = (key, value) => {
    const { filters } = useTimelineStore.getState()
    if (!filters[key].includes(value)) setFilters({ ...filters, [key]: [...filters[key], value] })
    closeEventDetail()
  }

  const showOnMap = () => {
    useTimelineStore.getState().setActiveView(VIEWS.MAP)
    closeEventDetail()
  }

  const checkDate = () => {
    closeEventDetail()
    useTimelineStore.getState().toggleReviewMode()
  }

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(formatEventForClipboard(event))
      setCopied(true)
      useTimelineStore.getState().showToast('Copied to clipboard', { variant: 'success' })
    } catch {
      useTimelineStore.getState().showToast('Copy failed — clipboard not available', { variant: 'error' })
    }
  }

  const navBtnCls =
    'flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-[9px] border border-gray-200 bg-surface text-text-default transition-colors duration-150 hover:bg-surface-raised hover:text-text-strong disabled:opacity-40 disabled:pointer-events-none cursor-pointer'

  return (
    <AnimatedModal
      open={open}
      onClose={closeEventDetail}
      label={event ? `Details for ${event.title}` : 'Event details'}
      className="bg-surface sm:rounded-2xl shadow-2xl max-w-xl w-full sm:mx-4 max-h-[92dvh] sm:max-h-[88vh] flex flex-col overflow-hidden modal-surface"
    >
      {event && (
        <>
          <div className="flex shrink-0 items-center gap-1 pl-5 sm:pl-6 pr-3 pt-3">
            <span className="flex-1 text-xs text-text-default">
              {index >= 0 && order.length > 1 ? `Event ${index + 1} of ${order.length}` : ''}
            </span>
            {order.length > 1 && (
              <>
                <Tooltip label={prev ? `Previous: ${prev.title}` : 'Nothing earlier'} shortcut="←">
                  <button type="button" onClick={() => go(prev)} disabled={!prev} aria-label={prev ? `Previous event: ${prev.title}` : 'No previous event'} className={navBtnCls}>
                    <ChevronLeft size={16} />
                  </button>
                </Tooltip>
                <Tooltip label={next ? `Next: ${next.title}` : 'Nothing later'} shortcut="→">
                  <button type="button" onClick={() => go(next)} disabled={!next} aria-label={next ? `Next event: ${next.title}` : 'No next event'} className={navBtnCls}>
                    <ChevronRight size={16} />
                  </button>
                </Tooltip>
              </>
            )}
            <Button variant="ghost" size="icon" onClick={closeEventDetail} aria-label="Close details" className="ml-1">
              <X size={16} />
            </Button>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 sm:px-6 pt-2 pb-6 app-scroll">
            {lightboxPhotos.length > 0 && (
              <button
                type="button"
                onClick={() => setLightboxIndex(0)}
                className="block w-full overflow-hidden rounded-xl cursor-zoom-in"
                aria-label="View photo"
              >
                <img src={lightboxPhotos[0].url} alt="" className="h-52 w-full object-cover" />
              </button>
            )}

            <div className="space-y-1.5">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: getEventColor(event).dot }} aria-hidden="true" />
                <span className="text-[17px] text-text-default">{formatEventDate(event)}</span>
                {(precisionNote || duration || relative) && (
                  <span className="text-xs text-text-muted">
                    {[duration, precisionNote, relative].filter(Boolean).join(' · ')}
                  </span>
                )}
              </p>
              <h2 className="font-display text-[34px] sm:text-4xl font-medium leading-tight wrap-anywhere text-text-strong">{event.title}</h2>
            </div>

            {event.flagged && (
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-[10px] border border-flag/20 bg-flag-light py-2 pl-3 pr-2 text-[13px] text-rose-800 dark:text-rose-200">
                <Flag size={14} className="shrink-0 text-flag" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  {event.dateRaw && event.dateRaw !== event.dateStart ? (
                    <>The text says <q className="font-semibold">{event.dateRaw}</q></>
                  ) : (
                    event.flagReason || 'Date flagged for review'
                  )}
                </span>
                {inApp && (
                  <button type="button" onClick={checkDate} className="tap-pad h-8 sm:h-7 rounded-[7px] border border-flag/30 bg-surface px-2.5 text-xs font-semibold text-rose-700 hover:bg-flag-light dark:text-rose-300 transition-colors duration-150 cursor-pointer">
                    Check date
                  </button>
                )}
              </div>
            )}

            {event.description && <p className="text-base leading-relaxed wrap-anywhere text-text-strong/90">{event.description}</p>}

            {(event.location || event.people?.length > 0 || event.tags?.length > 0) && (
              <dl className="grid grid-cols-[5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2.5 text-sm">
                {event.location && (
                  <>
                    <dt className="text-xs font-semibold text-text-default">Where</dt>
                    <dd className="flex min-w-0 flex-wrap items-center gap-x-2.5 text-text-strong">
                      <span className="min-w-0 wrap-anywhere">{event.location}</span>
                      {inApp && (
                        <button type="button" onClick={showOnMap} className="tap-pad shrink-0 text-xs text-text-default underline underline-offset-2 hover:text-text-strong cursor-pointer">
                          Show on map
                        </button>
                      )}
                    </dd>
                  </>
                )}
                {event.people?.length > 0 && (
                  <>
                    <dt className="text-xs font-semibold text-text-default">Who</dt>
                    <dd className="flex flex-wrap gap-1.5">
                      {event.people.map((person) => {
                        const content = (
                          <>
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-soft-accent text-[10px] font-semibold text-text-default dark:bg-surface-raised" aria-hidden="true">
                              {personInitials(person)}
                            </span>
                            <span className="truncate">{person}</span>
                          </>
                        )
                        const cls = 'inline-flex min-w-0 max-w-full h-9 sm:h-7 items-center gap-1.5 rounded-full border border-gray-200 bg-surface pl-1 pr-2.5 text-[13px] text-text-strong'
                        return inApp ? (
                          <button key={person} type="button" onClick={() => filterBy('people', person)} aria-label={`Filter timeline by ${person}`} className={`${cls} hover:bg-surface-raised cursor-pointer`}>
                            {content}
                          </button>
                        ) : (
                          <span key={person} className={cls}>{content}</span>
                        )
                      })}
                    </dd>
                  </>
                )}
                {event.tags?.length > 0 && (
                  <>
                    <dt className="text-xs font-semibold text-text-default">Tags</dt>
                    <dd className="flex flex-wrap gap-1.5">
                      {event.tags.map((tag) => {
                        const content = (
                          <>
                            <span className="size-2 rounded-[2px]" style={{ backgroundColor: getTagPalette(tag).activeBg }} aria-hidden="true" />
                            {tag}
                          </>
                        )
                        const cls = 'inline-flex min-w-0 max-w-full h-9 sm:h-7 items-center gap-1.5 rounded-full border border-gray-200 bg-surface px-2.5 text-[13px] capitalize text-text-default'
                        return inApp ? (
                          <button key={tag} type="button" onClick={() => filterBy('tags', tag)} aria-label={`Filter timeline by ${tag}`} className={`${cls} hover:bg-surface-raised cursor-pointer`}>
                            {content}
                          </button>
                        ) : (
                          <span key={tag} className={cls}>{content}</span>
                        )
                      })}
                    </dd>
                  </>
                )}
              </dl>
            )}

            {lightboxPhotos.length > 1 && (
              <div className="grid grid-cols-4 gap-1.5">
                {lightboxPhotos.slice(1).map((photo, i) => (
                  <button
                    key={photo.name}
                    type="button"
                    onClick={() => setLightboxIndex(i + 1)}
                    className="aspect-square overflow-hidden rounded-lg cursor-zoom-in"
                    aria-label={`View photo ${i + 2}`}
                  >
                    <img src={photo.url} alt="" className="h-full w-full object-cover" loading="lazy" />
                  </button>
                ))}
              </div>
            )}

            {order.length > 1 && index >= 0 && (
              <section className="space-y-2 pt-1" aria-label="Before and after">
                <h3 className="text-xs font-semibold text-text-default">Before and after</h3>
                <div className="grid grid-cols-2 gap-2.5">
                  <NeighborCard event={prev} direction="before" from={event.dateStart} onOpen={go} />
                  <NeighborCard event={next} direction="after" from={event.dateStart} onOpen={go} />
                </div>
              </section>
            )}

            {sharedEvents.length > 0 && (
              <section className="space-y-1" aria-label={sharedHeading}>
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-xs font-semibold text-text-default">{sharedHeading}</h3>
                  {inApp && (
                    <button type="button" onClick={() => filterBy('people', sharedPerson)} className="tap-pad shrink-0 text-xs text-text-default underline underline-offset-2 hover:text-text-strong cursor-pointer">
                      See all {withPerson.length}
                    </button>
                  )}
                </div>
                {sharedEvents.map((rel) => (
                  <button
                    key={rel.id}
                    type="button"
                    onClick={() => go(rel)}
                    className="-mx-2 flex w-full items-baseline gap-3 rounded-lg px-2 py-3 sm:py-1.5 text-left transition-colors duration-150 hover:bg-surface-raised cursor-pointer"
                  >
                    <span className="w-10 shrink-0 text-[13px] text-text-default">
                      {getISOYear(rel.dateStart, null) ?? formatEventDateShort(rel)}
                    </span>
                    <span className="truncate text-sm text-text-strong">{rel.title}</span>
                  </button>
                ))}
              </section>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2 border-t border-gray-200 bg-surface-raised px-5 sm:px-6 py-3">
            <button
              type="button"
              onClick={copyText}
              className="-ml-2.5 flex h-11 sm:h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-text-default transition-colors duration-150 hover:bg-surface hover:text-text-strong cursor-pointer"
            >
              {copied ? <Check size={14} className="text-success" /> : <Copy size={14} />}
              {copied ? 'Copied' : 'Copy text'}
            </button>
            <span className="hidden flex-1 text-center text-xs text-text-muted sm:block" aria-hidden="true">
              {order.length > 1 && (
                <>
                  <kbd className="rounded-[5px] border border-gray-300 bg-surface px-1.5 font-sans">←</kbd>{' '}
                  <kbd className="rounded-[5px] border border-gray-300 bg-surface px-1.5 font-sans">→</kbd> to step through
                </>
              )}
            </span>
            <span className="flex-1 sm:hidden" />
            {onEdit && (
              <button
                type="button"
                onClick={() => {
                  closeEventDetail()
                  onEdit(event)
                }}
                className="inline-flex h-11 sm:h-9 items-center gap-1.5 rounded-[10px] bg-highlight px-4 text-sm font-semibold text-ink transition-colors duration-150 hover:bg-highlight-hover cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2"
              >
                <Pencil size={13} />
                Edit
              </button>
            )}
          </div>

          {renderLightbox({ photos: lightboxPhotos, lightboxIndex, setLightboxIndex, event })}
        </>
      )}
    </AnimatedModal>
  )
}

