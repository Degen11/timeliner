import { useEffect, useRef, useState } from 'react'
import { Users } from 'lucide-react'
import useTimelineStore from '@/store/useTimelineStore'
import EmptyState from '@/components/shared/EmptyState'
import { getEventColor, GRAPH_MAX_PEOPLE, LANES_MAX_PAIRS } from '@/utils/constants'
import { formatEventDateWithYear, getISOYear, toYearFraction } from '@/utils/dateUtils'
import { personInitials, pluralize } from '@/utils/ui'

const NAME_WIDTH = 236
const NAME_WIDTH_NARROW = 132
const NARROW_BELOW = 640
const PLOT_MIN_WIDTH = 560
const ROW_HEIGHT = 60
const AXIS_HEIGHT = 40
const EDGE = 28 // clear space either side of the first and last year
const DOT = 12
const DOT_HIT_HEIGHT = 36 // taller than the dot; no wider, so it never covers a neighbor's center
const DOT_STEP = 7 // dots at nearly the same date overlap by about half
const DOT_NUDGE_MAX = 14 // past this they stack rather than drift off their year
const TOOLTIP_WIDTH = 224
const TOOLTIP_GAP = 18
const TOOLTIP_ROOM = 96

// Years between gridlines: [longest span it suits, step]
const TICK_STEPS = [[10, 1], [24, 5], [150, 10], [Infinity, 50]]

const startYear = (event) => getISOYear(event.dateStart, null)

function buildLanes(events) {
  const withPeople = events
    .filter((e) => e.people?.length > 0)
    .map((event) => ({ event, people: [...new Set(event.people)], at: toYearFraction(event.dateStart) }))
  const dated = withPeople.filter((d) => d.at != null).sort((a, b) => a.at - b.at)

  const byPerson = new Map()
  const pairs = new Map()
  for (const d of dated) {
    d.people.forEach((name, i) => {
      if (!byPerson.has(name)) byPerson.set(name, [])
      byPerson.get(name).push(d)
      for (const other of d.people.slice(i + 1)) {
        const names = [name, other].sort()
        const key = JSON.stringify(names)
        if (!pairs.has(key)) pairs.set(key, { names, count: 0 })
        pairs.get(key).count++
      }
    })
  }

  const rows = [...byPerson]
    .map(([name, list]) => ({ name, list }))
    .sort((a, b) => b.list.length - a.list.length || a.list[0].at - b.list[0].at)
    .slice(0, GRAPH_MAX_PEOPLE)
  const rowOf = new Map(rows.map(({ name }, i) => [name, i]))

  return {
    rows,
    // Which rows each event touches, top to bottom
    dots: dated
      .map((d) => ({ ...d, rows: d.people.map((p) => rowOf.get(p)).filter((r) => r != null).sort((a, b) => a - b) }))
      .filter((d) => d.rows.length > 0),
    topPairs: [...pairs.values()]
      .filter(({ names }) => names.every((n) => rowOf.has(n)))
      .sort((a, b) => b.count - a.count)
      .slice(0, LANES_MAX_PAIRS),
    peopleTotal: byPerson.size,
    undated: withPeople.length - dated.length,
  }
}

// Where each event sits. Events on the same row at the same date step right so
// neither hides the other; the event keeps one x across all its rows.
function placeDots(dots, toX) {
  const lastX = new Map()
  const placed = new Map()
  for (const d of dots) {
    const trueX = toX(d.at)
    const clear = Math.max(trueX, ...d.rows.map((r) => (lastX.get(r) ?? -Infinity) + DOT_STEP))
    const x = Math.min(clear, trueX + DOT_NUDGE_MAX)
    d.rows.forEach((r) => lastX.set(r, x))
    placed.set(d.event.id, x)
  }
  return placed
}

/**
 * People as rows, years as columns. Each dot is an event on that person's row,
 * and a line joins the rows of everyone who was there.
 */
