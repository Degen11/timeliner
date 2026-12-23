import { useDeferredValue, useId, useRef, useState } from 'react'
import useTimelineStore from '@/store/useTimelineStore'
import PhotoUpload from '@/components/input/PhotoUpload'
import { FILE_ACCEPT } from '@/hooks/useFileImport'
import { IMPORT_DATE_CHIPS_MAX, MAX_TEXT_LENGTH, SAMPLE_TEXTS } from '@/utils/constants'
import { findDateMentions } from '@/utils/sourceText'
import { pluralize } from '@/utils/ui'
import { MAIN_BUTTON, PANEL_TITLE, SPLIT } from './styles'

const SAMPLE_DOTS = ['#1f8ea3', '#d64f6c', '#4673d1']

const FILE_KINDS = [
  { ext: 'CSV', name: 'Spreadsheet', hint: 'With title and date columns', color: '#3f9a52' },
  { ext: 'ICS', name: 'Calendar', hint: 'From Google, Apple or Outlook', color: '#d9a514' },
  { ext: 'MD', name: 'Notes', hint: 'Markdown with dated headings or lists', color: '#9055b5' },
  { ext: 'JSON', name: 'Timeliner backup', hint: 'One you exported earlier', color: '#f97316' },
]

function Destination({ name, value, onChange }) {
  const id = useId()
  return (
    <fieldset className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
      <legend className="float-left mr-3 text-[15px] font-semibold text-text-strong">Add to</legend>
      <div className="inline-flex max-w-full min-w-0 rounded-xl bg-sky-chip p-1">
        {[['current', name], ['new', 'New timeline']].map(([v, label]) => (
          <label key={v} className="relative min-w-0">
            <input
              type="radio"
              name={id}
              value={v}
              checked={value === v}
              onChange={() => onChange(v)}
              className="peer sr-only"
            />
            <span className="flex h-11 md:h-9 items-center rounded-[9px] px-3 text-[15px] text-text-default cursor-pointer transition-colors duration-150 peer-checked:bg-surface peer-checked:font-semibold peer-checked:text-text-strong peer-checked:shadow-sm peer-focus-visible:ring-2 peer-focus-visible:ring-focus-ring">
              <span className="max-w-[9.5rem] truncate">{label}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function Samples({ onPick }) {
  return (
    <>
      <h2 className={PANEL_TITLE}>Or try one of these</h2>
      <div className="flex flex-col gap-2.5">
        {SAMPLE_TEXTS.map(({ label, text }, i) => (
          <button
            key={label}
            type="button"
            onClick={() => onPick(text)}
            className="rounded-[14px] border border-gray-300 bg-surface px-4 py-3.5 text-left transition-colors duration-200 hover:border-highlight cursor-pointer"
          >
            <span className="flex items-center gap-2.5 text-lg font-bold text-text-strong">
              <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full" style={{ background: SAMPLE_DOTS[i] }} />
              {label}
            </span>
            <span className="mt-0.5 line-clamp-2 text-base leading-snug text-text-default">{text}</span>
          </button>
        ))}
      </div>
    </>
  )
}

function SpottedDates({ text }) {
  const dates = findDateMentions(text)
  const more = dates.length - IMPORT_DATE_CHIPS_MAX
  return (
    <>
      <h2 className={PANEL_TITLE}>{dates.length ? `${pluralize(dates.length, 'date')} spotted` : 'No dates yet'}</h2>
      {dates.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {dates.slice(0, IMPORT_DATE_CHIPS_MAX).map((d) => (
            <span
              key={d.index}
              className={`rounded-[9px] px-3 py-1 font-semibold text-text-strong ${d.vague ? 'bg-vague' : 'bg-mark'}`}
            >
              {d.text}
            </span>
          ))}
          {more > 0 && <span className="px-1 py-1 font-semibold text-text-default">and {more} more</span>}
        </div>
      )}
      <p className="text-pretty text-text-default">
        {!dates.length
          ? 'Keep going. Something like “in 1952” or “spring of 1946” is all it takes.'
          : dates.some((d) => d.vague)
            ? 'Vague dates are fine. The pink ones may need a quick look from you.'
            : 'Next, Timeliner looks for the people and places that go with them.'}
      </p>
    </>
  )
}

function FileDrop({ onFile, error, busy }) {
  const inputRef = useRef(null)
  const [over, setOver] = useState(false)
  return (
    <div
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        onFile(e.dataTransfer.files?.[0])
      }}
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      className={`mx-4 mb-4 mt-3 flex flex-1 flex-col items-center justify-center gap-3.5 rounded-[14px] border-2 border-dashed px-6 py-8 text-center transition-colors sm:mx-5 sm:mb-5 ${
        over ? 'border-highlight bg-peach' : 'border-sky-line bg-surface-raised'
      }`}
    >
      <svg width="86" height="70" viewBox="0 0 86 70" aria-hidden="true" className="text-text-strong">
        <path d="M20 4h32l14 14v48H20z" fill="var(--color-surface)" stroke="currentColor" strokeWidth="3" />
        <path d="M52 4v14h14M32 18v40" fill="none" stroke="currentColor" strokeWidth="3" />
        <circle cx="32" cy="28" r="5" fill="#f97316" />
        <circle cx="32" cy="46" r="5" fill="#1f8ea3" />
        <path d="M42 28h14M42 46h14" stroke="currentColor" strokeWidth="4" />
      </svg>
      <strong className="hidden font-display text-[38px] font-medium leading-none text-text-strong [@media(hover:hover)]:block">
        Drop a file here
      </strong>
      <button type="button" onClick={() => inputRef.current?.click()} disabled={busy} className={MAIN_BUTTON}>
        {busy ? 'Opening…' : 'Choose a file'}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={FILE_ACCEPT}
        aria-label="File to import"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          onFile(file)
        }}
      />
      <span className="text-text-default">It opens right on this device.</span>
      {error && (
        <p role="alert" className="font-semibold text-error">
          {error}
        </p>
      )}
    </div>
  )
}

