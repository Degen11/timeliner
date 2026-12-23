import { useState } from 'react'

// label, then where its bar starts and how long it is, in % of 1946
const PICKS = [
  ['March to May 1946', 17, 25],
  ['Just 1946', 0, 100],
  ['June 1, 1946', 41, 4],
]

const H2 = 'font-display text-[40px] font-medium leading-[.95] text-text-strong sm:text-[46px]'

export default function DatesTiles() {
  const [pick, setPick] = useState(0)
  const [, left, width] = PICKS[pick]
  const dot = <span className="h-[22px] w-[22px] shrink-0 rounded-full bg-[#1f8ea3]" />

  return (
    <section id="dates" className="grid scroll-mt-4 min-[47.5rem]:grid-cols-2">
      <div className="flex flex-col gap-4 bg-peach px-4 py-10 sm:gap-[18px] sm:px-6 sm:py-12 min-[47.5rem]:pr-10 min-[47.5rem]:pl-[max(24px,calc(100%-636px))]">
        <h2 className={H2}>It tells you when it isn’t sure</h2>
        <p className="text-pretty text-[17px] sm:text-lg">Vague dates get flagged with the words they came from. Pick what fits.</p>
        <div className="flex flex-col gap-3 rounded-2xl bg-surface px-4 py-4 sm:px-5 sm:py-[18px]">
          <p>
            <strong className="block text-[19px] text-text-strong">Enlists in the Army</strong>
            The text says “in the spring of 1946”
          </p>
          <div role="group" aria-label="When was it?" className="flex flex-col gap-2">
            {PICKS.map(([label], i) => (
              <button
                key={label}
                type="button"
                aria-pressed={i === pick}
                onClick={() => setPick(i)}
                className={`min-h-12 rounded-xl border px-4 text-left font-semibold transition-colors duration-200 cursor-pointer ${
                  i === pick ? 'border-highlight bg-highlight text-ink' : 'border-gray-300 bg-surface text-text-strong'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div aria-hidden="true" className="relative h-[38px]">
            <div className="absolute inset-x-0 top-2 h-[3px] bg-gray-200" />
            <div
              className="absolute top-0.5 h-[15px] rounded-lg bg-highlight transition-[left,width] duration-500 ease-[cubic-bezier(.3,1.3,.5,1)]"
              style={{ left: `${left}%`, width: `${width}%` }}
            />
            <span className="absolute left-0 top-[18px] text-sm">Jan 1946</span>
            <span className="absolute right-0 top-[18px] text-sm">Dec 1946</span>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-4 bg-tint-cream px-4 py-10 sm:gap-[18px] sm:px-6 sm:py-12 min-[47.5rem]:pl-10 min-[47.5rem]:pr-[max(24px,calc(100%-636px))]">
        <h2 className={H2}>It notices what’s missing</h2>
        <p className="text-pretty text-[17px] sm:text-lg">
          Ask for insights and Timeliner points out long gaps, likely missing events and dates that don’t add up.
        </p>
        <div className="flex flex-1 flex-col justify-center gap-3.5 pt-2">
          <div aria-hidden="true" className="flex items-center">
            {dot}
            <span className="h-1 w-[9%] bg-[#1f8ea3]" />
            {dot}
            <span className="gap-pulse mx-2 h-[58px] flex-1 rounded-[14px] border-[3px] border-dashed border-highlight" />
            {dot}
          </div>
          <div aria-hidden="true" className="flex justify-between font-display text-[28px] font-medium leading-none text-text-strong">
            <span>1903, 1911</span>
            <span>1934</span>
          </div>
          <p className="rounded-[14px] bg-surface px-4 py-3.5 text-[17px] sm:px-[18px] sm:text-lg">
            <strong className="text-text-strong">Nothing between 1911 and 1934.</strong> That’s 23 years. What happened during the war?
          </p>
        </div>
      </div>
    </section>
  )
}
