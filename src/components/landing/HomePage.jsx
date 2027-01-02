import { startTransition, Suspense, useEffect, useState } from 'react'
import { CloudOff, Loader2, X } from 'lucide-react'
import useTimelineStore from '@/store/useTimelineStore'
import useDocumentMeta from '@/hooks/useDocumentMeta'
import useDelayed from '@/hooks/useDelayed'
import { IS_FIRST_VISIT } from '@/lib/dataService'
import { LAUNCH_ACTION, takeShared } from '@/lib/launch'
import ErrorBoundary from '@/components/shared/ErrorBoundary'
import EditorSkeleton from '@/components/timeline/EditorSkeleton'
import { BUSY_DELAY_MS } from '@/utils/constants'
import { lazyChunk } from '@/utils/lazyChunk'
import { isOffline } from '@/utils/request'
import Landing from './Landing'

const Editor = lazyChunk(() => import('@/components/timeline/TimelinePage'))

// Someone coming back goes straight to their timeline: fetch the editor along
// with everything else instead of after the first render
if (!IS_FIRST_VISIT) Editor.preload().catch(() => {})

const whenIdle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1))
const cancelIdle = window.cancelIdleCallback || clearTimeout

/** What happens after a tap on the landing page while the editor's code is still coming. */
function OpeningNote({ opening, failed, onRetry, onDismiss }) {
  const slow = useDelayed(opening, BUSY_DELAY_MS)
  if (!slow && !failed) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-50 flex justify-center px-4">
      {failed ? (
        <div role="alert" className="pointer-events-auto flex max-w-md items-center gap-3 rounded-2xl border border-gray-200 bg-surface py-2 pl-4 pr-2 text-sm text-text-strong shadow-lg">
          <CloudOff size={18} className="shrink-0 text-error" aria-hidden="true" />
          <span className="min-w-0">
            {isOffline() ? 'You’re offline. Reconnect to open the editor.' : 'The editor didn’t load. Check your connection.'}
          </span>
          <button type="button" onClick={onRetry} className="min-h-11 shrink-0 cursor-pointer rounded-xl bg-highlight px-4 font-semibold text-ink hover:bg-highlight-hover">
            Try again
          </button>
          <button type="button" onClick={onDismiss} aria-label="Dismiss" className="-ml-2 grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl text-text-muted hover:text-text-strong">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div role="status" className="flex items-center gap-2.5 rounded-full border border-gray-200 bg-surface px-5 py-3 text-sm font-semibold text-text-strong shadow-lg">
          <Loader2 size={16} className="animate-spin" aria-hidden="true" />
          Opening the editor…
        </div>
      )}
    </div>
  )
}

function LandingPage({ onOpen }) {
  useDocumentMeta()
  // The import tab that's waiting for the editor, and whether it failed to load
  const [wanted, setWanted] = useState(null)
  const [failed, setFailed] = useState(false)

  // The editor is most of the app's code. The landing page shows without it and
  // fetches it once the phone has nothing better to do, so it's there on tap.
  useEffect(() => {
    let idle
    const wait = () => {
      idle = whenIdle(() => Editor.preload().catch(() => {}))
    }
    if (document.readyState === 'complete') wait()
    else window.addEventListener('load', wait, { once: true })
    return () => {
      window.removeEventListener('load', wait)
      if (idle) cancelIdle(idle)
    }
  }, [])

  // The landing page stays put until the editor is here
  const start = async (tab) => {
    setWanted(tab)
    setFailed(false)
    try {
      await Editor.preload()
    } catch {
      setFailed(true)
      return
    }
    onOpen(tab)
  }

  return (
    <>
      <Landing onPaste={() => start('paste')} onUpload={() => start('file')} />
      <OpeningNote opening={Boolean(wanted) && !failed} failed={failed} onRetry={() => start(wanted)} onDismiss={() => { setFailed(false); setWanted(null) }} />
    </>
  )
}

// Opened from a home-screen shortcut or another app's share menu
function startingEditor() {
  if (LAUNCH_ACTION === 'shared') return 'shared'
  if (LAUNCH_ACTION === 'import') return 'paste'
  if (IS_FIRST_VISIT) return false
  return LAUNCH_ACTION === 'add' ? 'add' : 'timeline'
}

// One read per launch: taking what was shared also clears it
let sharedOnce = null

/** "/": the landing page for a first visit, the editor for everyone else. */
export default function HomePage() {
  // false until the editor is wanted, then what it opens with
  const [editor, setEditor] = useState(startingEditor)
  const [sharedFile, setSharedFile] = useState(null)
  const hasEvents = useTimelineStore((s) => s.events.length > 0)

  const receiving = editor === 'shared'
  useEffect(() => {
    if (!receiving) return
    let gone = false
    sharedOnce ??= takeShared()
    sharedOnce.then(({ text, file }) => {
      if (gone) return
      if (text) useTimelineStore.getState().setDraftText(text)
      setSharedFile(file)
      setEditor(file ? 'file' : 'paste')
    })
    return () => { gone = true }
  }, [receiving])

  if (receiving) return <EditorSkeleton />
  if (!editor && !hasEvents) {
    return <LandingPage onOpen={(tab) => startTransition(() => setEditor(tab))} />
  }
  return (
    <ErrorBoundary>
      <Suspense fallback={<EditorSkeleton />}>
        <Editor openImport={editor === 'paste' || editor === 'file' ? editor : false} openAdd={editor === 'add'} sharedFile={sharedFile} />
      </Suspense>
    </ErrorBoundary>
  )
}
