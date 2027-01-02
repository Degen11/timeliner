import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useHotkeys } from 'react-hotkeys-hook'
import { X } from 'lucide-react'
import useTimelineStore from '@/store/useTimelineStore'
import useFileImport from '@/hooks/useFileImport'
import useTextImport from '@/hooks/useTextImport'
import { LogoIcon } from '@/components/layout/Logo'
import { EASE_OUT, MOTION_DURATION, SAMPLE_TEXTS } from '@/utils/constants'
import useModalLayer from '@/hooks/useModalLayer'
import { suggestTimelineName } from '@/utils/sourceText'
import { pluralize } from '@/utils/ui'
import { readImages, unreadPhotosMessage } from '@/utils/readImages'
import PasteStage from './PasteStage'
import ReadingStage from './ReadingStage'
import CheckStage from './CheckStage'
import DoneStage from './DoneStage'
import OopsStage from './OopsStage'

// Names the app gives by itself, fine to replace with a better guess
const UNNAMED = /^(untitled timeline|new timeline|my timeline|timeline)$/i

const STEPS = ['Paste', 'Check', 'Done']

function headingFor({ stage, flagged, done }) {
  switch (stage) {
    case 'file':
      return ['Bring in a file', 'For files that already have dates in them.']
    case 'read':
      return ['Reading your text', 'Each event shows up as soon as it’s found.']
    case 'check':
      return [
        'Check what Timeliner found',
        flagged === 0
          ? 'Untick anything you don’t want.'
          : `Untick anything you don’t want. ${flagged === 1 ? 'One date needs' : `${flagged} dates need`} a closer look.`,
      ]
    case 'done':
      return [
        'Your timeline is ready',
        `${pluralize(done.added, 'event')}, saved in this browser.`,
      ]
    case 'none':
      return ['No dates in there', 'A timeline needs something to hang events on.']
    case 'failed':
      return ['That didn’t go through', 'Your text is still here. Nothing was lost.']
    default:
      return ['Paste anything with dates in it', 'Timeliner finds the dates, people and places. You decide what stays.']
  }
}

function Progress({ at }) {
  return (
    <ol aria-label="Progress" className="flex items-start">
      {STEPS.map((label, i) => (
        <li
          key={label}
          aria-current={i === at ? 'step' : undefined}
          className="relative w-15 text-center text-[15px] font-semibold leading-tight text-text-strong sm:w-24"
        >
          {i > 0 && (
            <span aria-hidden="true" className={`absolute -left-1/2 top-2 h-0.5 w-full ${i <= at ? 'bg-highlight' : 'bg-sky-line'}`} />
          )}
          <span
            aria-hidden="true"
            className={`relative z-1 mx-auto mb-1 block h-[18px] w-[18px] rounded-full ring-4 ring-sky transition-colors duration-300 ${
              i <= at ? 'bg-highlight' : 'bg-sky-line'
            }`}
          />
          {label}
        </li>
      ))}
    </ol>
  )
}

/**
 * Full-screen import: paste text or choose a file, check every event, name the
 * timeline. Nothing reaches the timeline before "Add N events" on the check
 * step. Stays mounted while closed, so closing it halfway through checking and
 * opening it again picks up where it was. `start` is the tab to open on;
 * `sharedFile` is a file another app shared, opened right away.
 */
