import { MapPin, User } from 'lucide-react'
import PhotoStrip from '@/components/shared/PhotoStrip'
import useEventCard from '@/hooks/useEventCard'
import renderLightbox from '@/hooks/useLightbox'
import useScrollReveal from '@/hooks/useScrollReveal'
import { getEventsByYear, getEventsByMonth } from '@/store/selectors'
import { formatEventDate } from '@/utils/dateUtils'
import { CARD_STYLE, getTagPalette } from '@/utils/constants'
import useTimelineStore from '@/store/useTimelineStore'

const stickyBgStyle = { backgroundColor: 'var(--color-canvas)' }

const DATE_CLASS = 'mb-1 block font-serif text-[13px] tabular-nums text-text-default'

function MetaLine({ icon: Icon, children }) {
  return (
    <div className="mt-2 flex items-center gap-2 text-[13px] text-secondary">
      <Icon size={14} className="shrink-0 text-text-muted" aria-hidden="true" />
      <span className="truncate">{children}</span>
    </div>
  )
}

function TagSwatches({ tags }) {
  if (!tags?.length) return null
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
      {tags.map((tag) => (
        <span key={tag} className="inline-flex items-center gap-1.5 text-xs capitalize text-text-default">
          <span className="size-2 shrink-0 rounded-[2px]" style={{ backgroundColor: getTagPalette(tag).activeBg }} aria-hidden="true" />
          {tag}
        </span>
      ))}
    </div>
  )
}

// Featured card — large, photo-dominant, spans wider
function FeaturedCard({ event, editable, onEdit, index }) {
  const {
    photos, heroPhoto, accentColor,
    lightboxIndex, setLightboxIndex, handleClick,
  } = useEventCard(event, { editable, onEdit })
  const { ref, revealed } = useScrollReveal()

  return (
    <div
      ref={ref}
      data-vt-id={event.id}
      className={`sm:col-span-2 group scroll-reveal-card ${revealed ? 'revealed' : ''}`}
      style={{ transitionDelay: `${index * 50}ms` }}
    >
      <div
        className={`relative overflow-hidden ${CARD_STYLE.base} ${CARD_STYLE.transition} hover:shadow-2xl hover:-translate-y-1 cursor-pointer dark:text-white`}
        onClick={handleClick}
        role={editable ? 'button' : undefined}
        tabIndex={editable ? 0 : undefined}
      >
        {heroPhoto ? (
          <div className="flex flex-col sm:flex-row">
            {/* Large photo */}
            <div className="relative sm:w-1/2 shrink-0">
              <img
                src={heroPhoto.url}
                alt={heroPhoto.name}
                loading="lazy"
                decoding="async"
                className="w-full h-56 sm:h-72 object-cover cursor-pointer"
                data-photo-click
                onClick={(e) => {
                  e.stopPropagation()
                  setLightboxIndex(0)
                }}
              />
              {/* Photo strip at bottom of the image */}
              <PhotoStrip
                photos={photos}
                onPhotoClick={setLightboxIndex}
                maxVisible={4}
                size="lg"
                className="absolute bottom-0 left-0 right-0 px-3 pb-3 pt-8 bg-gradient-to-t from-black/50 to-transparent items-end"
              />
            </div>
            {/* Content */}
            <div className="flex min-w-0 flex-1 flex-col justify-center p-6">
              <span className={DATE_CLASS}>{formatEventDate(event)}</span>
              <h3 className="mb-2 font-display text-xl font-bold leading-tight text-text-strong">{event.title}</h3>
              {event.description && (
                <p className="text-sm leading-relaxed text-text-default line-clamp-4">
                  {event.description}
                </p>
              )}
              {event.location && <MetaLine icon={MapPin}>{event.location}</MetaLine>}
              {event.people?.length > 0 && <MetaLine icon={User}>{event.people.join(', ')}</MetaLine>}
              <TagSwatches tags={event.tags} />
            </div>
          </div>
        ) : (
          <div className="p-6">
            <span className={DATE_CLASS}>{formatEventDate(event)}</span>
            <h3 className="mb-2 font-display text-xl font-bold leading-tight text-text-strong">{event.title}</h3>
            {event.description && (
              <p className="text-sm leading-relaxed text-text-default line-clamp-3">
                {event.description}
              </p>
            )}
            {event.location && <MetaLine icon={MapPin}>{event.location}</MetaLine>}
            {event.people?.length > 0 && <MetaLine icon={User}>{event.people.join(', ')}</MetaLine>}
            <TagSwatches tags={event.tags} />
          </div>
        )}
        {/* Accent top bar */}
        <div
          className="absolute top-0 left-0 right-0 h-0.5"
          style={{ backgroundColor: accentColor, opacity: 0.6 }}
        />
      </div>

      {renderLightbox({ photos, lightboxIndex, setLightboxIndex, event })}
    </div>
  )
}

