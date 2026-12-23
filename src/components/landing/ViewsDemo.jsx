import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { MapPin } from 'lucide-react'
import useOnScreen from '@/hooks/useOnScreen'
import { LANDING_PEOPLE_VIEW_MS, LANDING_VIEW_MS, prefersReducedMotion } from '@/utils/constants'
import { CURIE_EVENTS as EVENTS, DOT } from './data'

const VIEWS = ['Vertical', 'Horizontal', 'Grid', 'People']
const PEOPLE = 3
const HEIGHT = 470
const NARROW = 700 // stage width in px, not the viewport's
const FIRST_YEAR = 1867
const SPAN = 67

// Lanes in the People view: name, first and last event they're alive or around for
const LANES = [['Marie', 0, 7], ['Pierre', 2, 5.4], ['Irène', 3, 7], ['Ève', 5.3, 7]]

function peopleGrid(width) {
  const narrow = width < NARROW
  const left = narrow ? 66 : 120
  const col = (width - left - (narrow ? 6 : 14)) / EVENTS.length
  return {
    narrow,
    pad: narrow ? 14 : 26,
    col,
    size: narrow ? 18 : 22,
    x: EVENTS.map((_, i) => left + col * (i + 0.5)),
    rows: narrow ? [150, 219, 288, 357] : [128, 205, 282, 359],
  }
}

// Where every card and line goes. The elements stay the same between views;
// only their boxes change, so CSS transitions carry them across.
function layout(view, width) {
  const narrow = width < NARROW
  const hidden = { x: 0, y: HEIGHT / 2, w: 0, h: 0, on: false }
  const spine = (x, on) => ({ x, y: 0, w: 3, h: HEIGHT, on })
  const axis = (on) => ({ x: 0, y: 233, w: width, h: 3, on })
  const stems = EVENTS.map(() => hidden)

  if (view === 0) {
    const mid = width / 2
    if (narrow) {
      return { cards: EVENTS.map((_, i) => ({ x: 20, y: i * 59, w: width - 20, h: 53 })), stems, spine: spine(4, true), axis: axis(false), title: 21 }
    }
    return {
      cards: EVENTS.map((_, i) => ({ x: i % 2 ? mid + 26 : 0, y: i * 54, w: mid - 26, h: 88 })),
      stems, spine: spine(mid - 2, true), axis: axis(false), title: 31,
    }
  }
  if (view === 1) {
    const w = narrow ? 160 : 168
    const x = EVENTS.map((e) => ((e.year - FIRST_YEAR) / SPAN) * (width - w))
    if (narrow) {
      return { cards: x.map((left, i) => ({ x: left, y: i * 59, w, h: 53 })), stems, spine: spine(width / 2, false), axis: axis(false), title: 20 }
    }
    const lane = [1, 1, 2, 0, 3, 1, 2, 1]
    const tops = [6, 112, 280, 386]
    return {
      cards: x.map((left, i) => ({ x: left, y: tops[lane[i]], w, h: 78 })),
      stems: x.map((left, i) => {
        const top = tops[lane[i]]
        return lane[i] < 2
          ? { x: left + 10, y: top + 78, w: 3, h: 235 - top - 78, on: true }
          : { x: left + 10, y: 235, w: 3, h: top - 235, on: true }
      }),
      spine: spine(width / 2, false), axis: axis(true), title: 21,
    }
  }
  if (view === 2) {
    const cols = narrow ? 2 : 4
    const gap = narrow ? 10 : 14
    const rows = EVENTS.length / cols
    const w = (width - gap * (cols - 1)) / cols
    const h = (HEIGHT - gap * (rows - 1)) / rows
    return {
      cards: EVENTS.map((_, i) => ({ x: (i % cols) * (w + gap), y: Math.floor(i / cols) * (h + gap), w, h })),
      stems, spine: spine(width / 2, false), axis: axis(false), title: narrow ? 21 : 34,
    }
  }
  const g = peopleGrid(width)
  return {
    cards: g.x.map((x) => ({ x: x - g.size / 2, y: g.rows[0] - g.size / 2, w: g.size, h: g.size })),
    stems, spine: spine(width / 2, false), axis: axis(false), title: 18,
  }
}

