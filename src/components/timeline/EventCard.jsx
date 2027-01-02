import { useRef, useState } from 'react'
import { motion, AnimatePresence, useMotionValue, useTransform } from 'framer-motion'
import { MapPin, Pencil, Repeat, Link, FileText, Music, ExternalLink, Copy, Check, Flag, Trash2, MoreHorizontal, User } from 'lucide-react'
import { Tooltip } from '@/components/ui/Tooltip'
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@/components/ui/DropdownMenu'
import { formatEventDateShort, getDateParts, getRelativeDate } from '@/utils/dateUtils'
import { CARD_STYLE, CAN_HOVER, SWIPE_ACTION_PX, getEventColor, getTagPalette, SPRING, isSafeLinkUrl } from '@/utils/constants'
import { haptic } from '@/utils/haptics'
import { formatEventForClipboard } from '@/utils/exportText'
import SearchHighlight from '@/components/shared/SearchHighlight'
import renderLightbox from '@/hooks/useLightbox'
import { useResolvedPhotos } from '@/hooks/useResolvedPhotos'
import { PhotoPreview, CompactPhotoPreview } from './PhotoPreview'
import useTimelineStore from '@/store/useTimelineStore'

const EMPTY_PHOTOS = []
const EMPTY_FILTER = []

// Date line above the title: the year leads, finer detail and precision follow.
function EventDateColumn({ event, underYear }) {
  const parts = getDateParts(event)
  const { precisionLabel, approximate, duration } = parts
  let { main, sub, end } = parts
  let quiet = false
  // The year heading beside the card already says the year, so lead with
  // the part of the date that tells cards apart ("Mar 14", "Jul", "to 1889")
  if (underYear && main && !precisionLabel) {
    if (sub) {
      main = sub.replace(/^([A-Z][a-z]{2})[a-z]+$/, '$1')
      sub = null
    } else if (end) {
      main = `to ${end}`
      end = null
    } else {
      main = 'Year only'
      quiet = true
    }
  }
  const relative = getRelativeDate(event.dateStart)
  return (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 pl-4 pr-20 pt-3.5 @md:pl-5">
      {main ? (
        <span
          className={`leading-tight tabular-nums ${quiet ? 'text-sm font-semibold text-text-muted' : underYear ? 'text-sm font-semibold text-text-default' : 'font-display text-[25px] font-medium text-text-strong'} ${
            approximate ? 'underline decoration-dotted decoration-highlight decoration-[1.5px] underline-offset-[5px]' : ''
          }`}
        >
          {main}
        </span>
      ) : (
        <span className="text-base text-text-muted">{event.dateRaw || 'Undated'}</span>
      )}
      {sub && <span className="text-xs text-text-muted">{sub}</span>}
      {end && <span className="text-xs text-text-muted whitespace-nowrap">→ {end}</span>}
      {precisionLabel && (
        <span className="text-[10px] font-semibold uppercase tracking-wider text-orange-700 dark:text-orange-400">
          {precisionLabel}
        </span>
      )}
      {duration && <span className="text-[11px] text-text-muted">{duration}</span>}
      {relative && (
        // Keep every card quiet: reveal the relative date on hover (always visible on touch devices)
        <span className="text-[11px] text-text-muted [@media(hover:hover)]:@max-md:hidden [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 transition-opacity duration-150">
          {relative}
        </span>
      )}
    </div>
  )
}

