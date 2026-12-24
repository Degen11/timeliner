import { useState } from 'react'
import { MapPin } from 'lucide-react'
import { useHotkeys } from 'react-hotkeys-hook'
import useEventCard from '@/hooks/useEventCard'
import renderLightbox from '@/hooks/useLightbox'
import useDragScroll from '@/hooks/useDragScroll'
import useScrollReveal from '@/hooks/useScrollReveal'
import { TagSwatches } from './CardMeta'
import useTimelineStore from '@/store/useTimelineStore'
import {
  safeDateCompare,
  getISOYear,
  getISOMonth,
  formatEventDate,
} from '@/utils/dateUtils'
import { getEventColor, HORIZONTAL_RENDER_CAP, PHONE_AXIS_Y, PHONE_WAVE_AMPLITUDE } from '@/utils/constants'
import useIsMobile from '@/hooks/useIsMobile'

const YEAR_WIDTH = 220
// Midway down, so the tallest photo card fits above a crest and below a trough
const TALL_CENTER_Y = 350
const TALL_AMPLITUDE = 120
const PADDING = 80
const CARD_WIDTH = 180

function WaveCard({ event, x, y, editable, onEdit, onSelect, isSelected, color, index, centerY, amplitude }) {
  const {
    photos, heroPhoto,
    lightboxIndex, setLightboxIndex, handleClick, handleDoubleClick,
  } = useEventCard(event, { editable, onEdit, onSelect })
  const { ref, revealed } = useScrollReveal()
  const isAbove = y < centerY

  // Card positioned so it extends from the wave point outward
  const cardTop = isAbove ? y - 16 : y + 16
  const distFromCenter = Math.abs(y - centerY) / amplitude
  const scaleFactor = 0.85 + distFromCenter * 0.15 // Cards at peaks are slightly larger
  const delayClass = index > 0 && index <= 5 ? `scroll-reveal-delay-${index}` : ''

  return (
    <>
      <div
        ref={ref}
        data-vt-id={event.id}
        className={`absolute transition-all duration-500 scroll-reveal-card ${delayClass} ${revealed ? 'revealed' : ''} ${isSelected ? 'z-30' : 'z-10'}`}
        style={{
          left: x - CARD_WIDTH / 2,
          top: cardTop,
          width: CARD_WIDTH,
          transformOrigin: isAbove ? 'bottom' : 'top',
          transform: `${isAbove ? 'translateY(-100%) ' : ''}${revealed ? '' : 'translateY(16px) '}scale(${isSelected ? 1.08 : scaleFactor})`,
        }}
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div
          className={`group rounded-2xl overflow-hidden bg-white/85 backdrop-blur-md pointer-coarse:bg-white pointer-coarse:backdrop-blur-none border cursor-pointer transition-all duration-200 hover:shadow-xl ${
            isSelected
              ? 'shadow-2xl border-2'
              : 'shadow-md hover:-translate-y-1 border-gray-200/60'
          }`}
          style={isSelected ? { borderColor: color.dot } : undefined}
        >
          {heroPhoto && (
            <div className="relative" data-photo-click>
              <img
                src={heroPhoto.url}
                alt={heroPhoto.name}
                loading="lazy"
                decoding="async"
                className="w-full h-24 object-cover"
                onClick={(e) => {
                  e.stopPropagation()
                  setLightboxIndex(0)
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent pointer-events-none" />
              {photos.length > 1 && (
                <div className="absolute bottom-1.5 right-1.5 rounded-full bg-black/40 backdrop-blur-sm px-1.5 py-0.5 text-[9px] font-medium text-white">
                  +{photos.length - 1}
                </div>
              )}
            </div>
          )}
          <div className="p-3">
            <span
              className="block text-xs text-text-default mb-0.5"
            >
              {formatEventDate(event)}
            </span>
            <h3 className="font-display text-[17px] font-medium text-text-strong leading-snug line-clamp-2 mb-0.5">
              {event.title}
            </h3>
            {event.location && (
              <div className="flex items-center gap-1.5 text-xs text-secondary mb-1">
                <MapPin size={12} className="shrink-0 text-text-muted" aria-hidden="true" />
                <span className="truncate">{event.location}</span>
              </div>
            )}
            {isSelected && !heroPhoto && event.description && (
              <p className="text-xs text-text-default leading-relaxed line-clamp-3 mb-1.5">
                {event.description}
              </p>
            )}
            <TagSwatches tags={event.tags?.slice(0, isSelected ? 4 : 2)} />
          </div>
        </div>
      </div>

      {renderLightbox({ photos, lightboxIndex, setLightboxIndex, event })}
    </>
  )
}

function HorizontalWave({ events, editable = false, onEditEvent }) {
  const shouldIgnore = (e) => !!e.target.closest('.z-30')
  const { containerRef, scrollProps, wasDragged, isDragging } = useDragScroll({ shouldIgnore })
  const [selectedId, setSelectedId] = useState(null)
  const darkMode = useTimelineStore((s) => s.darkMode)

  // No virtualization in this view — cap rendered events to keep the DOM manageable
  const isCapped = events.length > HORIZONTAL_RENDER_CAP
  const visibleEvents = isCapped ? events.slice(0, HORIZONTAL_RENDER_CAP) : events

  const { sorted, minYear, maxYear, totalWidth } = (() => {
    if (visibleEvents.length === 0) return { sorted: [], minYear: 2000, maxYear: 2000, totalWidth: 600 }
    const sorted = [...visibleEvents].sort((a, b) => safeDateCompare(a.dateStart, b.dateStart))
    const years = sorted.flatMap((e) => {
      const sy = getISOYear(e.dateStart, 2000)
      const ey = e.dateEnd ? getISOYear(e.dateEnd, sy) : sy
      return [sy, ey]
    })
    const minYear = Math.min(...years)
    const maxYear = Math.max(...years)
    const totalWidth = Math.max((maxYear - minYear + 2) * YEAR_WIDTH + PADDING * 2, 800)
    return { sorted, minYear, maxYear, totalWidth }
  })()

  const getX = (event) => {
    if (!event.dateStart) return PADDING
    const year = getISOYear(event.dateStart, minYear)
    const month = Math.max(getISOMonth(event.dateStart), 0) // no month: the start of that year
    return PADDING + (year - minYear) * YEAR_WIDTH + (month / 12) * YEAR_WIDTH
  }

  // Without photos the cards are short, so a phone can show the whole height
  const isMobile = useIsMobile()
  const hasPhotos = useTimelineStore((s) => visibleEvents.some((e) => e.photos?.some((p) => s.photoMap[p])))
  const flat = isMobile && !hasPhotos
  const centerY = flat ? PHONE_AXIS_Y : TALL_CENTER_Y
  const amplitude = flat ? PHONE_WAVE_AMPLITUDE : TALL_AMPLITUDE

  // Compute wave path and event positions on the wave
  const { wavePath, eventPositions, yearMarkers } = (() => {
    const points = []
    const eventPositions = []
    const totalSpan = totalWidth - 2 * PADDING

    // Generate smooth wave points
    for (let px = 0; px <= totalSpan; px += 4) {
      const x = PADDING + px
      const waveY = centerY + Math.sin((px / totalSpan) * Math.PI * 3) * amplitude
      points.push({ x, y: waveY })
    }

    // Build SVG path
    let wavePath = `M ${points[0].x} ${points[0].y}`
    for (let i = 1; i < points.length; i++) {
      wavePath += ` L ${points[i].x} ${points[i].y}`
    }

    // Position events on the wave
    for (const event of sorted) {
      const x = getX(event)
      const normalizedX = (x - PADDING) / totalSpan
      const waveY = centerY + Math.sin(normalizedX * Math.PI * 3) * amplitude
      const color = getEventColor(event)
      eventPositions.push({ event, x, y: waveY, color })
    }

    // Year markers
    const yearMarkers = []
    for (let y = minYear; y <= maxYear + 1; y++) {
      const x = PADDING + (y - minYear) * YEAR_WIDTH
      yearMarkers.push({ year: y, x })
    }

    return { wavePath, eventPositions, yearMarkers }
  })()

  const svgHeight = centerY * 2 + 40

  const handleSelect = (id) => {
    if (wasDragged()) return
    setSelectedId((prev) => (prev === id ? null : id))
  }

  useHotkeys('escape', () => setSelectedId(null), { enabled: !!selectedId })

  return (
    <div className="space-y-2">
      {isCapped && (
        <p className="text-xs text-text-muted">
          Showing first {HORIZONTAL_RENDER_CAP} of {events.length} events — switch to Vertical or Grid view for the full list
        </p>
      )}
    <div
      ref={containerRef}
      className={`overflow-x-auto relative rounded-xl border border-gray-200 bg-surface overscroll-x-contain scroll-momentum mobile-hide-scrollbar ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
      {...scrollProps}
    >
      <div className="relative" style={{ width: totalWidth, minHeight: svgHeight }}>
        <svg width={totalWidth} height={svgHeight} className="select-none">
          {/* Wave shadow (depth effect) */}
          <path
            d={wavePath}
            fill="none"
            stroke={darkMode ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.04)'}
            strokeWidth={40}
            strokeLinecap="round"
          />

          {/* Wave path */}
          <path
            d={wavePath}
            fill="none"
            stroke="var(--color-gray-200)"
            strokeWidth={2.5}
            strokeLinecap="round"
          />

          {/* Gradient overlay on wave */}
          <defs>
            <linearGradient id="wave-gradient" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" stopColor="#7C3AED" stopOpacity="0.08" />
              <stop offset="25%" stopColor="#E11D48" stopOpacity="0.06" />
              <stop offset="50%" stopColor="#059669" stopOpacity="0.08" />
              <stop offset="75%" stopColor="#F97316" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#7C3AED" stopOpacity="0.08" />
            </linearGradient>
          </defs>
          <path
            d={wavePath}
            fill="none"
            stroke="url(#wave-gradient)"
            strokeWidth={6}
            strokeLinecap="round"
          />

          {/* Year markers */}
          {yearMarkers.map(({ year, x }) => (
            <g key={year}>
              <line
                x1={x}
                y1={centerY - amplitude - 30}
                x2={x}
                y2={centerY + amplitude + 30}
                stroke="var(--color-gray-200)"
                strokeWidth={0.5}
                strokeDasharray="6 6"
                opacity={0.5}
              />
              <text
                x={x}
                y={centerY + amplitude + 50}
                className="text-[12px] font-bold"
                fill="var(--color-text-muted)"
                textAnchor="middle"
              >
                {year}
              </text>
            </g>
          ))}

          {/* Event dots on the wave */}
          {eventPositions.map(({ event, x, y, color }, i) => {
            const isSelected = selectedId === event.id
            return (
              <g key={event.id}>
                {isSelected && (
                  <circle cx={x} cy={y} r={16} fill={color.dot} opacity={0.12} />
                )}
                <circle
                  cx={x}
                  cy={y}
                  r={isSelected ? 7 : 5}
                  fill={color.dot}
                  stroke="var(--color-surface)"
                  strokeWidth={2.5}
                  className="timeline-dot-enter"
                  style={{ transition: 'r 0.2s', animationDelay: `${Math.min(i, 8) * 60}ms` }}
                />
              </g>
            )
          })}
        </svg>

        {/* HTML cards */}
        {eventPositions.map(({ event, x, y, color }, i) => (
          <WaveCard
            key={event.id}
            event={event}
            x={x}
            y={y}
            editable={editable}
            onEdit={onEditEvent}
            onSelect={handleSelect}
            isSelected={selectedId === event.id}
            color={color}
            index={i}
            centerY={centerY}
            amplitude={amplitude}
          />
        ))}
      </div>
    </div>
    </div>
  )
}

export default HorizontalWave