const place = ({ x, y, w, h }) => ({ width: w, height: h, transform: `translate(${x}px, ${y}px)` })

function PeopleChart({ width, on }) {
  const g = peopleGrid(width)
  const at = (k) => g.x[0] + g.col * k
  const color = (i) => DOT[EVENTS[i].color]
  const delay = (s) => ({ transitionDelay: on && !prefersReducedMotion() ? `${s}s` : '0s' })
  return (
    <div aria-hidden={!on} className={`absolute inset-0 transition-opacity duration-400 ${on ? '' : 'pointer-events-none opacity-0'}`}>
      <div className="absolute inset-0 rounded-[18px] bg-tint-warm" style={{ padding: `20px ${g.pad}px` }}>
        <h3
          className="font-display font-medium leading-tight text-text-strong"
          style={{ fontSize: g.narrow ? Math.min(29, width * 0.085) : 38 }}
        >
          See who was there, and when
        </h3>
        <p className="text-base leading-snug sm:text-lg">Everyone gets their own line. Where lines join, those people shared an event.</p>
      </div>
      {LANES.map(([name, from, to], i) => (
        <div key={name}>
          <span className="absolute text-[17px] font-bold leading-6 text-text-strong sm:text-lg" style={{ left: g.pad, top: g.rows[i] - 12 }}>
            {name}
          </span>
          <span
            aria-hidden="true"
            className="absolute h-0.5 origin-left bg-text-strong/30 transition-transform duration-700 ease-out"
            style={{
              left: at(from),
              top: g.rows[i] - 1,
              width: at(to) - at(from) + (to === 7 ? g.col * 0.45 : 0),
              transform: `scaleX(${on ? 1 : 0})`,
              ...delay(0.45 + i * 0.12),
            }}
          />
        </div>
      ))}
      {EVENTS.map((e, i) =>
        e.with.length === 0 ? null : (
          <span
            key={e.title}
            aria-hidden="true"
            className="absolute w-0.5 origin-top transition-transform duration-450 ease-out"
            style={{
              left: g.x[i] - 1,
              top: g.rows[0],
              height: g.rows[Math.max(...e.with)] - g.rows[0],
              background: color(i),
              transform: `scaleY(${on ? 1 : 0})`,
              ...delay(0.7 + i * 0.1),
            }}
          />
        )
      )}
      {EVENTS.flatMap((e, i) =>
        e.with.map((k) => (
          <span
            key={`${i}-${k}`}
            aria-hidden="true"
            className="absolute rounded-full ring-3 ring-tint-warm transition-transform duration-350 ease-out"
            style={{
              left: g.x[i] - g.size / 2,
              top: g.rows[k] - g.size / 2,
              width: g.size,
              height: g.size,
              background: color(i),
              transform: `scale(${on ? 1 : 0})`,
              ...delay(0.95 + i * 0.1),
            }}
          />
        ))
      )}
      {EVENTS.map((e, i) => {
        const w = g.narrow ? 40 : g.col
        return (
          <div
            key={e.title}
            className="absolute text-center text-[15px] leading-tight"
            style={{ left: g.x[i] - w / 2, top: g.narrow ? 388 + (i % 2) * 22 : 400, width: w }}
          >
            <strong className="text-[15px] text-text-strong sm:text-lg">{e.year}</strong>
            {!g.narrow && <span className="block text-balance">{e.title}</span>}
          </div>
        )
      })}
    </div>
  )
}