// Standard card — single column, more compact
function StandardCard({ event, editable, onEdit, index }) {
  const {
    photos, heroPhoto, accentColor,
    lightboxIndex, setLightboxIndex, handleClick,
  } = useEventCard(event, { editable, onEdit })
  const { ref, revealed } = useScrollReveal()

  return (
    <div
      ref={ref}
      data-vt-id={event.id}
      className={`group scroll-reveal-card ${revealed ? 'revealed' : ''}`}
      style={{ transitionDelay: `${index * 50}ms` }}
    >
      <div
        className={`relative overflow-hidden ${CARD_STYLE.base} ${CARD_STYLE.transition} hover:shadow-xl hover:-translate-y-1 cursor-pointer h-full dark:text-white`}
        onClick={handleClick}
        role={editable ? 'button' : undefined}
        tabIndex={editable ? 0 : undefined}
      >
        {heroPhoto && (
          <div className="relative">
            <img
              src={heroPhoto.url}
              alt={heroPhoto.name}
              loading="lazy"
              decoding="async"
              className="w-full h-36 object-cover cursor-pointer"
              data-photo-click
              onClick={(e) => {
                e.stopPropagation()
                setLightboxIndex(0)
              }}
            />
            <PhotoStrip
              photos={photos}
              onPhotoClick={setLightboxIndex}
              maxVisible={3}
              size="sm"
              className="absolute bottom-0 left-0 right-0 px-2 pb-2 pt-6 bg-gradient-to-t from-black/40 to-transparent items-end"
            />
          </div>
        )}
        <div className="p-4">
          <span className={DATE_CLASS}>{formatEventDate(event)}</span>
          <h3 className="mb-1 font-display text-[15px] font-bold leading-snug text-text-strong">{event.title}</h3>
          {event.description && (
            <p className="text-[13px] leading-relaxed text-text-default line-clamp-2">
              {event.description}
            </p>
          )}
          {event.location && <MetaLine icon={MapPin}>{event.location}</MetaLine>}
          <TagSwatches tags={event.tags?.slice(0, 3)} />
        </div>
        {/* Accent top bar */}
        <div
          className="absolute top-0 left-0 right-0 h-0.5"
          style={{ backgroundColor: accentColor, opacity: 0.6 }}
        />
      </div>

      {renderLightbox({ photos, lightboxIndex, setLightboxIndex, event })}
    </div>
  )
}

function VerticalMagazine({
  events,
  editable = false,
  groupZoom = 'year',
  onEditEvent,
}) {
  const sortOrder = useTimelineStore((s) => s.sortOrder)
  const groups = groupZoom === 'month' ? getEventsByMonth(events, sortOrder) : getEventsByYear(events, sortOrder)

  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex flex-col gap-0">
        {groups.map(({ year, events: yearEvents }) => {
          // First event with a photo gets featured treatment
          const featuredIdx = yearEvents.findIndex((e) => e.photos?.length > 0)
          const featured = featuredIdx !== -1 ? yearEvents[featuredIdx] : null
          const rest = yearEvents.filter((_, i) => i !== featuredIdx)

          return (
            <div key={year} className="relative pb-6">
              {/* Year header — editorial style, sticky */}
              <div className="sticky top-14 z-10 -mx-4 px-4 py-1 mb-4 pointer-events-none" style={stickyBgStyle}>
                <div className="pointer-events-auto inline-flex items-end gap-3">
                  <h2 className="font-serif text-4xl sm:text-[44px] font-semibold text-text-strong leading-none tabular-nums select-none">
                    {year}
                  </h2>
                  <div className="flex items-center gap-2 pb-1.5">
                    <span className="text-xs text-text-muted">
                      {yearEvents.length} event{yearEvents.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                </div>
              </div>

              {/* Masonry-like grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-8">
                {featured && (
                  <FeaturedCard
                    event={featured}
                    editable={editable}
                    onEdit={onEditEvent}
                    index={0}
                  />
                )}
                {rest.map((event, i) => (
                  <StandardCard
                    key={event.id}
                    event={event}
                    editable={editable}
                    onEdit={onEditEvent}
                    index={i + 1}
                  />
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default VerticalMagazine