function SelectMark({ checked }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-150 ${
        checked ? 'border-highlight bg-highlight text-ink' : 'border-gray-400 bg-surface'
      }`}
    >
      {checked && <Check size={14} strokeWidth={3} />}
    </span>
  )
}

// `underYear`: a year heading sits beside the card, so the date column skips
// the year. `fill`: stretch to the height of the grid cell. `onSelect`: touch
// select mode, where a tap anywhere on the card picks it.
function EventCard({ event, compact = false, editable = false, swipeable = false, isSelected = false, underYear = false, fill = false, onSelect, onEdit, searchQuery = '' }) {
  const [lightboxIndex, setLightboxIndex] = useState(null)
  const [copied, setCopied] = useState(false)

  const resolvedPhotos = useResolvedPhotos(event.photos || EMPTY_PHOTOS)
  const lightboxPhotos = resolvedPhotos.filter((p) => p.url)

  const setFilters = useTimelineStore((s) => s.setFilters)
  const filterPeople = useTimelineStore((s) => s.filters?.people ?? EMPTY_FILTER)
  const filterTags = useTimelineStore((s) => s.filters?.tags ?? EMPTY_FILTER)
  const toggleReviewMode = useTimelineStore((s) => s.toggleReviewMode)

  const openReview = (e) => {
    e.stopPropagation()
    toggleReviewMode()
  }

  // Active-filter treatment so badges read as toggles, not just links
  const badgeCls = (isActive, isPeople) =>
    `cursor-pointer transition-all duration-100 ${
      isActive
        ? `ring-2 ring-secondary/50 ${isPeople ? 'rounded-lg' : 'rounded-full'}`
        : 'hover:opacity-75'
    }`

  const toggleTagFilter = (tag) => {
    const { filters } = useTimelineStore.getState()
    const tags = filters.tags.includes(tag)
      ? filters.tags.filter((t) => t !== tag)
      : [...filters.tags, tag]
    setFilters({ ...filters, tags })
  }

  const togglePersonFilter = (person) => {
    const { filters } = useTimelineStore.getState()
    const people = filters.people.includes(person)
      ? filters.people.filter((p) => p !== person)
      : [...filters.people, person]
    setFilters({ ...filters, people })
  }

  const copyToClipboard = async (e) => {
    e.stopPropagation()
    try {
      await navigator.clipboard.writeText(formatEventForClipboard(event))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
      useTimelineStore.getState().showToast('Copied to clipboard', { variant: 'success' })
    } catch {
      useTimelineStore.getState().showToast('Copy failed — clipboard not available', { variant: 'error' })
    }
  }

  const selectedCls = isSelected ? ' border-highlight/50 bg-highlight/[0.04] selection-glow' : ''
  // Compact rows keep the frosted list style; the full card is a solid surface
  // that marks hover with its border instead of lifting
  const cardCls = compact
    ? `group ${CARD_STYLE.base} ${CARD_STYLE.hover} ${CARD_STYLE.transition} px-3 py-2.5 sm:px-4 active:scale-[0.995] sm:active:scale-100${selectedCls}`
    : `group @container relative rounded-xl border border-gray-200 bg-surface transition-[border-color,box-shadow] duration-200 hover:border-gray-300 hover:shadow-[0_2px_12px_-4px_rgba(60,45,20,0.18)] active:scale-[0.995] sm:active:scale-100${fill ? ' flex h-full flex-col' : ''}${selectedCls}`

  // Card click opens the read-only detail view; editing is the pencil (or the
  // Edit button inside the detail view)
  const openEventDetail = useTimelineStore((s) => s.openEventDetail)

  // Touch swipe: left deletes (with the usual undo toast), right toggles the flag
  const swipeEnabled = swipeable && editable && !CAN_HOVER && !onSelect
  const swipeX = useMotionValue(0)
  const flagHintOpacity = useTransform(swipeX, [0, SWIPE_ACTION_PX], [0, 1])
  const deleteHintOpacity = useTransform(swipeX, [-SWIPE_ACTION_PX, 0], [1, 0])
  const wasSwiped = useRef(false)

  const handleSwipeEnd = (_e, info) => {
    const { deleteEvent, updateEvent, showToast } = useTimelineStore.getState()
    if (info.offset.x <= -SWIPE_ACTION_PX) {
      haptic('heavy')
      deleteEvent(event.id)
    } else if (info.offset.x >= SWIPE_ACTION_PX) {
      haptic('medium')
      if (event.flagged) {
        updateEvent(event.id, { flagged: false, flagReason: null })
        showToast('Flag removed')
      } else {
        updateEvent(event.id, { flagged: true, flagReason: 'Flagged for review' })
        showToast('Flagged for review')
      }
    }
  }

  // Capture phase, so person, tag and photo buttons inside the card pick it too
  const handleSelectTap = (e) => {
    e.preventDefault()
    e.stopPropagation()
    haptic('light')
    onSelect(event.id)
  }

  const handleCardClick = (e) => {
    // A swipe ends with a click; swallow it so it doesn't open the detail view
    // or toggle selection in the wrapping view
    if (wasSwiped.current) {
      wasSwiped.current = false
      e.stopPropagation()
      return
    }
    if (e.shiftKey || e.metaKey || e.ctrlKey) return
    if (window.getSelection()?.toString()) return
    if (e.target.closest('[data-no-edit]')) return
    openEventDetail(event)
  }

  const handleCardKeyDown = (e) => {
    // Only activate on the card itself — inner buttons handle their own keys
    if (e.target !== e.currentTarget) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      if (onSelect) onSelect(event.id)
      else openEventDetail(event)
    }
  }

  // Tag-color edge ties the card to its timeline dot
  const cardStyle = compact
    ? { borderLeftWidth: 3, borderLeftColor: getEventColor(event).dot, cursor: 'pointer' }
    : { cursor: 'pointer' }

  const card = (
    <motion.div
      data-vt-id={event.id}
      className={cardCls}
      onClickCapture={onSelect && handleSelectTap}
      onClick={handleCardClick}
      onKeyDown={handleCardKeyDown}
      role="button"
      tabIndex={0}
      aria-label={onSelect ? `Select ${event.title}` : `View details for ${event.title}`}
      aria-pressed={onSelect ? isSelected : undefined}
      style={swipeEnabled ? { ...cardStyle, x: swipeX } : cardStyle}
      data-event-card
      {...(swipeEnabled && {
        drag: 'x',
        dragDirectionLock: true,
        dragSnapToOrigin: true,
        dragElastic: 0.6,
        onPointerDown: () => { wasSwiped.current = false },
        onDragStart: () => { wasSwiped.current = true },
        onDragEnd: handleSwipeEnd,
      })}
    >
      {compact ? (
        <div className="flex items-center gap-3">
          {onSelect && <SelectMark checked={isSelected} />}
          <span className="min-w-12 max-w-32 shrink-0 truncate text-sm font-medium text-secondary">
            {formatEventDateShort(event)}
          </span>
          <h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-text-strong" title={event.title}>
            <SearchHighlight text={event.title} query={searchQuery} />
          </h3>
          {event.flagged && (
            <Tooltip label={event.flagReason ? `${event.flagReason}. Click to review` : 'Click to review'}>
              <button
                type="button"
                data-no-edit
                onClick={openReview}
                className="tap-pad shrink-0 text-flag hover:text-flag/80 transition-colors cursor-pointer"
                aria-label={`Flagged: ${event.flagReason || 'ambiguous date'}. Click to review.`}
              >
                <Flag size={13} />
              </button>
            </Tooltip>
          )}
          {event.people?.length > 0 && (
            <span className="hidden sm:flex shrink-0 items-center gap-1 text-xs text-text-muted" title={event.people.join(', ')}>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); togglePersonFilter(event.people[0]) }}
                className={`max-w-32 truncate ${badgeCls(filterPeople.includes(event.people[0]), true)}`}
                aria-label={`Filter by ${event.people[0]}`}
                aria-pressed={filterPeople.includes(event.people[0])}
              >
                {event.people[0]}
              </button>
              {event.people.length > 1 && <span>+{event.people.length - 1}</span>}
            </span>
          )}
          {event.tags?.length > 0 && (
            <span className="hidden sm:flex w-[6.5rem] shrink-0 items-center gap-1.5 text-xs capitalize text-text-default" title={event.tags.join(', ')}>
              <span className="size-2 shrink-0 rounded-[2px]" style={{ backgroundColor: getTagPalette(event.tags[0]).activeBg }} aria-hidden="true" />
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); toggleTagFilter(event.tags[0]) }}
                className={`truncate capitalize ${badgeCls(filterTags.includes(event.tags[0]), false)}`}
                aria-label={`Filter by ${event.tags[0]}`}
                aria-pressed={filterTags.includes(event.tags[0])}
              >
                {event.tags[0]}
              </button>
              {event.tags.length > 1 && <span className="text-text-muted">+{event.tags.length - 1}</span>}
            </span>
          )}
          {event.photos?.length > 0 && (
            <div data-no-edit>
              <CompactPhotoPreview
                filenames={event.photos}
                onOpenLightbox={(i) => setLightboxIndex(i)}
              />
            </div>
          )}
        </div>
      ) : (
        <>
          {lightboxPhotos.length > 0 && (
            <div className="overflow-hidden rounded-t-[13px]" data-no-edit>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  setLightboxIndex(0)
                }}
                className="block w-full cursor-zoom-in"
                aria-label="View photo"
              >
                <img
                  src={lightboxPhotos[0].url}
                  alt=""
                  className="w-full h-44 sm:h-52 object-cover"
                  loading="lazy"
                />
              </button>
            </div>
          )}

          <div className={`${fill ? 'flex-1 content-start' : ''}`}>
            <EventDateColumn event={event} underYear={underYear} />

            <div className="flex min-w-0 items-start gap-3 px-4 pt-0.5 pb-4 @md:px-5">
              <div className="flex-1 min-w-0">
                <h3 className="wrap-anywhere font-display text-[25px] sm:text-[27px] font-medium leading-[1.15] text-text-strong" title={event.title}>
                  <SearchHighlight text={event.title} query={searchQuery} />
                </h3>
                {event.description && (
                  <p className="wrap-anywhere mt-1 text-[15px] text-text-default leading-relaxed">
                    <SearchHighlight text={event.description} query={searchQuery} />
                  </p>
                )}

                <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 pointer-coarse:gap-y-2.5 empty:hidden">
                {(event.location || event.people?.length > 0 || event.recurrence) && (
                  <div className="contents text-sm text-secondary">
                    {event.location && (
                      <div className="flex items-center gap-2 min-w-0">
                        <MapPin size={14} className="shrink-0 text-text-muted" aria-hidden="true" />
                        <span className="truncate" title={event.location}>{event.location}</span>
                      </div>
                    )}
                    {event.people?.length > 0 && (
                      <div className="flex items-start gap-2 min-w-0">
                        <User size={14} className="mt-0.5 shrink-0 text-text-muted" aria-hidden="true" />
                        <span className="min-w-0">
                          {event.people.map((person, i) => {
                            const active = filterPeople.includes(person)
                            return (
                              <span key={person}>
                                <button
                                  type="button"
                                  onClick={(e) => { e.stopPropagation(); togglePersonFilter(person) }}
                                  className={`tap-pad [--tap-pad:4px] rounded-sm text-left cursor-pointer transition-colors duration-100 underline-offset-[3px] ${
                                    active
                                      ? 'font-medium text-text-strong underline decoration-highlight decoration-2'
                                      : 'hover:text-text-strong hover:underline'
                                  }`}
                                  aria-label={`Filter by ${person}`}
                                  aria-pressed={active}
                                >
                                  {person}
                                </button>
                                {i < event.people.length - 1 && ', '}
                              </span>
                            )
                          })}
                        </span>
                      </div>
                    )}
                    {event.recurrence && (
                      <div className="flex items-center gap-2">
                        <Repeat size={14} className="shrink-0 text-text-muted" aria-hidden="true" />
                        <span>Repeats {event.recurrence.type}</span>
                      </div>
                    )}
                  </div>
                )}

                {event.tags?.length > 0 && (() => {
                  const tags = event.tags
                  const MAX_VISIBLE = 6
                  const visible = tags.length > MAX_VISIBLE ? tags.slice(0, MAX_VISIBLE - 1) : tags
                  const hidden = tags.length > MAX_VISIBLE ? tags.slice(MAX_VISIBLE - 1) : []
                  return (
                    <div className="contents">
                      {visible.map((tag) => {
                        const active = filterTags.includes(tag)
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={(e) => { e.stopPropagation(); toggleTagFilter(tag) }}
                            className={`tap-pad [--tap-pad:4px] inline-flex items-center gap-1.5 rounded-sm py-0.5 text-sm capitalize cursor-pointer transition-colors duration-100 underline-offset-4 ${
                              active
                                ? 'font-semibold text-text-strong underline decoration-2'
                                : 'text-text-default hover:text-text-strong'
                            }`}
                            aria-label={`Filter by ${tag}`}
                            aria-pressed={active}
                          >
                            <span
                              className="size-2 shrink-0 rounded-[2px]"
                              style={{ backgroundColor: getTagPalette(tag).activeBg }}
                              aria-hidden="true"
                            />
                            {tag}
                          </button>
                        )
                      })}
                      {hidden.length > 0 && (
                        <Tooltip label={hidden.join(', ')} side="top" delayDuration={200}>
                          <span className="text-xs text-text-muted">+{hidden.length} more</span>
                        </Tooltip>
                      )}
                    </div>
                  )
                })()}
                </div>

                {event.attachments?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {event.attachments.map((att, i) => {
                      const Icon = att.type === 'audio' ? Music : att.type === 'document' ? FileText : Link
                      return (
                        <a
                          key={i}
                          href={isSafeLinkUrl(att.url) ? att.url : undefined}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1 text-xs text-secondary hover:text-secondary/80 bg-secondary/5 rounded-md px-2 py-1 transition-colors"
                          data-no-edit
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Icon size={11} />
                          <span className="truncate max-w-[120px]">{att.label || 'Link'}</span>
                          <ExternalLink size={10} className="shrink-0 opacity-50" />
                        </a>
                      )
                    })}
                  </div>
                )}

                {event.photos?.length > 0 && lightboxPhotos.length !== 1 && (
                  <div data-no-edit>
                    <PhotoPreview
                      filenames={event.photos}
                      hideCover={lightboxPhotos.length > 1}
                      onOpenLightbox={(i) => setLightboxIndex(i)}
                      editable={editable}
                      eventId={event.id}
                    />
                  </div>
                )}
              </div>

              {onSelect ? (
                <div className="absolute right-3 top-3"><SelectMark checked={isSelected} /></div>
              ) : (
              <div className="absolute right-3 top-3 flex items-center gap-0.5 sm:pointer-coarse:right-1 sm:pointer-coarse:top-0.5">
                {/* Phones: one actions menu instead of stacked edit/copy icons */}
                <div className="sm:hidden -mr-2 -mt-1.5" data-no-edit onClick={(e) => e.stopPropagation()}>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label={`Actions for ${event.title}`}
                        className="flex h-10 w-10 items-center justify-center rounded-lg text-text-muted active:bg-soft-accent active:text-text-default transition-colors duration-150 cursor-pointer"
                      >
                        <MoreHorizontal size={18} />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="min-w-[160px]">
                      {editable && (
                        <DropdownMenuItem onSelect={() => onEdit?.(event)}>
                          <Pencil size={14} className="text-text-muted" />
                          <span className="flex-1">Edit</span>
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem onSelect={copyToClipboard}>
                        <Copy size={14} className="text-text-muted" />
                        <span className="flex-1">Copy text</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                {editable && (
                  <div className="hidden sm:block opacity-100 [@media(hover:hover)]:opacity-40 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100 transition-all duration-200">
                    <Tooltip label="Edit event">
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          onEdit?.(event)
                        }}
                        className="rounded-lg p-2.5 sm:p-1.5 text-text-muted hover:text-secondary hover:bg-soft-accent active:bg-soft-accent active:text-secondary sm:hover:scale-110 transition-all duration-150 cursor-pointer touch-target"
                        aria-label="Edit event"
                      >
                        <Pencil size={14} />
                      </button>
                    </Tooltip>
                  </div>
                )}
                <div className="hidden sm:block opacity-100 [@media(hover:hover)]:opacity-40 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100 transition-all duration-200">
                  <Tooltip label={copied ? 'Copied!' : 'Copy to clipboard'}>
                    <button
                      onClick={copyToClipboard}
                      className={`rounded-lg p-2.5 sm:p-1.5 sm:hover:scale-110 transition-all duration-150 cursor-pointer touch-target ${copied ? 'text-success' : 'text-text-muted hover:text-secondary hover:bg-soft-accent active:bg-soft-accent active:text-secondary'}`}
                      aria-label={copied ? 'Event copied to clipboard' : 'Copy event to clipboard'}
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
                          {copied ? <Check size={14} /> : <Copy size={14} />}
                        </motion.span>
                      </AnimatePresence>
                    </button>
                  </Tooltip>
                </div>
              </div>
              )}
            </div>
          </div>

          {event.flagged && (
            <div
              data-no-edit
              className="flex items-center gap-3 rounded-b-[13px] border-t border-flag/20 bg-flag-light px-4 py-2.5 text-[13px] text-rose-800 dark:text-rose-200 @md:pl-5"
            >
              <Flag size={14} className="shrink-0 text-flag" aria-hidden="true" />
              <p className="min-w-0 flex-1">
                {event.dateRaw ? (
                  <>The text says <q className="font-semibold">{event.dateRaw}</q></>
                ) : (
                  event.flagReason || 'This date may be wrong'
                )}
              </p>
              <Tooltip label={event.flagReason || 'Review flagged dates'}>
                <button
                  type="button"
                  onClick={openReview}
                  className="tap-pad shrink-0 rounded-md border border-flag/30 bg-surface px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-flag-light dark:text-rose-300 transition-colors duration-150 cursor-pointer"
                  aria-label={`Check date: ${event.flagReason || 'ambiguous date'}`}
                >
                  Check date
                </button>
              </Tooltip>
            </div>
          )}
        </>
      )}
      {renderLightbox({ photos: lightboxPhotos, lightboxIndex, setLightboxIndex, event })}
    </motion.div>
  )

  if (!swipeEnabled) return card

  return (
    <div className={`relative ${fill ? 'h-full' : ''}`}>
      <motion.div
        aria-hidden="true"
        className="absolute inset-0 flex items-center rounded-xl bg-flag/15 px-5 text-flag"
        style={{ opacity: flagHintOpacity }}
      >
        <Flag size={18} />
      </motion.div>
      <motion.div
        aria-hidden="true"
        className="absolute inset-0 flex items-center justify-end rounded-xl bg-error/15 px-5 text-error"
        style={{ opacity: deleteHintOpacity }}
      >
        <Trash2 size={18} />
      </motion.div>
      {card}
    </div>
  )
}

export default EventCard
