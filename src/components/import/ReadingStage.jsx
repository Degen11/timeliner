import { useEffect, useRef } from 'react'
import { formatEventDate } from '@/utils/dateUtils'
import useDelayed from '@/hooks/useDelayed'
import { SLOW_WAIT_MS, getEventColor, prefersReducedMotion } from '@/utils/constants'
import { locateEvent, markText } from '@/utils/sourceText'
import { pluralize } from '@/utils/ui'
import { SIDE_BUTTON, SPLIT } from './styles'

// Scrolls only the given box. scrollIntoView would move the whole screen too.
function follow(box, item, block) {
  if (!box || !item || box.scrollHeight <= box.clientHeight) return
  const offset = item.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop
  box.scrollTo?.({
    top: block === 'end' ? offset + item.offsetHeight - box.clientHeight : offset - box.clientHeight / 2,
    behavior: prefersReducedMotion() ? 'auto' : 'smooth',
  })
}

/** The wait: dates light up in the text while their events arrive beside it. */
export default function ReadingStage({ text, found, onStop }) {
  const { events, finished, total } = found
  // Nothing new for a while: say it's still going
  const slow = useDelayed(true, SLOW_WAIT_MS, `${events.length}-${finished}`)
  const textRef = useRef(null)
  const listRef = useRef(null)
  const spots = events.map((e) => locateEvent(text, e))
  const lastIndex = spots.at(-1)?.index ?? null
  const runs = markText(text, spots.filter(Boolean))

  useEffect(() => {
    if (events.length === 0) return
    follow(listRef.current, listRef.current?.querySelector('li:last-child'), 'end')
    if (lastIndex != null) follow(textRef.current, textRef.current?.querySelector(`[data-at="${lastIndex}"]`), 'center')
  }, [events.length, lastIndex])

  const starts = runs.reduce((acc, r) => [...acc, acc.at(-1) + r.text.length], [0])

  return (
    <div className={`rise-in ${SPLIT} md:h-[min(560px,max(470px,calc(100dvh-230px)))] md:grid-cols-2 md:grid-rows-1`}>
      <div className="flex min-h-0 min-w-0 flex-col gap-5 p-5 md:p-7">
        <p
          ref={textRef}
          tabIndex={-1}
          className="app-scroll max-h-[38dvh] flex-1 overflow-y-auto whitespace-pre-line break-words text-[17px] leading-[1.75] text-text-strong md:max-h-none md:text-xl md:leading-[1.75]"
        >
          {runs.map((r, i) =>
            r.mark ? (
              <mark key={starts[i]} data-at={starts[i]} className="date-mark rounded-[5px] px-1 font-semibold text-text-strong">
                {r.text}
              </mark>
            ) : (
              r.text
            )
          )}
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button type="button" onClick={onStop} className={SIDE_BUTTON}>Stop reading</button>
          <span role="status" aria-live="polite" className="font-semibold text-text-strong">
            {events.length ? `${pluralize(events.length, 'event')} so far` : 'Looking for dates…'}
            {total > 1 && ` (part ${Math.min(finished + 1, total)} of ${total})`}
            {slow && <span className="block text-base font-normal">Still going. This one is taking longer than usual.</span>}
          </span>
        </div>
      </div>

      {/* First on phones, so new events are what you see */}
      <div
        ref={listRef}
        className="app-scroll order-first h-[42dvh] min-h-[300px] min-w-0 overflow-y-auto bg-surface-raised p-5 md:order-none md:h-auto md:min-h-0 md:p-7"
      >
        <ol className="relative flex flex-col gap-2.5">
          {events.map((e) => (
            <li key={e.id} className="rise-in relative grid grid-cols-[20px_minmax(0,1fr)] items-center gap-4">
              <span aria-hidden="true" className="absolute -bottom-2.5 left-[9px] top-0 w-0.5 bg-highlight" />
              <span
                aria-hidden="true"
                className="relative ml-px h-[18px] w-[18px] rounded-full ring-4 ring-surface-raised"
                style={{ background: getEventColor(e).dot }}
              />
              <span className="rounded-xl border border-gray-200 bg-surface px-4 py-2 leading-snug">
                <span className="text-[15px] font-semibold text-text-default">{e.dateRaw || formatEventDate(e) || 'No date'}</span>
                <span className="block text-lg font-bold text-text-strong">{e.title}</span>
              </span>
            </li>
          ))}
          <li aria-hidden="true" className="grid h-9 grid-cols-[20px_minmax(0,1fr)] items-center">
            <span className="ml-px h-[18px] w-[18px] animate-pulse rounded-full border-[3px] border-highlight bg-surface-raised" />
          </li>
        </ol>
      </div>
    </div>
  )
}