/** First step: paste text or choose a file. */
export default function PasteStage({
  tab,
  onTab,
  photos,
  onPhotosChange,
  destination,
  onDestination,
  destinationName,
  error,
  onClearError,
  onSubmit,
  onFile,
  fileError,
  fileBusy,
}) {
  const uid = useId()
  const textRef = useRef(null)
  const text = useTimelineStore((s) => s.draftText)
  const setText = useTimelineStore((s) => s.setDraftText)
  const settledText = useDeferredValue(text)
  const [showPhotos, setShowPhotos] = useState(false)
  const isText = tab === 'paste'
  const words = text.trim() ? text.trim().split(/\s+/).length : 0
  const tooLong = text.length > MAX_TEXT_LENGTH
  const problem = error || (tooLong
    ? `That’s ${text.length.toLocaleString()} characters. Timeliner can take ${MAX_TEXT_LENGTH.toLocaleString()} at a time.`
    : null)

  const change = (value) => {
    setText(value)
    onClearError()
  }

  return (
    <form
      noValidate
      className={`rise-in ${SPLIT} md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] md:grid-rows-[1fr_auto]`}
      onSubmit={(e) => {
        e.preventDefault()
        if (isText && !tooLong) onSubmit()
        if (!words || tooLong) textRef.current?.focus()
      }}
    >
      <div className="flex min-w-0 flex-col md:row-span-2">
        <div role="tablist" aria-label="Where it comes from" className="flex gap-1.5 px-4 pt-4 sm:px-5">
          {[['paste', 'Paste text'], ['file', 'Upload a file']].map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`${uid}-tab-${id}`}
              aria-selected={tab === id}
              aria-controls={`${uid}-panel`}
              onClick={() => onTab(id)}
              className={`min-h-11 rounded-xl px-4 font-semibold text-text-strong transition-colors duration-150 cursor-pointer ${
                tab === id ? 'bg-mark' : 'hover:bg-sky-chip'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div role="tabpanel" id={`${uid}-panel`} aria-labelledby={`${uid}-tab-${tab}`} className="flex flex-1 flex-col">
          {isText ? (
            <>
              <label htmlFor={`${uid}-text`} className="sr-only">Text to turn into a timeline</label>
              <textarea
                ref={textRef}
                id={`${uid}-text`}
                data-autofocus
                value={text}
                onChange={(e) => change(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault()
                    e.currentTarget.form.requestSubmit()
                  }
                }}
                placeholder="A biography, a journal, family history, meeting notes. Messy is fine."
                aria-describedby={`${uid}-meta`}
                aria-invalid={Boolean(problem)}
                className={`mx-4 mt-3 min-h-[27dvh] flex-1 resize-none rounded-[14px] border-2 bg-surface px-4 py-3.5 text-[17px] leading-relaxed text-text-strong placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-highlight/25 sm:mx-5 md:min-h-[220px] md:text-[19px] ${
                  problem ? 'border-error' : 'border-sky-line focus:border-highlight'
                }`}
              />
              <div className="flex flex-wrap items-center gap-x-4 px-4 py-1.5 sm:px-5 md:py-2.5">
                <span id={`${uid}-meta`} className="mr-auto">
                  {problem ? (
                    <span role="alert" className="font-semibold text-error">{problem}</span>
                  ) : (
                    <span className="text-text-muted">
                      {words ? pluralize(words, 'word') : `Up to ${MAX_TEXT_LENGTH.toLocaleString()} characters`}
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => setShowPhotos((v) => !v)}
                  aria-expanded={showPhotos}
                  className="min-h-11 font-semibold text-text-strong underline underline-offset-[3px] cursor-pointer"
                >
                  {photos.length > 0 ? pluralize(photos.length, 'photo') : 'Add photos'}
                </button>
                {words > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      change('')
                      textRef.current?.focus()
                    }}
                    className="min-h-11 font-semibold text-text-strong underline underline-offset-[3px] cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              {showPhotos && (
                <div className="px-4 pb-4 sm:px-5">
                  <PhotoUpload photos={photos} onPhotosChange={onPhotosChange} />
                </div>
              )}
            </>
          ) : (
            <FileDrop onFile={onFile} error={fileError} busy={fileBusy} />
          )}
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-4 bg-surface-raised p-5 md:p-6">
        {!isText ? (
          <>
            <h2 className={PANEL_TITLE}>What you can upload</h2>
            <ul className="flex flex-col gap-2.5">
              {FILE_KINDS.map(({ ext, name, hint, color }) => (
                <li key={ext} className="grid grid-cols-[62px_minmax(0,1fr)] items-center gap-3 rounded-[14px] border border-gray-300 bg-surface px-4 py-3">
                  <span
                    className="rounded-[9px] py-2 text-center text-[15px] font-bold text-text-strong"
                    style={{ background: `color-mix(in srgb, ${color} 22%, var(--color-surface))` }}
                  >
                    {ext}
                  </span>
                  <span className="leading-snug">
                    <span className="block text-lg font-bold text-text-strong">{name}</span>
                    <span className="text-base text-text-default">{hint}</span>
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : words ? (
          <SpottedDates text={settledText} />
        ) : (
          <Samples onPick={change} />
        )}
      </div>

      {(isText || destinationName) && (
        <div className="sticky bottom-0 z-10 flex flex-col gap-3 bg-surface-raised px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-10px_18px_-14px_rgba(24,48,104,.45)] md:static md:px-6 md:pb-6 md:pt-0 md:shadow-none">
          {destinationName && <Destination name={destinationName} value={destination} onChange={onDestination} />}
          {isText && (
            <>
              <button type="submit" className={`${MAIN_BUTTON} w-full md:min-h-15 md:text-xl`}>Make my timeline</button>
              <span className="text-center text-[15px] text-text-default md:text-base">You check every event before it’s saved.</span>
            </>
          )}
        </div>
      )}
    </form>
  )
}
