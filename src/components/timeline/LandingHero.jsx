import { Check, MapPin } from 'lucide-react'
import InlineImportPanel from './InlineImportPanel'
import { getTagPalette } from '@/utils/constants'

// Four sentences, each shown with the event it becomes
const ROWS = [
  { year: '1989', before: 'I was born in California in ', date: '1989', after: '.', title: 'Born in California', place: 'California, USA', tag: 'family' },
  { year: '2010', before: 'Moved to Lima, Peru ', date: 'around 2010', after: '.', title: 'Moved to Lima', place: 'Lima, Peru', tag: 'relocation', approx: true },
  { year: '2016', before: 'Bought my first apartment in ', date: '2016', after: '.', title: 'Bought first apartment', tag: 'family' },
  { year: '2021', before: 'Started a new chapter in Bangkok, ', date: '2021', after: '.', title: 'New chapter in Bangkok', place: 'Bangkok, Thailand', tag: 'relocation' },
]

function SourceRow({ row, last }) {
  const color = getTagPalette(row.tag).activeBg
  return (
    <li className="grid grid-cols-[4.25rem_1.5rem_minmax(0,1fr)]">
      <span className="pt-3 text-right font-serif text-2xl font-semibold leading-none tabular-nums text-text-strong">{row.year}</span>
      <span className="relative" aria-hidden="true">
        <span className={`absolute left-1/2 top-0 w-0.5 -translate-x-1/2 bg-gray-300 ${last ? 'h-6' : 'h-full'}`} />
        <span className="absolute left-1/2 top-4 h-3.5 w-3.5 -translate-x-1/2 rounded-full ring-2 ring-canvas" style={{ backgroundColor: color }} />
      </span>
      <div className="mb-3 ml-1.5 overflow-hidden rounded-xl border border-gray-200 bg-surface">
        <div className="px-4 pb-3 pt-2.5">
          <p className="flex items-center justify-between gap-3">
            <span className="font-display text-[15px] font-bold text-text-strong">{row.title}</span>
            {row.approx && <span className="shrink-0 rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-semibold text-orange-800 dark:bg-orange-500/15 dark:text-orange-300">Approximate</span>}
          </p>
          <p className="mt-0.5 flex items-center gap-3 text-xs text-secondary">
            {row.place && <span className="inline-flex items-center gap-1"><MapPin size={12} className="text-text-muted" aria-hidden="true" />{row.place}</span>}
            <span className="inline-flex items-center gap-1.5 capitalize">
              <span className="size-2 rounded-[2px]" style={{ backgroundColor: color }} aria-hidden="true" />{row.tag}
            </span>
          </p>
        </div>
        <p className="border-t border-gray-100 bg-surface-raised px-4 py-2 font-serif text-sm italic text-text-default">
          {row.before}<mark className="rounded-[3px] bg-orange-100 px-0.5 text-orange-900 dark:bg-orange-500/20 dark:text-orange-200">{row.date}</mark>{row.after}
        </p>
      </div>
    </li>
  )
}

export default function LandingHero({ onActivate }) {
  return (
    <section className="w-full border-b border-gray-200">
      <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-6 pb-14 pt-12 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-10">
        <div>
          <h1 className="font-serif text-[2.75rem] font-semibold leading-[1.05] tracking-tight text-text-strong sm:text-[3.5rem]">
            Paste your story.<br />See it unfold.
          </h1>
          <p className="mt-4 max-w-lg text-lg leading-relaxed text-text-default">
            Drop in a biography, a journal or your notes. Claude finds the dates, people and places and lays them out as a timeline you can edit.
          </p>
          <div id="landing-import" className="mt-7 flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-surface pt-1.5 shadow-[0_8px_30px_-12px_rgba(60,45,20,0.25)]">
            <InlineImportPanel autoFocus={false} onDone={onActivate} />
          </div>
          <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-text-default">
            {['Free', 'No sign-up', 'Saved in your browser'].map((t) => (
              <span key={t} className="inline-flex items-center gap-1.5"><Check size={14} className="text-success" aria-hidden="true" />{t}</span>
            ))}
          </p>
        </div>
        <ol aria-label="Example: four sentences turned into a timeline">
          {ROWS.map((row, i) => <SourceRow key={row.year} row={row} last={i === ROWS.length - 1} />)}
        </ol>
      </div>
    </section>
  )
}
