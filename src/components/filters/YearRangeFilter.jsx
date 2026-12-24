import { useEffect, useId, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { buildYearHistogram } from '@/store/selectors'
import { expandISOToEnd, expandISOToStart, getISOYear, safeDateCompare } from '@/utils/dateUtils'
import { YEAR_HISTOGRAM_MAX_BINS, YEAR_RANGE_COMMIT_MS, DECADE_SHORTCUTS_MIN, DECADE_SHORTCUTS_MAX } from '@/utils/constants'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/Popover'
import DatePicker from '@/components/shared/DatePicker'

// The picker always hands back a full date. Trim it to what was picked, so
// "To: 1884" keeps all of 1884 instead of stopping on January 1.
function toFilterDate(value, precision, key) {
  if (!value) return ''
  if (precision === 'decade') return key === 'dateTo' ? `${value.slice(0, 3)}9` : value.slice(0, 4)
  if (precision === 'year') return value.slice(0, 4)
  if (precision === 'month') return value.slice(0, 7)
  return value
}

// First and last day the events cover, so the pickers open near them
function getEventBounds(events) {
  const dated = events.filter((e) => e.dateStart)
  return {
    first: dated.map((e) => expandISOToStart(e.dateStart)).sort(safeDateCompare)[0],
    last: dated.map((e) => expandISOToEnd(e.dateEnd || e.dateStart)).sort(safeDateCompare).at(-1),
  }
}

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))

// A typed year. Uncontrolled and keyed by its value, so it re-seeds whenever
// the range changes elsewhere; commits on Enter or blur.
function YearInput({ value, label, onCommit }) {
  const commit = (e) => {
    const n = parseInt(e.currentTarget.value, 10)
    if (Number.isNaN(n)) e.currentTarget.value = String(value)
    else if (n !== value) onCommit(n)
  }
  return (
    <input
      key={value}
      type="text"
      inputMode="numeric"
      defaultValue={value}
      aria-label={label}
      // Draws its own focus ring; skip the global *:focus-visible outline
      style={{ outline: 'none' }}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          commit(e)
        }
      }}
      className="h-9 sm:h-8 w-[3.75rem] min-w-0 rounded-lg border border-gray-200 bg-surface px-2 font-display text-xl font-medium text-text-strong focus:border-text-strong focus:ring-2 focus:ring-text-strong/10 transition-colors duration-150"
    />
  )
}

/**
 * Date-range filter: a year histogram of the timeline (years kept dark, years
 * filtered out light) with a two-thumb slider under it, typed year fields and
 * decade shortcuts. Dragging a thumb filters to whole years; "Exact dates"
 * reveals day-precision pickers for the same dateFrom/dateTo filter fields.
 */