export default function ImportFlow({ open, start = 'paste', sharedFile = null, onClose, timelineName, onRenameTimeline }) {
  const [stage, setStage] = useState(start)
  const [photos, setPhotos] = useState([])
  const [destination, setDestination] = useState('current')
  const [error, setError] = useState(null)
  const [fileError, setFileError] = useState(null)
  const [fileBusy, setFileBusy] = useState(false)
  const [fromFile, setFromFile] = useState(false)
  // Ids flipped by hand. Likely duplicates start unticked, so a flip on one of
  // those keeps it.
  const [flipped, setFlipped] = useState(() => new Set())
  const [dates, setDates] = useState({})
  const [adding, setAdding] = useState(false)
  // { events, text, added, skipped, isNew } once events are in the timeline
  const [done, setDone] = useState(null)
  const boxRef = useRef(null)
  const headingRef = useRef(null)

  const { found, start: readText, stop, load, reset, retryMissing } = useTextImport()
  const { readFile } = useFileImport()
  const text = useTimelineStore((s) => s.draftText)
  const setText = useTimelineStore((s) => s.setDraftText)
  const hasExisting = useTimelineStore((s) => s.events.length > 0)

  // Each opening starts on the tab that was asked for, unless found events are
  // still waiting to be checked
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open && stage !== 'check') {
      setStage(start)
      setDone(null)
      setError(null)
      setFileError(null)
      setDestination('current')
    }
  }

  // Read up front: the React Compiler tracks a path used inside a callback as
  // always present, and `found` is null until a read starts
  const duplicates = found?.duplicates
  const isIncluded = (id) => (duplicates?.[id] ? flipped.has(id) : !flipped.has(id))
  const flagged = (found?.events || []).filter((e) => e.flagged && isIncluded(e.id) && !dates[e.id]).length
  const isPaste = stage === 'paste' || stage === 'file'
  const [title, subtitle] = headingFor({ stage, flagged, done })

  const close = () => {
    stop()
    onClose()
  }
  const zIndex = useModalLayer(open, close)

  useEffect(() => {
    if (!open) return
    const trigger = document.activeElement
    const page = document.getElementById('root')
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    page?.setAttribute('inert', '')
    return () => {
      document.body.style.overflow = overflow
      page?.removeAttribute('inert')
      if (trigger instanceof HTMLElement && document.contains(trigger)) trigger.focus({ preventScroll: true })
    }
  }, [open])

  // Each step starts at the top with its heading focused, so it gets read out.
  // With a mouse and keyboard the paste step goes straight to the text box; on
  // a touch screen that would put the keyboard over the samples.
  useEffect(() => {
    if (!open) return
    if (boxRef.current) boxRef.current.scrollTop = 0
    const box = stage === 'paste' && !window.matchMedia('(pointer: coarse)').matches
      ? boxRef.current?.querySelector('[data-autofocus]')
      : null
    ;(box || headingRef.current)?.focus({ preventScroll: true })
  }, [open, stage])

  useHotkeys('esc', close, { enabled: open, enableOnFormTags: true })

  const beginCheck = () => {
    setFlipped(new Set())
    setDates({})
  }

  const compareWithTimeline = hasExisting && destination === 'current'

  const addPhotos = async () => {
    if (photos.length === 0) return
    const store = useTimelineStore.getState()
    // Under the names the events were matched to
    const files = photos.map((p) => (p.file.name === p.name ? p.file : new File([p.file], p.name, { type: p.file.type })))
    const { entries, failed } = await readImages(files)
    if (failed < photos.length) store.addToPhotoMap(entries)
    if (failed > 0) store.showToast(unreadPhotosMessage(failed), { variant: 'error' })
    return photos.length - failed
  }

  const submitText = async () => {
    if (!text.trim()) {
      if (photos.length > 0 && hasExisting) {
        const added = await addPhotos()
        if (added > 0) useTimelineStore.getState().showToast(`Added ${pluralize(added, 'photo')} to your library`, { variant: 'success' })
        setPhotos([])
        close()
        return
      }
      setError('Paste some text first. A few sentences with dates is enough.')
      return
    }
    setError(null)
    setFromFile(false)
    beginCheck()
    setStage('read')
    const result = await readText({ text, photoFilenames: photos.map((p) => p.name), compareWithTimeline })
    if (result.status === 'found') setStage('check')
    else if (result.status === 'stopped') setStage('paste')
    else {
      setError(result.message ?? null)
      setStage(result.status)
    }
  }

  const openFile = async (file) => {
    if (!file) return
    setFileError(null)
    setFileBusy(true)
    try {
      const events = await readFile(file)
      setFromFile(true)
      beginCheck()
      load(events, { compareWithTimeline })
      setStage('check')
    } catch (err) {
      setFileError(err.message)
    }
    setFileBusy(false)
  }

  // Once the saved events are in, so repeats are noticed
  const hydrating = useTimelineStore((s) => s._hydrating)
  const openedShared = useRef(false)
  const openShared = useEffectEvent(() => openFile(sharedFile))
  useEffect(() => {
    if (!sharedFile || hydrating || openedShared.current) return
    openedShared.current = true
    openShared()
  }, [sharedFile, hydrating])

  const goBack = () => {
    stop()
    reset()
    setError(null)
    setStage(fromFile ? 'file' : 'paste')
  }

  const addEvents = async () => {
    const chosen = (found?.events || [])
      .filter((e) => isIncluded(e.id))
      .map((e) => (dates[e.id] ? { ...e, ...dates[e.id], flagged: false, flagReason: null } : e))
    if (chosen.length === 0 || adding) return
    setAdding(true)
    try {
      await commitEvents(chosen)
    } catch (err) {
      console.error('[Timeliner] Adding imported events failed:', err)
      useTimelineStore.getState().showToast('Those events couldn’t be added. They’re still here, so try again.', { variant: 'error' })
    }
    setAdding(false)
  }

  const commitEvents = async (chosen) => {
    const isNew = !hasExisting || destination === 'new'
    const store = useTimelineStore.getState()
    if (hasExisting && isNew) await store.createNewTimeline(suggestTimelineName(chosen))
    if (isNew) {
      store.setEvents(chosen)
      if (!hasExisting && UNNAMED.test(timelineName)) onRenameTimeline?.(suggestTimelineName(chosen))
    } else {
      // Every one of these was ticked, likely duplicates included
      store.appendEvents(chosen, { keepDuplicates: true })
    }
    await addPhotos()
    setDone({ events: chosen, text: fromFile ? '' : text, added: chosen.length, isNew })
    if (!fromFile) setText('')
    setPhotos([])
    setStage('done')
    reset()
  }

  const rename = (name) => {
    const next = name.trim()
    if (next && next !== timelineName) onRenameTimeline?.(next)
  }

  const screen = (() => {
    if (stage === 'read' && found) return <ReadingStage text={text} found={found} onStop={stop} />
    if (stage === 'check' && found) {
      return (
        <CheckStage
          text={fromFile ? '' : text}
          found={found}
          isIncluded={isIncluded}
          dates={dates}
          onToggle={(id) =>
            setFlipped((prev) => {
              const next = new Set(prev)
              if (!next.delete(id)) next.add(id)
              return next
            })
          }
          onPickDate={(id, date) => setDates((d) => ({ ...d, [id]: date }))}
          onBack={goBack}
          backLabel={fromFile ? 'Pick another file' : 'Back to my text'}
          onAdd={addEvents}
          adding={adding}
          onRetryMissing={retryMissing}
        />
      )
    }
    if (stage === 'done' && done) {
      return (
        <DoneStage
          text={done.text}
          events={done.events}
          isNew={done.isNew}
          name={timelineName}
          onRename={rename}
          onOpen={close}
        />
      )
    }
    if (stage === 'none') {
      return (
        <OopsStage
          text={text}
          message="Add a year, a month or even “the summer of 1994” and try again. Rough dates are fine."
          mainLabel="Back to my text"
          onMain={goBack}
          sideLabel="Try a sample"
          onSide={() => {
            setText(SAMPLE_TEXTS[0].text)
            goBack()
          }}
        />
      )
    }
    if (stage === 'failed') {
      return (
        <OopsStage
          text={text}
          message={error}
          mainLabel="Try again"
          onMain={submitText}
          sideLabel="Back to my text"
          onSide={goBack}
        />
      )
    }
    return (
      <PasteStage
        tab={stage === 'file' ? 'file' : 'paste'}
        onTab={setStage}
        photos={photos}
        onPhotosChange={setPhotos}
        destination={destination}
        onDestination={setDestination}
        destinationName={hasExisting ? timelineName : null}
        error={error}
        onClearError={() => setError(null)}
        onSubmit={submitText}
        onFile={openFile}
        fileError={fileError}
        fileBusy={fileBusy}
      />
    )
  })()

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="import"
          ref={boxRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-title"
          className="fixed inset-0 overflow-y-auto overscroll-contain bg-sky text-[17px] leading-normal text-text-default"
          style={{ zIndex: zIndex ?? 1100 }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: MOTION_DURATION.NORMAL, ease: EASE_OUT }}
        >
          <div className="mx-auto flex min-h-full w-full max-w-[1320px] flex-col px-4 pt-[max(0.875rem,env(safe-area-inset-top))] sm:px-6 sm:pt-[max(1.125rem,env(safe-area-inset-top))]">
            <div className="flex items-center justify-between gap-2 sm:gap-4">
              <span className="flex items-center gap-2.5 text-[22px] font-bold tracking-tight text-text-strong">
                <LogoIcon size={34} />
                <span className="hidden sm:inline">timeliner</span>
              </span>
              <Progress at={stage === 'check' ? 1 : stage === 'done' ? 2 : 0} />
              <button
                type="button"
                onClick={close}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-sky-line bg-surface font-semibold text-text-strong cursor-pointer sm:px-4"
              >
                <X size={20} className="sm:hidden" aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">Close</span>
              </button>
            </div>
            <div className="mb-3.5 mt-4 flex flex-wrap items-end justify-between gap-x-12 gap-y-1.5 sm:mb-4">
              <h1
                id="import-title"
                ref={headingRef}
                tabIndex={-1}
                className="text-balance font-display text-[clamp(38px,5vw,72px)] font-medium leading-[.92] text-text-strong outline-none"
              >
                {title}
              </h1>
              <p className="max-w-[32em] text-pretty text-text-strong sm:text-lg">{subtitle}</p>
            </div>
            <div
              key={isPaste ? 'paste' : stage}
              className={`flex flex-1 flex-col ${stage === 'check' ? '' : 'pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-10'}`}
            >
              {screen}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  )
}
