import { MapPin, User } from 'lucide-react'
import PhotoStrip from '@/components/shared/PhotoStrip'
import useEventCard from '@/hooks/useEventCard'
import renderLightbox from '@/hooks/useLightbox'
import useScrollReveal from '@/hooks/useScrollReveal'
import { getEventsByYear, getEventsByMonth } from '@/store/selectors'
import { formatEventDate } from '@/utils/dateUtils'
import { CARD_STYLE } from '@/utils/constants'
import { CARD_DATE_CLASS, MetaLine, TagSwatches } from './CardMeta'
import useTimelineStore from '@/store/useTimelineStore'

function CinematicCard({ event, side, editable, onEdit, index }) {
  const {
    photos, heroPhoto, accentColor,
    lightboxIndex, setLightboxIndex, handleClick,
  } = useEventCard(event, { editable, onEdit })
  const { ref, revealed } = useScrollReveal()

  return (
    <div
      ref={ref}
      data-vt-id={event.id}
      className={`relative flex items-start gap-0 flex-row-reverse ${side === 'left' ? 'sm:flex-row' : ''} scroll-reveal-card ${revealed ? 'revealed' : ''}`}
      style={{ transitionDelay: `${index * 60}ms` }}
    >
      {/* Card. Phones have room for one column: spine on the left, every card beside it */}
      <div
        className="group min-w-0 flex-1 sm:flex-none sm:w-[calc(50%-28px)] cursor-pointer"
        onClick={handleClick}
        role={editable ? 'button' : undefined}
        tabIndex={editable ? 0 : undefined}
      >
        <div className={`relative overflow-hidden ${CARD_STYLE.base} ${CARD_STYLE.transition} hover:shadow-xl hover:-translate-y-1`}>
          {/* Hero photo */}
          {heroPhoto ? (
            <div className="relative">
              <img
                src={heroPhoto.url}
                alt={heroPhoto.name}
                loading="lazy"
                decoding="async"
                className="w-full h-48 sm:h-56 object-cover cursor-pointer"
                data-photo-click
                onClick={(e) => {
                  e.stopPropagation()
                  setLightboxIndex(0)
                }}
              />
              {/* Gradient overlay for text */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent pointer-events-none" />
              {/* Date badge on photo */}
              <div className="absolute top-3 left-3">
                <span
                  className="inline-flex items-center rounded-lg px-2.5 py-1 text-[11px] font-bold text-white/95 backdrop-blur-md uppercase tracking-wider"
                  style={{ backgroundColor: `${accentColor}cc` }}
                >
                  {formatEventDate(event)}
                </span>
              </div>
              {/* Title overlaid on photo */}
              <div className="absolute bottom-0 left-0 right-0 p-4 pb-3 pointer-events-none">
                <h3 className="text-base font-bold text-white leading-snug drop-shadow-sm">
                  {event.title}
                </h3>
              </div>
              {/* Photo strip */}
              <PhotoStrip
                photos={photos}
                onPhotoClick={setLightboxIndex}
                maxVisible={3}
                size="sm"
                className="absolute top-3 right-3"
              />
            </div>
          ) : (
            <div className="p-5 pb-1">
              <span className={CARD_DATE_CLASS}>{formatEventDate(event)}</span>
              <h3 className="text-base font-bold text-gray-900 leading-snug">{event.title}</h3>
            </div>
          )}

          {/* Body content */}
          <div className={`px-5 ${heroPhoto ? 'pt-3' : 'pt-1'} pb-4`}>
            {event.description && (
              <p className="text-sm text-text-default leading-relaxed line-clamp-3">
                {event.description}
              </p>
            )}
            {event.location && <MetaLine icon={MapPin}>{event.location}</MetaLine>}
            {event.people?.length > 0 && <MetaLine icon={User}>{event.people.join(', ')}</MetaLine>}
            <TagSwatches tags={event.tags} />
          </div>

          {/* Accent stripe */}
          <div
            className={`absolute top-0 left-0 h-full w-1 rounded-full ${side === 'left' ? 'sm:left-auto sm:right-0' : ''}`}
            style={{
              backgroundColor: accentColor,
              opacity: 0.7,
            }}
          />
        </div>
      </div>

      {/* Center connector area */}
      <div className="relative flex flex-col items-center w-9 sm:w-14 shrink-0 pt-5">
        {/* Dot */}
        <div
          className={`w-4 h-4 rounded-full ring-[3px] ring-canvas z-10 shadow-md scroll-reveal-dot ${revealed ? 'revealed' : ''}`}
          style={{
            backgroundColor: accentColor,
            transitionDelay: `${index * 60 + 80}ms`,
          }}
        />
        {/* Connector line to card */}
        <div
          className={`absolute top-[28px] h-px w-[calc(50%-8px)] right-0 ${side === 'left' ? 'sm:left-0 sm:right-auto' : ''}`}
          style={{ backgroundColor: `${accentColor}40` }}
        />
      </div>

      {/* Spacer for the other side */}
      <div className="hidden sm:block sm:w-[calc(50%-28px)]" />

      {renderLightbox({ photos, lightboxIndex, setLightboxIndex, event })}
    </div>
  )
}

function CinematicSpine() {
  const { ref, revealed } = useScrollReveal({ threshold: 0.02 })
  return (
    <div
      ref={ref}
      className={`absolute left-[18px] sm:left-1/2 top-0 bottom-0 w-px bg-gradient-to-b from-transparent via-gray-200 to-transparent -translate-x-1/2 ${revealed ? 'cinematic-spine-revealed' : ''}`}
      style={{ opacity: revealed ? 1 : 0, transition: 'opacity 0.3s ease' }}
    />
  )
}

function VerticalCinematic({
  events,
  editable = false,
  groupZoom = 'year',
  onEditEvent,
}) {
  const sortOrder = useTimelineStore((s) => s.sortOrder)
  const groups = groupZoom === 'month' ? getEventsByMonth(events, sortOrder) : getEventsByYear(events, sortOrder)

  // Sides alternate down the whole timeline. Restarting in each group would put
  // every event on the left when most years hold a single one.
  let globalIdx = 0

  return (
    <div className="relative max-w-5xl mx-auto">
      {/* Center spine — animated draw */}
      <CinematicSpine />

      <div className="flex flex-col gap-0">
        {groups.map(({ year, events: yearEvents }) => (
          <div key={year} className="relative pb-2">
            {/* Year marker on spine — sticky */}
            <div className="sticky top-(--sticky-top) z-10 flex sm:justify-center -mx-4 pl-[3.25rem] pr-4 sm:px-4 mb-4 py-1 pointer-events-none" style={{ backgroundColor: 'var(--color-canvas)' }}>
              <div className="pointer-events-auto">
                <h2 className="font-display text-[21px] font-medium text-text-strong py-1.5">
                  {year}
                </h2>
              </div>
            </div>

            {/* Events alternating sides */}
            <div className="flex flex-col gap-8">
              {yearEvents.map((event, i) => (
                <CinematicCard
                  key={event.id}
                  event={event}
                  side={globalIdx++ % 2 === 0 ? 'left' : 'right'}
                  editable={editable}
                  onEdit={onEditEvent}
                  index={i}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default VerticalCinematic
