import { useState } from 'react'
import { MapPin } from 'lucide-react'
import { useHotkeys } from 'react-hotkeys-hook'
import useEventCard from '@/hooks/useEventCard'
import renderLightbox from '@/hooks/useLightbox'
import useDragScroll from '@/hooks/useDragScroll'
import useRedateDrag from '@/hooks/useRedateDrag'
import RedateLabel from './RedateLabel'
import useScrollReveal from '@/hooks/useScrollReveal'
import { TagSwatches } from './CardMeta'
import useTimelineStore from '@/store/useTimelineStore'
import {
  safeDateCompare,
  getISOYear,
  getISOMonth,
  formatEventDate,
} from '@/utils/dateUtils'
import { getEventColor, HORIZONTAL_RENDER_CAP, PHONE_AXIS_Y } from '@/utils/constants'
import useIsMobile from '@/hooks/useIsMobile'

const YEAR_WIDTH = 240
// Midway down, so the tallest photo card fits on either side of the line
const TALL_AXIS_Y = 350
const PADDING = 120
const CARD_WIDTH = 200
const CARD_GAP = 24

// Individual event card rendered in HTML (positioned over SVG)
function PanoramicCard({
  event,
  x,
  isAbove,
  color,
  editable,
  onEdit,
  onSelect,
  isSelected,
  index,
  depth,
  redate,
  axisY,
}) {
  const {
    photos, heroPhoto,
    lightboxIndex, setLightboxIndex, handleClick, handleDoubleClick,
  } = useEventCard(event, { editable, onEdit, onSelect })
  const { ref, revealed } = useScrollReveal()

  const scale = depth === 0 ? 1 : depth === 1 ? 0.92 : 0.85
  const opacity = depth === 0 ? 1 : depth === 1 ? 0.9 : 0.8

  const topPos = isAbove ? axisY - 40 - depth * 20 : axisY + 40 + depth * 20
  const isRedating = redate.draggingId === event.id
  const dragOffset = redate.offsetFor(event.id)
  const delayClass = index > 0 && index <= 5 ? `scroll-reveal-delay-${index}` : ''

  return (
    <>
      <div
        ref={ref}
        data-vt-id={event.id}
        className={`absolute scroll-reveal-card ${delayClass} ${revealed ? 'revealed' : ''} ${
          isRedating ? 'z-30 cursor-grabbing' : `transition-all duration-500 ${isSelected ? 'z-20' : 'z-10'}`
        } ${redate.draggingId && !isRedating ? 'opacity-50' : ''}`}
        style={{
          left: x - CARD_WIDTH / 2 + dragOffset,
          top: topPos,
          width: CARD_WIDTH,
          opacity: revealed ? (isSelected ? 1 : opacity) : undefined,
          // Cards above the line hang from their bottom edge, so the gap to the dot is the same at any height
          transformOrigin: isAbove ? 'bottom' : 'top',
          transform: `${isAbove ? 'translateY(-100%) ' : ''}${revealed ? '' : 'translateY(16px) '}scale(${isSelected ? 1.05 : scale})`,
        }}
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        onClickCapture={(e) => { if (redate.consumeClick()) e.stopPropagation() }}
        onPointerDown={(e) => e.stopPropagation()}
        {...redate.getDragProps(event)}
      >
        <div
          className={`group rounded-2xl overflow-hidden bg-white/80 backdrop-blur-md pointer-coarse:bg-white pointer-coarse:backdrop-blur-none border shadow-md cursor-pointer transition-all duration-200 hover:shadow-xl hover:-translate-y-1 ${
            isSelected ? 'border-2 shadow-lg' : 'border-gray-200/60'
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
                className={`w-full object-cover ${depth === 0 ? 'h-28' : 'h-20'}`}
                onClick={(e) => {
                  e.stopPropagation()
                  setLightboxIndex(0)
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/30 to-transparent pointer-events-none" />
              {photos.length > 1 && (
                <div className="absolute top-2 right-2 rounded-full bg-black/40 backdrop-blur-sm px-1.5 py-0.5 text-[9px] font-medium text-white">
                  +{photos.length - 1}
                </div>
              )}
            </div>
          )}

          {/* Accent bar for no-photo cards */}
          {!heroPhoto && (
            <div
              className="h-1 w-full rounded-t-2xl"
              style={{ backgroundColor: color.dot, opacity: 0.5 }}
            />
          )}
          <div className="p-3">
            <span
              className="block text-xs text-text-default mb-1"
            >
              {formatEventDate(event)}
            </span>
            <h3 className="font-display text-[17px] font-medium text-text-strong leading-snug line-clamp-2 mb-1">
              {event.title}
            </h3>
            {event.description && (depth === 0 || (isSelected && !heroPhoto)) && (
              <p className="text-xs text-text-default leading-relaxed line-clamp-2 mb-1">
                {event.description}
              </p>
            )}
            {event.location && (
              <div className="flex items-center gap-1.5 text-xs text-secondary mb-1">
                <MapPin size={12} className="shrink-0 text-text-muted" aria-hidden="true" />
                <span className="truncate">{event.location}</span>
              </div>
            )}
            <TagSwatches tags={event.tags?.slice(0, 2)} />
          </div>
        </div>
      </div>

      {renderLightbox({ photos, lightboxIndex, setLightboxIndex, event })}
    </>
  )
}

function HorizontalPanoramic({ events, editable = false, onEditEvent }) {
  const { containerRef, scrollProps, wasDragged, isDragging } = useDragScroll()
  const [selectedId, setSelectedId] = useState(null)
  const darkMode = useTimelineStore((s) => s.darkMode)
  const photoMap = useTimelineStore((s) => s.photoMap)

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

  // Position events with depth layering to prevent overlap
  const eventPositions = (() => {
    const aboveLanes = []
    const belowLanes = []

    return sorted.map((event, i) => {
      const x = getX(event)
      const isAbove = i % 2 === 0
      const lanes = isAbove ? aboveLanes : belowLanes
      const hasPhoto = event.photos?.some((p) => photoMap[p])

      let depth = 0
      for (depth = 0; depth < lanes.length; depth++) {
        if (x - CARD_GAP > lanes[depth]) break
      }
      if (depth === lanes.length) lanes.push(0)
      lanes[depth] = x + CARD_WIDTH + CARD_GAP

      return { event, x, isAbove, color: getEventColor(event), depth, hasPhoto }
    })
  })()

  // Without photos the cards are short, so a phone can show the whole height
  const isMobile = useIsMobile()
  const axisY = isMobile && !eventPositions.some((p) => p.hasPhoto) ? PHONE_AXIS_Y : TALL_AXIS_Y
  const svgHeight = axisY * 2
  const redate = useRedateDrag({ editable, pxPerYear: YEAR_WIDTH })

  const handleSelect = (id) => {
    if (wasDragged()) return
    setSelectedId((prev) => (prev === id ? null : id))
  }

  useHotkeys('escape', () => setSelectedId(null), { enabled: !!selectedId })

  const yearMarkers = []
  for (let y = minYear; y <= maxYear + 1; y++) yearMarkers.push(y)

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
          {/* Background gradient bands */}
          {yearMarkers.map((year, i) => {
            if (i % 2 !== 0) return null
            const x = PADDING + (year - minYear) * YEAR_WIDTH
            return (
              <rect
                key={`band-${year}`}
                x={x}
                y={0}
                width={YEAR_WIDTH}
                height={svgHeight}
                fill={darkMode ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.01)'}
              />
            )
          })}

          {/* Axis line with gradient */}
          <defs>
            <linearGradient id="axis-gradient" gradientUnits="userSpaceOnUse" x1={0} x2={totalWidth} y1={0} y2={0}>
              <stop offset="0%" stopColor="var(--color-gray-200)" stopOpacity="0" />
              <stop offset="10%" stopColor="var(--color-gray-200)" stopOpacity="1" />
              <stop offset="90%" stopColor="var(--color-gray-200)" stopOpacity="1" />
              <stop offset="100%" stopColor="var(--color-gray-200)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <line
            x1={0}
            y1={axisY}
            x2={totalWidth}
            y2={axisY}
            stroke="url(#axis-gradient)"
            strokeWidth={2}
          />

          {/* Year markers */}
          {yearMarkers.map((year) => {
            const x = PADDING + (year - minYear) * YEAR_WIDTH
            return (
              <g key={year}>
                <line
                  x1={x}
                  y1={axisY - 16}
                  x2={x}
                  y2={axisY + 16}
                  stroke="var(--color-gray-300)"
                  strokeWidth={1}
                />
                <text
                  x={x}
                  y={axisY + 32}
                  className="text-[12px] font-bold"
                  fill="var(--color-text-muted)"
                  textAnchor="middle"
                >
                  {year}
                </text>
              </g>
            )
          })}

          {/* Event dots and connectors */}
          {eventPositions.map(({ event, x, isAbove, color, depth }, i) => {
            const isSelected = selectedId === event.id
            const dotR = isSelected ? 7 : depth === 0 ? 5 : 4
            const connectorEnd = isAbove ? axisY - 38 - depth * 20 : axisY + 38 + depth * 20

            const dragOffset = redate.offsetFor(event.id)

            return (
              <g key={event.id} transform={dragOffset ? `translate(${dragOffset} 0)` : undefined}>
                {/* Connector */}
                <line
                  x1={x}
                  y1={axisY}
                  x2={x}
                  y2={connectorEnd}
                  stroke={color.dot}
                  strokeWidth={isSelected ? 2 : 1}
                  opacity={isSelected ? 0.7 : 0.3}
                  strokeDasharray={isSelected ? undefined : '4 4'}
                />
                {/* Glow behind dot when selected */}
                {isSelected && (
                  <circle cx={x} cy={axisY} r={14} fill={color.dot} opacity={0.12} />
                )}
                {/* Dot */}
                <circle
                  cx={x}
                  cy={axisY}
                  r={dotR}
                  fill={color.dot}
                  className="timeline-dot-enter"
                  style={{ transition: 'r 0.2s', animationDelay: `${Math.min(i, 8) * 60}ms` }}
                />
              </g>
            )
          })}
        </svg>

        {/* HTML cards rendered over the SVG */}
        {eventPositions.map(({ event, x, isAbove, color, depth }, i) => (
          <PanoramicCard
            key={event.id}
            event={event}
            x={x}
            isAbove={isAbove}
            color={color}
            editable={editable}
            onEdit={onEditEvent}
            onSelect={handleSelect}
            isSelected={selectedId === event.id}
            index={i}
            depth={depth}
            redate={redate}
            axisY={axisY}
          />
        ))}

        {(() => {
          const pos = redate.draggingId && eventPositions.find((p) => p.event.id === redate.draggingId)
          if (!pos) return null
          return (
            <RedateLabel
              x={pos.x + redate.offsetFor(pos.event.id)}
              y={axisY - 14}
              preview={redate.preview(pos.event)}
            />
          )
        })()}
      </div>
    </div>
    </div>
  )
}

export default HorizontalPanoramic
