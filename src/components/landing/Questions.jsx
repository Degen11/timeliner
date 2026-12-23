import { useId, useState } from 'react'
import { DOT, LANDING_FAQ } from './data'

const PATH = [
  ['You paste it', 'Or upload a file you already have.', DOT.teal],
  ['Timeliner reads it', 'It picks out the dates, people and places.', '#f97316'],
  ['Your browser keeps the timeline', 'Cloud sync can keep a backup copy too.', DOT.violet],
]

export default function Questions() {
  const uid = useId()
  const [open, setOpen] = useState(0)

  return (
    <section id="questions" className="mt-11 scroll-mt-0 bg-tint-warm px-4 py-11 sm:mt-14 sm:px-6 sm:pb-16 sm:pt-15">
      <div className="mx-auto grid max-w-[1272px] items-start gap-6 min-[58.75rem]:grid-cols-2 min-[58.75rem]:gap-16">
        <div className="flex flex-col gap-5 sm:gap-[26px]">
          <h2 className="landing-h2 text-balance">Good to know before you paste</h2>
          <div className="rounded-[18px] bg-surface px-5 py-5 sm:px-[26px] sm:py-6">
            <h3 className="mb-4 text-xl font-bold leading-snug text-text-strong">Where your text goes</h3>
            <ol className="flex flex-col gap-[18px]">
              {PATH.map(([title, text, color], i) => (
                <li key={title} className="relative grid grid-cols-[18px_minmax(0,1fr)] gap-4">
                  {i < PATH.length - 1 && <span aria-hidden="true" className="absolute -bottom-6 left-2 top-5 w-0.5 bg-highlight" />}
                  <span aria-hidden="true" className="relative mt-1 h-[18px] w-[18px] rounded-full ring-4 ring-surface" style={{ background: color }} />
                  <span>
                    <strong className="block text-lg text-text-strong">{title}</strong>
                    {text}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          {LANDING_FAQ.map(({ question, answer }, i) => {
            const isOpen = open === i
            return (
              <div key={question} className="overflow-clip rounded-2xl bg-surface">
                <h3>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`${uid}-${i}`}
                    onClick={() => setOpen(isOpen ? -1 : i)}
                    className="flex min-h-[60px] w-full items-center justify-between gap-4 py-2.5 pl-5 pr-4 text-left text-lg font-bold leading-snug text-text-strong -outline-offset-4 cursor-pointer sm:min-h-[68px] sm:pl-6 sm:pr-[18px] sm:text-xl"
                  >
                    {question}
                    <span
                      aria-hidden="true"
                      className={`grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full transition-colors duration-200 ${isOpen ? 'bg-highlight text-ink' : 'bg-peach'}`}
                    >
                      <svg width="16" height="16" viewBox="0 0 16 16" className={`transition-transform duration-300 ${isOpen ? 'rotate-45' : ''}`}>
                        <path d="M8 2v12M2 8h12" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
                      </svg>
                    </span>
                  </button>
                </h3>
                <div
                  id={`${uid}-${i}`}
                  className={`grid transition-[grid-template-rows] duration-300 ease-out ${isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
                >
                  <div className={`overflow-hidden transition-[visibility] duration-300 ${isOpen ? 'visible' : 'invisible'}`}>
                    <p className="text-pretty pb-5 pl-5 pr-5 text-[17px] sm:pb-[22px] sm:pl-6 sm:pr-[70px] sm:text-lg">{answer}</p>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
