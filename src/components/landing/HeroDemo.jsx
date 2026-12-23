import { Fragment, useEffect, useEffectEvent, useRef, useState } from 'react'
import useOnScreen from '@/hooks/useOnScreen'
import { LANDING_DEMO, prefersReducedMotion } from '@/utils/constants'
import { DEMO_SAMPLES, DOT } from './data'

const STEPS = DEMO_SAMPLES[0].events.length
const plainText = (text) => text.replace(/[[\]]/g, '')

function SampleText({ sample, step }) {
  // Odd pieces are the bracketed dates
  return sample.text.split(/\[([^\]]+)\]/).map((piece, i) => {
    if (i % 2 === 0) return <Fragment key={i}>{piece}</Fragment>
    const n = (i - 1) / 2
    return (
      <span
        key={i}
        data-mark={n}
        className={`-mx-0.5 rounded-[5px] px-0.5 py-px font-semibold transition-colors duration-300 ${step > n ? 'bg-mark' : ''}`}
      >
        {piece}
      </span>
    )
  })
}

/** Text on one side, its timeline on the other: each date lights up and flies across. */
export default function HeroDemo({ introLeft, children }) {
  const [sample, setSample] = useState(0)
  // How many events have landed; reduced motion gets the finished timeline
  const [step, setStep] = useState(() => (prefersReducedMotion() ? STEPS : 0))
  const [chip, setChip] = useState('')
  const boxRef = useRef(null)
  const chipRef = useRef(null)
  const timerRef = useRef(null)
  const readyAtRef = useRef(null)
  const onScreen = useOnScreen(boxRef)
  const { events } = DEMO_SAMPLES[sample]

  const fly = (n) => {
    const box = boxRef.current
    const mark = box?.querySelector(`[data-mark="${n}"]`)
    const card = box?.querySelector(`[data-card="${n}"]`)
    if (!mark || !card || !chipRef.current?.animate) return
    setChip(mark.textContent)
    const origin = box.getBoundingClientRect()
    const from = mark.getClientRects()[0]
    const to = card.getBoundingClientRect()
    const x = from.left - origin.left
    const y = from.top - origin.top
    const toX = to.left - origin.left
    const toY = to.top - origin.top + 14
    const at = (px, py, scale = 1) => `translate(${px}px, ${py}px) scale(${scale})`
    chipRef.current.animate(
      [
        { transform: at(x, y), opacity: 1 },
        { transform: at((x + toX) / 2, Math.min(y, toY) - 34, 1.05), opacity: 1, offset: 0.5 },
        { transform: at(toX, toY), opacity: 1, offset: 0.92 },
        { transform: at(toX, toY, 0.8), opacity: 0 },
      ],
      { duration: LANDING_DEMO.FLIGHT, easing: 'cubic-bezier(.5,0,.3,1)' }
    )
  }

  const next = useEffectEvent(() => {
    if (step < STEPS) {
      fly(step)
      timerRef.current = setTimeout(() => setStep(step + 1), LANDING_DEMO.LAND)
    } else {
      setSample((s) => (s + 1) % DEMO_SAMPLES.length)
      setStep(0)
    }
  })

  // One timer per step: 0 waits to begin, the last one rests on the result
  useEffect(() => {
    // Not before the entrance is over
    readyAtRef.current ??= performance.now() + introLeft
    if (!onScreen || prefersReducedMotion()) return
    let wait = LANDING_DEMO.STEP - LANDING_DEMO.LAND
    if (step === STEPS) wait = LANDING_DEMO.REST
    else if (step === 0) wait = Math.max(LANDING_DEMO.BEGIN, readyAtRef.current - performance.now())
    const id = setTimeout(() => next(), wait)
    return () => {
      clearTimeout(id)
      clearTimeout(timerRef.current)
    }
  }, [onScreen, step, sample, introLeft])

  const pick = (i) => {
    clearTimeout(timerRef.current)
    setSample(i)
    setStep(prefersReducedMotion() ? STEPS : 0)
  }

  return (
    <div
      ref={boxRef}
      className="relative grid grid-cols-1 overflow-clip rounded-[22px] shadow-[0_22px_44px_-28px_rgba(24,48,104,.5)] min-[58.75rem]:grid-cols-2"
    >
      <div className="flex min-w-0 flex-col gap-3.5 bg-surface p-4 min-[58.75rem]:min-h-[500px] min-[58.75rem]:gap-[18px] min-[58.75rem]:px-7 min-[58.75rem]:pb-[22px] min-[58.75rem]:pt-6">
        <div role="group" aria-label="Examples" className="flex gap-1.5 sm:gap-2">
          {DEMO_SAMPLES.map(({ name }, i) => (
            <button
              key={name}
              type="button"
              onClick={() => pick(i)}
              aria-pressed={i === sample}
              aria-label={name}
              className={`min-h-11 whitespace-nowrap rounded-full border px-3 text-[15px] font-semibold transition-colors duration-200 cursor-pointer max-sm:flex-auto sm:px-4 sm:text-[17px] ${
                i === sample ? 'border-highlight bg-highlight text-ink' : 'border-gray-300 bg-surface text-text-strong'
              }`}
            >
              {/* One word is enough on a phone */}
              {name.split(' ')[0]}
              {name.includes(' ') && <span className="max-sm:hidden"> {name.split(' ')[1]}</span>}
            </button>
          ))}
        </div>
        {/* The hidden copies hold the box at the height of the longest sample */}
        <div className="grid flex-1 content-start text-base leading-[1.65] text-text-strong sm:text-lg min-[58.75rem]:text-xl min-[58.75rem]:leading-[1.7]">
          {DEMO_SAMPLES.map((s) => (
            <p key={s.name} aria-hidden="true" className="invisible col-start-1 row-start-1 text-pretty font-medium">
              {plainText(s.text)}
            </p>
          ))}
          <p className="col-start-1 row-start-1 text-pretty">
            <SampleText sample={DEMO_SAMPLES[sample]} step={step} />
          </p>
        </div>
        {children}
      </div>

      <div className="relative bg-surface-raised px-3.5 py-4 sm:px-7 sm:py-6 [--year:46px] sm:[--year:78px]">
        <ol className="relative flex h-full flex-col justify-between gap-1.5 sm:gap-2.5">
          <li aria-hidden="true" className="absolute inset-y-0 left-[calc(var(--year)+15px)] sm:left-[calc(var(--year)+18px)] w-0.5 rounded-full bg-gray-300" />
          <li
            aria-hidden="true"
            className="absolute inset-y-0 left-[calc(var(--year)+15px)] sm:left-[calc(var(--year)+18px)] w-0.5 origin-top rounded-full bg-highlight transition-transform duration-700 ease-out"
            style={{ transform: `scaleY(${step === STEPS ? 1 : Math.max(0, step - 0.5) / STEPS})` }}
          />
          {events.map(([year, title, detail, color], i) => {
            const on = step > i
            return (
              <li key={`${sample}-${i}`} className="grid min-h-[60px] grid-cols-[var(--year)_20px_minmax(0,1fr)] items-center gap-x-2 sm:min-h-[66px] sm:gap-x-3">
                <span className={`text-right font-display text-[28px] font-medium leading-none text-text-strong transition-opacity duration-300 sm:text-4xl ${on ? '' : 'opacity-0'}`}>
                  {year}
                </span>
                <span
                  aria-hidden="true"
                  className={`relative -ml-px h-4 w-4 rounded-full ring-4 ring-surface-raised transition-transform duration-500 ease-out ${on ? '' : 'scale-0'}`}
                  style={{ background: DOT[color] }}
                />
                <span
                  data-card={i}
                  className={`block min-w-0 rounded-xl border border-gray-200 bg-surface px-2.5 py-1.5 transition-[transform,opacity] duration-500 ease-out sm:px-3.5 sm:py-2 ${on ? '' : '-translate-x-6 opacity-0'}`}
                >
                  <strong className="block truncate text-[15px] leading-tight text-text-strong min-[360px]:text-base min-[360px]:leading-tight sm:text-lg sm:leading-tight">{title}</strong>
                  <span className="block truncate text-sm text-text-muted sm:text-[15px]">{detail}</span>
                </span>
              </li>
            )
          })}
        </ol>
      </div>

      <span
        ref={chipRef}
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 whitespace-nowrap rounded-[7px] bg-highlight px-2 py-0.5 text-base font-bold text-ink opacity-0 sm:text-lg"
      >
        {chip}
      </span>
    </div>
  )
}
