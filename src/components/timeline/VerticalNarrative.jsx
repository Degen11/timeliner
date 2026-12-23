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

function NarrativeCard({ event, side, editable, onEdit, index, isLast }) {
  const {
    photos, heroPhoto, palette, accentColor,
    lightboxIndex, setLightboxIndex, handleClick,
  } = useEventCard(event, { editable, onEdit })
  const { ref, revealed } = useScrollReveal()
  const darkMode = useTimelineStore((s) => s.darkMode)
  const lightColor = darkMode
    ? (palette?.darkBg || 'rgba(82,82,82,0.20)')
    : (palette?.bg || '#F5F5F5')
  const cardBorderColor = darkMode ? (palette?.darkBorder || 'rgba(163,163,163,0.45)') : `${accentColor}25`

  // Offset creates visual rhythm — cards are slightly offset from center
  const offsetClass = side === 'left' ? 'mr-auto' : 'ml-auto'

  return (
    <div
      ref={ref}
      data-vt-id={event.id}
      className={`relative scroll-reveal-card ${revealed ? 'revealed' : ''}`}
      style={{ transitionDelay: `${index * 70}ms` }}
    >
      {/* Vertical progress line segment */}
      <div className="absolute left-6 top-0 bottom-0 flex flex-col items-center">
        {/* Top line */}
        <div
          className="w-px flex-1"
          style={{ background: `linear-gradient(to bottom, ${index === 0 ? 'transparent' : 'var(--color-gray-200)'}, ${accentColor}40)` }}
        />
        {/* Dot */}
        <div className="relative shrink-0 my-1">
          <div
            className={`w-3.5 h-3.5 rounded-full ring-[3px] ring-canvas z-10 scroll-reveal-dot ${revealed ? 'revealed' : ''}`}
            style={{
              backgroundColor: accentColor,
              transitionDelay: `${index * 70 + 100}ms`,
            }}
          />
        </div>
        {/* Bottom line */}
        <div
          className="w-px flex-1"
          style={{ background: `linear-gradient(to bottom, ${accentColor}40, ${isLast ? 'transparent' : 'var(--color-gray-200)'})` }}
        />
      </div>

      {/* Card with offset */}
      <div className={`pl-16 ${offsetClass} max-w-[38rem]`}>
        <div
          className="group relative rounded-2xl overflow-hidden transition-all duration-500 hover:-translate-y-0.5 cursor-pointer"
          onClick={handleClick}
          role={editable ? 'button' : undefined}
          tabIndex={editable ? 0 : undefined}
        >
          {/* Photo + content layout */}
          {heroPhoto ? (
            <div className="relative">
              {/* Photo with rounded corners and shadow */}
              <div className={`relative overflow-hidden shadow-lg shadow-black/8 ${CARD_STYLE.base}`}>
                <img
                  src={heroPhoto.url}
                  alt={heroPhoto.name}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-44 sm:h-52 object-cover cursor-pointer"
                  data-photo-click
                  onClick={(e) => {
                    e.stopPropagation()
                    setLightboxIndex(0)
                  }}
                />
                {/* Subtle vignette */}
                <div className="absolute inset-0 shadow-[inset_0_0_60px_rgba(0,0,0,0.08)] pointer-events-none" />
                {/* Additional photos strip */}
                <PhotoStrip
                  photos={photos}
                  onPhotoClick={setLightboxIndex}
                  maxVisible={4}
                  size="md"
                  className="absolute bottom-0 left-0 right-0 px-3 pb-3 pt-6 bg-gradient-to-t from-black/40 to-transparent items-end"
                />
              </div>

              {/* Content card slightly overlapping the photo */}
              <div
                className="relative -mt-6 mx-3 rounded-xl p-4 border backdrop-blur-md shadow-sm"
                style={{
                  backgroundColor: darkMode ? lightColor : `${lightColor}ee`,
                  borderColor: cardBorderColor,
                }}
              >
                <span className={CARD_DATE_CLASS}>{formatEventDate(event)}</span>
                <h3 className="font-display text-[21px] font-medium leading-snug text-text-strong">{event.title}</h3>
                {event.description && (
                  <p className="mt-1 text-sm leading-relaxed text-text-default line-clamp-2">
                    {event.description}
                  </p>
                )}
                {event.location && <MetaLine icon={MapPin}>{event.location}</MetaLine>}
                {event.people?.length > 0 && <MetaLine icon={User}>{event.people.join(', ')}</MetaLine>}
                <TagSwatches tags={event.tags} />
              </div>
            </div>
          ) : (
            /* No-photo card */
            <div
              className="rounded-xl p-5 border backdrop-blur-md shadow-sm"
              style={{
                backgroundColor: darkMode ? lightColor : `${lightColor}cc`,
                borderColor: darkMode ? cardBorderColor : `${accentColor}20`,
              }}
            >
              <span className={CARD_DATE_CLASS}>{formatEventDate(event)}</span>
              <h3 className="font-display text-[21px] font-medium leading-snug text-text-strong">{event.title}</h3>
              {event.description && (
                <p className="mt-1 text-sm leading-relaxed text-text-default line-clamp-3">
                  {event.description}
                </p>
              )}
              {event.location && <MetaLine icon={MapPin}>{event.location}</MetaLine>}
              {event.people?.length > 0 && <MetaLine icon={User}>{event.people.join(', ')}</MetaLine>}
              <TagSwatches tags={event.tags} />
            </div>
          )}
        </div>
      </div>

      {renderLightbox({ photos, lightboxIndex, setLightboxIndex, event })}
    </div>
  )
}

function VerticalNarrative({
  events,
  editable = false,
  groupZoom = 'year',
  onEditEvent,
}) {
  const sortOrder = useTimelineStore((s) => s.sortOrder)
  const groups = groupZoom === 'month' ? getEventsByMonth(events, sortOrder) : getEventsByYear(events, sortOrder)

  // Pattern for side alternation: left, right, left-wide, right, left, right-wide...
  let globalIdx = 0

  return (
    <div className="relative max-w-4xl mx-auto">
      <div className="flex flex-col gap-0">
        {groups.map(({ year, events: yearEvents }) => (
          <div key={year} className="relative pb-2">
            {/* Year marker — sticky */}
            <div className="sticky top-(--sticky-top) z-10 -mx-4 px-4 py-1 mb-4 pointer-events-none" style={{ backgroundColor: 'var(--color-canvas)' }}>
              <div className="pointer-events-auto relative inline-flex items-center gap-3 pl-16 py-1.5">
                <div className="absolute left-[18px] w-6 h-6 rounded-lg bg-secondary/10 border border-secondary/20 flex items-center justify-center">
                  <div className="w-2 h-2 rounded-sm bg-secondary" />
                </div>
                <h2 className="font-display text-3xl font-medium text-text-strong/80">
                  {year}
                </h2>
                <span className="text-[11px] font-medium text-text-muted">
                  {yearEvents.length} event{yearEvents.length !== 1 ? 's' : ''}
                </span>
              </div>
            </div>

            {/* Events */}
            <div className="flex flex-col gap-6">
              {yearEvents.map((event, i) => {
                const side = globalIdx % 2 === 0 ? 'left' : 'right'
                globalIdx++
                return (
                  <NarrativeCard
                    key={event.id}
                    event={event}
                    side={side}
                    editable={editable}
                    onEdit={onEditEvent}
                    index={i}
                    isLast={i === yearEvents.length - 1}
                  />
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default VerticalNarrative