export default function PeopleLanes({ events }) {
  const ref = useRef(null)
  const [viewport, setViewport] = useState(900)
  const [focus, setFocus] = useState([]) // names whose shared events stay lit
  const [hovered, setHovered] = useState(null)

  const { rows, dots, topPairs, peopleTotal, undated } = buildLanes(events)
  const hasRows = rows.length > 0

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setViewport(el.clientWidth || 900)
    measure()
    const obs = new ResizeObserver(measure)
    obs.observe(el)
    return () => obs.disconnect()
  }, [hasRows])

  if (!hasRows) {
    return (
      <EmptyState
        icon={Users}
        title="No dates to place people on"
        description="The events that name people don't have dates yet. Add dates to see who was there, and when."
      />
    )
  }

  const narrow = viewport < NARROW_BELOW
  const nameWidth = narrow ? NAME_WIDTH_NARROW : NAME_WIDTH
  const width = Math.max(viewport, nameWidth + PLOT_MIN_WIDTH)
  const height = AXIS_HEIGHT + rows.length * ROW_HEIGHT

  const firstYear = startYear(dots[0].event)
  const lastYear = startYear(dots[dots.length - 1].event)
  const step = TICK_STEPS.find(([span]) => lastYear - firstYear <= span)[1]
  const from = Math.floor(firstYear / step) * step
  const to = Math.ceil((lastYear + 1) / step) * step
  const ticks = Array.from({ length: (to - from) / step + 1 }, (_, i) => from + i * step)

  const toX = (year) => nameWidth + EDGE + ((year - from) / (to - from)) * (width - nameWidth - EDGE * 2)
  const toY = (row) => AXIS_HEIGHT + row * ROW_HEIGHT + ROW_HEIGHT / 2
  const xOf = placeDots(dots, toX)

  const isFocused = (names) => focus.length === names.length && names.every((n) => focus.includes(n))
  const toggleFocus = (names) => setFocus(isFocused(names) ? [] : names)
  const inFocus = (d) => focus.every((n) => d.people.includes(n))
  const isLit = (d) => (hovered ? hovered === d.event.id : inFocus(d))
  const active = hovered ? dots.find((d) => d.event.id === hovered) : null
  const activeX = active ? xOf.get(active.event.id) : 0

  const notes = [
    peopleTotal > GRAPH_MAX_PEOPLE && `Showing the ${GRAPH_MAX_PEOPLE} people with the most events of ${peopleTotal}.`,
    undated > 0 && `${pluralize(undated, 'event')} without a date ${undated === 1 ? "isn't" : "aren't"} shown.`,
  ].filter(Boolean)

  return (
    <div className="space-y-2">
      {notes.length > 0 && <p className="text-xs text-text-muted">{notes.join(' ')}</p>}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-surface">
        {topPairs.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 px-4 sm:px-5 py-3">
            <span className="mr-1 text-xs text-text-muted">Events in common</span>
            {topPairs.map(({ names, count }) => (
              <button
                key={names.join('\n')}
                type="button"
                aria-pressed={isFocused(names)}
                onClick={() => toggleFocus(names)}
                className={`inline-flex min-h-10 sm:min-h-8 items-center gap-1.5 rounded-full border px-3 text-left text-[13px] transition-colors duration-150 cursor-pointer ${
                  isFocused(names)
                    ? 'border-text-strong bg-text-strong text-canvas'
                    : 'border-gray-200 text-text-strong hover:bg-surface-raised'
                }`}
              >
                {names.join(' and ')}
                <span className="text-xs tabular-nums opacity-70">{count}</span>
              </button>
            ))}
          </div>
        )}

        <div ref={ref} className="overflow-x-auto app-scroll">
          <div className="relative" style={{ width, height }}>
            <svg width={width} height={height} className="absolute inset-0" aria-hidden="true">
              {ticks.map((year) => (
                <g key={year}>
                  <line x1={toX(year)} x2={toX(year)} y1={AXIS_HEIGHT - 6} y2={height} stroke="var(--color-gray-100)" />
                  <text x={toX(year)} y={24} textAnchor="middle" className="font-serif text-[13px]" fill="var(--color-text-default)">
                    {year}
                  </text>
                </g>
              ))}
              {rows.map(({ name, list }, i) => (
                <g key={name} opacity={list.some(inFocus) ? 1 : 0.35}>
                  <line x1={0} x2={width} y1={toY(i) - ROW_HEIGHT / 2} y2={toY(i) - ROW_HEIGHT / 2} stroke="var(--color-gray-200)" />
                  <line
                    x1={xOf.get(list[0].event.id)}
                    x2={xOf.get(list[list.length - 1].event.id)}
                    y1={toY(i)}
                    y2={toY(i)}
                    stroke="var(--color-gray-300)"
                    strokeWidth={2}
                  />
                </g>
              ))}
              {dots.map((d) =>
                d.rows.length > 1 && (
                  <line
                    key={d.event.id}
                    x1={xOf.get(d.event.id)}
                    x2={xOf.get(d.event.id)}
                    y1={toY(d.rows[0])}
                    y2={toY(d.rows[d.rows.length - 1])}
                    stroke={getEventColor(d.event).dot}
                    strokeWidth={hovered === d.event.id ? 2.5 : 1.5}
                    opacity={isLit(d) ? 0.55 : 0.08}
                  />
                )
              )}
            </svg>

            {dots.flatMap((d) =>
              d.rows.map((row, n) => (
                <button
                  key={`${d.event.id}-${row}`}
                  type="button"
                  // One tab stop per event, on its topmost row
                  tabIndex={n === 0 ? 0 : -1}
                  aria-label={`${d.event.title}, ${formatEventDateWithYear(d.event)}, with ${d.people.join(', ')}`}
                  onClick={() => useTimelineStore.getState().openEventDetail(d.event)}
                  onMouseEnter={() => setHovered(d.event.id)}
                  onMouseLeave={() => setHovered(null)}
                  onFocus={() => setHovered(d.event.id)}
                  onBlur={() => setHovered(null)}
                  className="group/dot absolute flex items-center justify-center rounded-full cursor-pointer"
                  style={{ left: xOf.get(d.event.id) - DOT / 2, top: toY(row) - DOT_HIT_HEIGHT / 2, width: DOT, height: DOT_HIT_HEIGHT }}
                >
                  <span
                    className="shrink-0 rounded-full ring-2 ring-surface transition-[opacity,transform] duration-150 group-hover/dot:scale-125"
                    style={{ width: DOT, height: DOT, backgroundColor: getEventColor(d.event).dot, opacity: isLit(d) ? 1 : 0.2 }}
                  />
                </button>
              ))
            )}

            {/* Names stay put while the years scroll under them */}
            <div className="sticky left-0 z-10 border-r border-gray-200 bg-surface" style={{ width: nameWidth, height, paddingTop: AXIS_HEIGHT }}>
              {rows.map(({ name, list }, i) => {
                const first = startYear(list[0].event)
                const last = startYear(list[list.length - 1].event)
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={isFocused([name])}
                    onClick={() => toggleFocus([name])}
                    className={`flex w-full items-center gap-3 border-t border-gray-200 pl-4 sm:pl-5 pr-3 text-left transition-colors duration-150 cursor-pointer ${
                      isFocused([name]) ? 'bg-soft-accent dark:bg-surface-raised' : 'hover:bg-surface-raised'
                    }`}
                    style={{ height: ROW_HEIGHT }}
                  >
                    {!narrow && (
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-serif text-[13px] font-semibold ${
                          i === 0
                            ? 'bg-orange-100 text-orange-800 dark:bg-orange-500/15 dark:text-orange-300'
                            : 'bg-soft-accent text-text-default dark:bg-surface-raised'
                        }`}
                        aria-hidden="true"
                      >
                        {personInitials(name)}
                      </span>
                    )}
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-[13px] font-semibold text-text-strong">{name}</span>
                      <span className="truncate text-xs tabular-nums text-text-muted">
                        {narrow ? '' : `${pluralize(list.length, 'event')} · `}
                        {first === last ? first : `${first}–${last}`}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>

            {active && (
              <div
                className="pointer-events-none absolute z-20 rounded-xl border border-gray-200 bg-surface px-3.5 py-3 shadow-lg"
                style={{
                  width: TOOLTIP_WIDTH,
                  left:
                    activeX + TOOLTIP_GAP + TOOLTIP_WIDTH > width
                      ? activeX - TOOLTIP_GAP - TOOLTIP_WIDTH
                      : activeX + TOOLTIP_GAP,
                  top: Math.max(0, Math.min(toY(active.rows[active.rows.length - 1]) + 4, height - TOOLTIP_ROOM)),
                }}
              >
                <p className="font-serif text-[13px] text-text-default">{formatEventDateWithYear(active.event)}</p>
                <p className="line-clamp-2 text-sm font-semibold leading-snug text-text-strong">{active.event.title}</p>
                <p className="mt-1 line-clamp-1 text-xs text-text-muted">{active.people.join(', ')}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
