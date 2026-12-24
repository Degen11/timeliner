import { useId, useState } from 'react'
import { Check, Loader2, MapPin, TriangleAlert, User } from 'lucide-react'
import { formatEventDate, getISOYear, getReviewChoices, parseDatePhrase } from '@/utils/dateUtils'
import { IMPORT_CHECK_PAGE, IMPORT_DATE_CHOICES_MAX, getEventColor } from '@/utils/constants'
import { locateEvent } from '@/utils/sourceText'
import { pluralize } from '@/utils/ui'
import { haptic } from '@/utils/haptics'
import { MAIN_BUTTON, SIDE_BUTTON } from './styles'

const CHOICE =
  'min-h-11 rounded-[11px] border border-flag/30 px-3.5 text-base font-semibold text-text-strong transition-colors duration-150 cursor-pointer'

// Only the date fields of a choice; `dateEnd` stays out when the choice has none
const datesOf = ({ dateStart, dateEnd, datePrecision }) => ({
  dateStart,
  datePrecision,
  ...(dateEnd !== undefined && { dateEnd }),
})

/** Pick what a vague date means. `onPick(null)` goes back to the import's date. */
function DateQuestion({ event, onPick }) {
  const id = useId()
  const [picked, setPicked] = useState(null)
  const [typed, setTyped] = useState('')
  const choices = getReviewChoices(event).slice(0, IMPORT_DATE_CHOICES_MAX)
  const read = (value) => parseDatePhrase(value, { fallbackYear: getISOYear(event.dateStart, null) })
  const parsed = typed.trim() ? read(typed) : null

  return (
    <fieldset className="mt-3 rounded-[13px] bg-flag-light px-3.5 pb-3.5 pt-3">
      <legend className="float-left mb-2 w-full text-base font-bold text-rose-800 dark:text-rose-200">
        {event.dateStart ? 'When exactly? Pick what fits.' : 'No date in the text. When was it?'}
      </legend>
      <div className="clear-both flex flex-wrap gap-2">
        {choices.map((c) => (
          <button
            key={c.key}
            type="button"
            aria-pressed={picked === c.key}
            onClick={() => {
              const next = picked === c.key ? null : c.key
              setPicked(next)
              onPick(next ? datesOf(c) : null)
            }}
            className={`${CHOICE} ${picked === c.key ? 'bg-vague' : 'bg-surface'}`}
          >
            {formatEventDate({ ...event, ...datesOf(c) })}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={picked === 'other'}
          onClick={() => {
            setPicked('other')
            onPick(parsed?.dateStart ? datesOf({ dateEnd: null, ...parsed }) : null)
          }}
          className={`${CHOICE} ${picked === 'other' ? 'bg-vague' : 'bg-surface'}`}
        >
          Another date
        </button>
      </div>
      {picked === 'other' && (
        <div className="mt-3 flex flex-col gap-1.5">
          <label htmlFor={id} className="font-semibold text-text-strong">Type the date</label>
          <input
            id={id}
            type="text"
            value={typed}
            onChange={(e) => {
              setTyped(e.target.value)
              const next = e.target.value.trim() ? read(e.target.value) : null
              onPick(next?.dateStart ? datesOf({ dateEnd: null, ...next }) : null)
            }}
            placeholder="April 1946"
            aria-describedby={`${id}-hint`}
            className="min-h-12 w-full max-w-[280px] rounded-[11px] border-2 border-text-strong bg-surface px-3 text-[17px] text-text-strong"
          />
          <span id={`${id}-hint`} role="status" className="text-[15px] text-text-default">
            {!typed.trim()
              ? 'A year on its own is fine.'
              : parsed?.dateStart
                ? `Saved as ${formatEventDate({ ...event, ...datesOf({ dateEnd: null, ...parsed }) })}`
                : 'Not sure what that means yet. Try “April 1946”.'}
          </span>
        </div>
      )}
    </fieldset>
  )
}

function FoundEvent({ event, date, text, included, duplicateOf, onToggle, onPickDate }) {
  const shown = date ? { ...event, ...date } : event
  const spot = locateEvent(text, event)
  const people = event.people || []
  return (
    <li className="grid content-start grid-cols-[44px_minmax(0,1fr)] gap-3 rounded-[18px] bg-surface p-4 shadow-[0_14px_30px_-26px_rgba(24,48,104,.6)] sm:gap-3.5 sm:px-5 sm:py-[18px]">
      <label className="mt-0.5 h-11 w-11 cursor-pointer">
        <input
          type="checkbox"
          checked={included}
          onChange={() => {
            haptic('light')
            onToggle()
          }}
          aria-label={`Keep ${event.title}`}
          className="peer sr-only"
        />
        <span
          className={`grid h-full w-full place-items-center rounded-[13px] border-2 transition-colors duration-200 peer-focus-visible:ring-2 peer-focus-visible:ring-text-strong peer-focus-visible:ring-offset-2 ${
            included ? 'border-highlight bg-highlight text-ink' : 'border-gray-400 bg-surface text-transparent'
          }`}
        >
          <Check size={22} strokeWidth={3} aria-hidden="true" />
        </span>
      </label>
      <div className="min-w-0">
        <div className={`transition-opacity duration-200 ${included ? '' : 'opacity-65'}`}>
          <span className="flex items-center gap-2 font-semibold text-text-strong">
            <span aria-hidden="true" className="h-[11px] w-[11px] shrink-0 rounded-full" style={{ background: getEventColor(event).dot }} />
            {formatEventDate(shown) || 'No date'}
          </span>
          <h2 className={`font-display text-[28px] font-medium leading-[1.08] text-text-strong sm:text-[32px] ${included ? '' : 'line-through decoration-2'}`}>
            {event.title}
          </h2>
          {spot ? (
            <p className="mt-1.5 text-pretty text-base leading-snug text-text-default">
              “{spot.before}
              <mark className="rounded bg-mark px-0.5 font-semibold text-text-strong">{spot.match}</mark>
              {spot.after}”
            </p>
          ) : event.description ? (
            <p className="mt-1.5 line-clamp-3 text-pretty text-base leading-snug text-text-default">{event.description}</p>
          ) : null}
          {(event.location || people.length > 0) && (
            <div className="mt-2.5 flex flex-wrap gap-1.5 text-[15px] font-semibold text-text-strong">
              {event.location && (
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-sky-chip px-2.5 py-0.5">
                  <MapPin size={13} aria-hidden="true" />
                  {event.location}
                </span>
              )}
              {people.map((p) => (
                <span key={p} className="inline-flex items-center gap-1.5 rounded-xl bg-sky-chip px-2.5 py-0.5">
                  <User size={13} aria-hidden="true" />
                  {p}
                </span>
              ))}
            </div>
          )}
        </div>
        {duplicateOf && (
          <p className="mt-2.5 flex items-start gap-1.5 text-[15px] font-semibold text-text-strong">
            <TriangleAlert size={16} className="mt-0.5 shrink-0 text-highlight" aria-hidden="true" />
            Looks like “{duplicateOf}”, which you already have.
          </p>
        )}
        {event.flagged && included && <DateQuestion event={event} onPick={onPickDate} />}
      </div>
    </li>
  )
}

/** Second step: keep or drop each event, and settle the vague dates. */
export default function CheckStage({ text, found, isIncluded, dates, onToggle, onPickDate, onBack, backLabel, onAdd, adding, onRetryMissing }) {
  const { events, duplicates, notice, canRetry, retrying } = found
  const [limit, setLimit] = useState(IMPORT_CHECK_PAGE)
  const count = events.filter((e) => isIncluded(e.id)).length
  const hidden = events.length - limit
  const duplicateCount = Object.keys(duplicates).length

  return (
    <div className="rise-in flex flex-1 flex-col gap-3.5">
      {(notice || duplicateCount > 0) && (
        <div role="status" className="flex flex-wrap items-start gap-x-4 gap-y-3 rounded-[18px] bg-surface px-5 py-3.5 text-text-strong sm:flex-nowrap sm:items-center">
          <TriangleAlert size={20} className="mt-0.5 shrink-0 text-highlight" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            {notice}
            {notice && duplicateCount > 0 && ' '}
            {duplicateCount > 0 &&
              `${duplicateCount === 1 ? 'One event looks' : `${duplicateCount} events look`} like something you already have, so ${duplicateCount === 1 ? 'it starts' : 'they start'} unticked.`}
          </span>
          {canRetry && (
            <button type="button" onClick={onRetryMissing} disabled={retrying} className={`${SIDE_BUTTON} w-full shrink-0 disabled:cursor-default sm:w-auto`}>
              {retrying ? <Loader2 size={18} className="mr-2 animate-spin" aria-hidden="true" /> : null}
              {retrying ? 'Reading…' : 'Read the missing part'}
            </button>
          )}
        </div>
      )}
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(420px,100%),1fr))] gap-3 sm:gap-3.5">
        {events.slice(0, limit).map((event) => (
          <FoundEvent
            key={event.id}
            event={event}
            date={dates[event.id]}
            text={text}
            included={isIncluded(event.id)}
            duplicateOf={duplicates[event.id]}
            onToggle={() => onToggle(event.id)}
            onPickDate={(date) => onPickDate(event.id, date)}
          />
        ))}
      </ul>
      {hidden > 0 && (
        <button type="button" onClick={() => setLimit((n) => n + IMPORT_CHECK_PAGE)} className={`${SIDE_BUTTON} self-center`}>
          Show {Math.min(hidden, IMPORT_CHECK_PAGE)} more
        </button>
      )}
      <div className="sticky bottom-0 z-10 mt-auto bg-sky pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5">
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 rounded-[18px] bg-surface px-4 py-3 shadow-[0_8px_20px_-12px_rgba(24,48,104,.55)] sm:py-3.5 sm:pl-6">
          <span role="status" className="text-[17px] font-semibold text-text-strong sm:text-lg">
            {count} of {events.length} selected
          </span>
          <span className="flex w-full gap-2.5 sm:w-auto">
            <button type="button" onClick={onBack} className={`${SIDE_BUTTON} px-4 sm:px-5`}>
              <span className="sm:hidden">Back</span>
              <span className="max-sm:hidden">{backLabel}</span>
            </button>
            <button
              type="button"
              onClick={onAdd}
              disabled={count === 0 || adding || retrying}
              className={`${MAIN_BUTTON} flex-1 px-3 disabled:cursor-default disabled:bg-gray-200 disabled:text-text-muted sm:flex-none sm:px-6`}
            >
              {adding ? 'Adding…' : count ? `Add ${pluralize(count, 'event')}` : 'Pick at least one'}
            </button>
          </span>
        </div>
      </div>
    </div>
  )
}