export default function YearRangeFilter({ events, dateFrom, dateTo, onChange, className = '' }) {
  const labelId = useId()
  const histogram = buildYearHistogram(events, YEAR_HISTOGRAM_MAX_BINS)
  const hasPreciseDate = (dateFrom?.length ?? 0) > 4 || (dateTo?.length ?? 0) > 4
  const [showExact, setShowExact] = useState(false)
  const [draft, setDraft] = useState(null)
  const commitTimer = useRef(null)

  useEffect(() => () => clearTimeout(commitTimer.current), [])

  if (!histogram) return null
  const { min, max, bins } = histogram
  const singleYear = min === max

  const committedFrom = dateFrom ? clamp(getISOYear(dateFrom, min), min, max) : min
  const committedTo = dateTo ? clamp(getISOYear(dateTo, max), min, max) : max
  const from = draft?.from ?? committedFrom
  const to = draft?.to ?? committedTo
  const isActive = Boolean(dateFrom || dateTo)
  const bounds = showExact ? getEventBounds(events) : null

  // Only the thumb that moved is written back, so an exact date set on the
  // other end isn't rounded down to its year.
  const scheduleCommit = (side, year) => {
    clearTimeout(commitTimer.current)
    commitTimer.current = setTimeout(() => {
      if (side === 'from') onChange('dateFrom', year > min ? String(year) : '')
      else onChange('dateTo', year < max ? String(year) : '')
      setDraft(null)
    }, YEAR_RANGE_COMMIT_MS)
  }

  const handleFrom = (e) => {
    const year = Math.min(Number(e.target.value), to)
    setDraft({ from: year, to })
    scheduleCommit('from', year)
  }

  const handleTo = (e) => {
    const year = Math.max(Number(e.target.value), from)
    setDraft({ from, to: year })
    scheduleCommit('to', year)
  }

  // Typed years and decade shortcuts write both ends straight away
  const setRange = (fromYear, toYear) => {
    clearTimeout(commitTimer.current)
    setDraft(null)
    const f = clamp(Math.min(fromYear, toYear), min, max)
    const t = clamp(Math.max(fromYear, toYear), min, max)
    onChange('dateFrom', f > min ? String(f) : '')
    onChange('dateTo', t < max ? String(t) : '')
  }

  const handleReset = () => {
    clearTimeout(commitTimer.current)
    setDraft(null)
    onChange('dateFrom', '')
    onChange('dateTo', '')
  }

  const pct = (year) => (singleYear ? 0 : ((year - min) / (max - min)) * 100)
  const maxCount = Math.max(...bins.map((b) => b.count), 1)
  const narrowed = from > min || to < max
  const inRangeCount = bins.reduce((n, b) => (b.to >= from && b.from <= to ? n + b.count : n), 0)

  // Decade shortcuts, only when the timeline spans a handful of them
  const decades = []
  for (let d = Math.floor(min / 10) * 10; d <= max; d += 10) {
    const count = bins.reduce((n, b) => (b.from >= d && b.from <= d + 9 ? n + b.count : n), 0)
    if (count > 0) decades.push({ start: d, count })
  }
  const showDecades = decades.length >= DECADE_SHORTCUTS_MIN && decades.length <= DECADE_SHORTCUTS_MAX

  return (
    <div role="group" aria-labelledby={labelId} className={`year-range space-y-2 ${className}`}>
      <div className="flex items-center justify-between">
        <span id={labelId} className="text-xs font-semibold text-text-default">
          When
        </span>
        <span className="flex items-center gap-2.5 text-xs text-text-muted">
          {narrowed && (
            <span role="status" aria-live="polite" className="tabular-nums">
              {inRangeCount} of {events.length} events
            </span>
          )}
          {isActive && (
            <button
              type="button"
              onClick={handleReset}
              className="tap-pad hover:text-text-default transition-colors duration-150 cursor-pointer"
            >
              Reset
            </button>
          )}
        </span>
      </div>

      {!singleYear && (
        <>
          {/* Years you keep are dark, years filtered out stay light */}
          <div className="flex items-end gap-[2px] h-10 px-(--thumb-half) filters-compact:hidden" aria-hidden="true">
            {bins.map((bin) => {
              const inRange = bin.to >= from && bin.from <= to
              const tone = bin.count === 0
                ? inRange && narrowed ? 'bg-gray-300' : 'bg-gray-200'
                : !narrowed || inRange ? 'bg-highlight' : 'bg-gray-300'
              return (
                <div
                  key={bin.from}
                  className={`flex-1 rounded-t-[2px] transition-colors duration-150 ${tone}`}
                  style={{ height: bin.count === 0 ? 2 : `${Math.max(18, (bin.count / maxCount) * 100)}%` }}
                />
              )
            })}
          </div>

          <div className="dual-range relative h-5 mx-0">
            <div className="absolute left-(--thumb-half) right-(--thumb-half) top-1/2 -translate-y-1/2 h-0.5 rounded-full bg-gray-300" />
            <div
              className="absolute top-1/2 -translate-y-1/2 h-0.5 rounded-full bg-highlight"
              style={{
                left: `calc(var(--thumb-half) + (100% - 2 * var(--thumb-half)) * ${pct(from) / 100})`,
                right: `calc(var(--thumb-half) + (100% - 2 * var(--thumb-half)) * ${1 - pct(to) / 100})`,
              }}
            />
            <input
              type="range"
              min={min}
              max={max}
              step={1}
              value={from}
              onChange={handleFrom}
              aria-label="Start year"
              aria-valuetext={String(from)}
              // Lift the start thumb above the end thumb once they meet near the top end
              style={{ zIndex: from > max - (max - min) / 10 ? 2 : 1 }}
            />
            <input
              type="range"
              min={min}
              max={max}
              step={1}
              value={to}
              onChange={handleTo}
              aria-label="End year"
              aria-valuetext={String(to)}
              style={{ zIndex: 1 }}
            />
          </div>
        </>
      )}

      <div className="flex items-center justify-between gap-2">
        {singleYear ? (
          <span className="text-[13px] text-text-default">{from}</span>
        ) : (
          <span className="flex items-center gap-1.5">
            <YearInput value={from} label="From year" onCommit={(y) => setRange(y, to)} />
            <span className="text-xs text-text-muted" aria-hidden="true">–</span>
            <YearInput value={to} label="To year" onCommit={(y) => setRange(from, y)} />
          </span>
        )}
        <Popover open={showExact} onOpenChange={setShowExact}>
          <PopoverTrigger asChild>
            <button
              type="button"
              className={`tap-pad inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs hover:text-text-default data-[state=open]:text-text-strong transition-colors duration-150 cursor-pointer ${hasPreciseDate ? 'font-medium text-text-strong' : 'text-text-muted'}`}
            >
              Exact dates
              <ChevronDown size={12} aria-hidden="true" />
            </button>
          </PopoverTrigger>
          {/* Floats above the sidebar, which never scrolls and has no room to grow on short screens */}
          <PopoverContent
            align="end"
            sideOffset={8}
            collisionPadding={8}
            className="w-64 p-3"
            onInteractOutside={(e) => {
              if (e.target.closest?.('[data-datepicker-popover]')) e.preventDefault()
            }}
          >
            <p className="text-[13px] font-semibold text-text-strong">Exact dates</p>
            <div className="mt-2.5 space-y-2">
              {[
                ['From', 'dateFrom', dateFrom, bounds?.first],
                ['To', 'dateTo', dateTo, bounds?.last],
              ].map(([label, key, value, openAt]) => (
                <div key={key} className="grid grid-cols-[2.5rem_minmax(0,1fr)] items-center">
                  <span className="text-[13px] text-text-default">{label}</span>
                  <DatePicker
                    value={value}
                    onChange={(v, p) => onChange(key, toFilterDate(v, p, key))}
                    openAt={openAt}
                    precision="day"
                    placeholder="Any date"
                  />
                </div>
              ))}
            </div>
          </PopoverContent>
        </Popover>
      </div>

      {showDecades && (
        <div className="flex flex-wrap gap-1 filters-short:hidden" role="group" aria-label="Jump to a decade">
          {decades.map(({ start, count }) => {
            const active = from === Math.max(start, min) && to === Math.min(start + 9, max)
            return (
              <button
                key={start}
                type="button"
                onClick={() => (active ? handleReset() : setRange(start, start + 9))}
                aria-pressed={active}
                className={`tap-pad [--tap-pad:2px] [--tap-pad-x:2px] inline-flex h-7 pointer-coarse:h-8 items-center gap-1 rounded-full border px-2 text-xs transition-colors duration-150 cursor-pointer ${
                  active
                    ? 'border-text-strong bg-text-strong text-canvas'
                    : 'border-gray-200 bg-surface text-text-default hover:border-gray-300 hover:text-text-strong'
                }`}
              >
                {start}s
                <span className={active ? 'text-canvas/70' : 'text-text-muted'}>{count}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
