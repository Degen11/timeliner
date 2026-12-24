import { useId, useState } from 'react'
import useTimelineStore from '@/store/useTimelineStore'
import { formatEventDate, getISOYear } from '@/utils/dateUtils'
import { IMPORT_DONE_CARDS_MAX, SHARE_LINK_DAYS, getEventColor } from '@/utils/constants'
import { getSortedEvents } from '@/store/selectors'
import { createServerShare, encodeTimeline } from '@/utils/shareEncoder'
import { isOffline } from '@/utils/request'
import { locateEvent } from '@/utils/sourceText'
import { MAIN_BUTTON, PANEL, SIDE_BUTTON } from './styles'

async function makeShareLink(events, title) {
  try {
    return (await createServerShare(events, { title, eventCount: events.length }, SHARE_LINK_DAYS)).url
  } catch {
    return encodeTimeline(events).url
  }
}

function ShareButton({ name }) {
  const [state, setState] = useState('idle')
  const [url, setUrl] = useState(null)

  const copy = async (link) => {
    try {
      await navigator.clipboard.writeText(link)
      setState('copied')
    } catch {
      // Safari only allows a copy straight after a tap; the link is ready, so
      // the next tap copies it.
      setState('ready')
    }
  }

  const handleClick = async () => {
    if (url) {
      await copy(url)
      return
    }
    setState('making')
    const link = await makeShareLink(useTimelineStore.getState().events, name)
    if (!link) {
      setState('failed')
      return
    }
    setUrl(link)
    await copy(link)
  }

  const label = {
    idle: 'Copy a share link',
    making: 'Making a link…',
    ready: 'Link ready, tap to copy',
    copied: 'Link copied',
    failed: isOffline() ? 'You’re offline, no link yet. Try again' : 'That didn’t work. Try again',
  }[state]
  return (
    <button type="button" onClick={handleClick} disabled={state === 'making'} className={`${SIDE_BUTTON} w-full sm:w-auto sm:text-lg`}>
      <span aria-live="polite">{label}</span>
    </button>
  )
}

/** Last step: what was added, a name for it, and a way in. */
export default function DoneStage({ text, events, isNew, name, onRename, onOpen }) {
  const id = useId()
  const sorted = getSortedEvents(events, 'date-asc')
  const shown = sorted.slice(0, IMPORT_DONE_CARDS_MAX)
  const more = sorted.length - shown.length
  const cols = shown.length > 6 ? 5 : Math.max(shown.length, 3)

  return (
    <div className={`rise-in ${PANEL} flex flex-1 flex-col justify-between gap-7 p-5 md:gap-8 md:px-10 md:py-9`}>
      <div>
        <ol className="done-line grid gap-x-0 gap-y-4 md:gap-y-8" style={{ '--cols': cols }}>
          {shown.map((e, i) => {
            const spot = locateEvent(text, e)
            const { dot } = getEventColor(e)
            return (
              <li
                key={e.id}
                className="rise-in relative grid grid-cols-[20px_minmax(0,1fr)] gap-x-4 md:flex md:flex-col md:gap-0 md:pr-4"
                style={{ animationDelay: `${0.1 + i * 0.09}s` }}
              >
                <span aria-hidden="true" className="absolute -bottom-7 left-[9px] top-2 w-0.5 bg-highlight md:hidden" />
                <span aria-hidden="true" className="relative mt-2 h-5 md:order-2 md:-mr-4 md:mb-3.5 md:mt-3">
                  <span className="absolute inset-x-0 top-[9px] hidden h-0.5 bg-highlight md:block" />
                  <span className="absolute left-0 top-0 h-5 w-5 rounded-full ring-4 ring-surface" style={{ background: dot }} />
                </span>
                <span className="font-display text-4xl font-medium leading-none text-text-strong md:order-1 md:text-[44px]">
                  {getISOYear(e.dateStart, null) ?? 'No date'}
                </span>
                <span
                  className="col-start-2 mt-1.5 block rounded-[14px] p-3.5 leading-snug text-text-strong md:order-3 md:mt-0 md:min-h-32 md:flex-1"
                  style={{ background: `color-mix(in srgb, ${dot} 17%, var(--color-surface))` }}
                >
                  <span className="block text-balance text-lg font-bold leading-snug">{e.title}</span>
                  <span className="mt-1 block text-[15px]">{formatEventDate(e)}</span>
                  {e.people?.length > 0 && <span className="block text-[15px]">{e.people.join(', ')}</span>}
                  {spot && (
                    <span className="mt-3 hidden border-t border-text-strong/20 pt-3 text-[15px] md:line-clamp-5">
                      “{spot.before}{spot.match}{spot.after}”
                    </span>
                  )}
                </span>
              </li>
            )
          })}
        </ol>
        {more > 0 && <p className="mt-6 text-lg font-semibold text-text-strong">And {more} more inside.</p>}
      </div>

      <div className="sticky bottom-0 -mx-5 -mb-5 flex flex-col gap-4 rounded-b-[22px] border-t border-gray-200 bg-surface px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 md:static md:mx-0 md:mb-0 md:grid md:grid-cols-2 md:items-end md:gap-12 md:p-0 md:pt-6">
        {isNew ? (
          <div className="flex flex-col gap-2">
            <label htmlFor={id} className="font-semibold text-text-strong">Name your timeline</label>
            <input
              id={id}
              type="text"
              defaultValue={name}
              onBlur={(e) => onRename(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
              className="min-h-13 w-full rounded-[14px] border-2 border-text-strong bg-surface px-4 text-lg font-medium text-text-strong md:min-h-14 md:text-xl"
            />
          </div>
        ) : (
          <p className="text-lg text-text-strong">Added to <strong>{name}</strong>.</p>
        )}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
          <button type="button" onClick={onOpen} className={`${MAIN_BUTTON} w-full sm:w-auto sm:text-xl`}>Open my timeline</button>
          <ShareButton name={name} />
        </div>
      </div>
    </div>
  )
}