/** The same eight events in four views, gliding from one to the next. */
export default function ViewsDemo() {
  const [view, setView] = useState(0)
  const [width, setWidth] = useState(1272)
  const [touched, setTouched] = useState(false)
  const stageRef = useRef(null)
  const onScreen = useOnScreen(stageRef)
  const narrow = width < NARROW
  const { cards, stems, spine, axis, title } = layout(view, width)
  const people = view === PEOPLE
  const isGrid = view === 2

  useLayoutEffect(() => {
    const measure = () => setWidth((w) => stageRef.current?.clientWidth || w)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(stageRef.current)
    return () => observer.disconnect()
  }, [])

  // Cycles by itself while on screen, until someone picks a view
  useEffect(() => {
    if (touched || !onScreen || prefersReducedMotion()) return
    const id = setTimeout(() => setView((v) => (v + 1) % VIEWS.length), people ? LANDING_PEOPLE_VIEW_MS : LANDING_VIEW_MS)
    return () => clearTimeout(id)
  }, [view, touched, onScreen, people])

  return (
    <section id="views" className="scroll-mt-4 px-4 pb-10 pt-11 sm:px-6 sm:pb-14 sm:pt-15">
      <div className="mx-auto max-w-[1272px]">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-x-10 gap-y-4 sm:mb-7">
          <div>
            <h2 className="landing-h2">Same eight events, any shape you like</h2>
            <p className="mt-2.5 text-[17px] sm:mt-3 sm:text-[19px]">Switch views and every event moves to its new place. There’s a map too.</p>
          </div>
          <div role="group" aria-label="Views" className="flex w-full gap-0.5 rounded-2xl bg-peach p-[5px] md:w-auto">
            {VIEWS.map((name, i) => (
              <button
                key={name}
                type="button"
                aria-pressed={i === view}
                onClick={() => {
                  setTouched(true)
                  setView(i)
                }}
                className={`min-h-11 flex-auto rounded-xl px-1 text-[15px] font-bold transition-colors duration-300 cursor-pointer sm:min-h-[46px] sm:px-[18px] sm:text-[17px] ${
                  i === view ? 'bg-highlight text-ink' : 'text-text-strong'
                }`}
              >
                {name}
              </button>
            ))}
          </div>
        </div>

        <div ref={stageRef} className="relative overflow-clip" style={{ height: HEIGHT }} onPointerDown={() => setTouched(true)}>
          <PeopleChart width={width} on={people} />
          {[spine, axis].map((l, i) => (
            <div key={i} aria-hidden="true" className={`morph absolute left-0 top-0 bg-highlight/60 ${l.on ? '' : 'opacity-0'}`} style={place(l)} />
          ))}
          {stems.map((s, i) => (
            <div key={i} aria-hidden="true" className={`morph absolute left-0 top-0 bg-highlight/60 ${s.on ? '' : 'opacity-0'}`} style={place(s)} />
          ))}
          {cards.map((box, i) => {
            const e = EVENTS[i]
            const dot = DOT[e.color]
            return (
              <div
                key={e.title}
                className={`morph absolute left-0 top-0 overflow-hidden ${people ? 'ring-3 ring-tint-warm' : ''}`}
                style={{
                  ...place(box),
                  borderRadius: people ? 15 : 14,
                  background: people ? dot : `color-mix(in srgb, ${dot} 20%, var(--color-surface))`,
                }}
              >
                <div
                  className={`flex h-full gap-x-5 gap-y-1.5 transition-opacity duration-300 ${people ? 'opacity-0' : ''} ${
                    isGrid ? 'flex-col justify-between' : 'items-center justify-between'
                  }`}
                  style={{ padding: `${box.h < 60 ? 4 : box.h > 150 ? 18 : 12}px ${narrow ? 11 : view === 1 ? 13 : 18}px` }}
                >
                  <div className="min-w-0 text-text-strong">
                    <span className="flex items-center gap-2 whitespace-nowrap text-sm font-semibold leading-tight sm:text-base">
                      <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: dot }} />
                      {e.date}
                    </span>
                    <strong className={`block font-display font-medium leading-[1.05] ${isGrid ? '' : 'whitespace-nowrap'}`} style={{ fontSize: title }}>{e.title}</strong>
                    {isGrid && !narrow && <p className="fade-late mt-[7px] text-pretty text-base leading-snug">{e.note}</p>}
                  </div>
                  {(isGrid || (view === 0 && !narrow)) && (
                    <div className={`fade-late flex shrink-0 flex-col gap-[7px] text-[15px] leading-tight text-text-strong ${isGrid ? 'items-start' : 'items-end'}`}>
                      <span className="flex items-center gap-1.5">
                        <MapPin size={14} aria-hidden="true" />
                        {e.place}
                      </span>
                      {!narrow && (
                        <span className="flex gap-1.5">
                          {e.people.map((p) => (
                            <span key={p} className="rounded-xl bg-surface/75 px-2.5 py-0.5 font-semibold">{p}</span>
                          ))}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
