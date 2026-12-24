import { lazy, startTransition, Suspense, useEffect, useState } from 'react'
import useTimelineStore from '@/store/useTimelineStore'
import useDocumentMeta from '@/hooks/useDocumentMeta'
import { IS_FIRST_VISIT } from '@/lib/dataService'
import Landing from './Landing'
import EditorSkeleton from '@/components/shared/EditorSkeleton'

// lazy() holds its first render back for about 300 ms even when the code is
// already here, so an editor that finished loading is used directly
let LoadedEditor = null
const loadEditor = () =>
  import('@/components/timeline/TimelinePage').then((module) => {
    LoadedEditor = module.default
    return module
  })
const LazyEditor = lazy(loadEditor)

// Someone coming back goes straight to their timeline: fetch the editor along
// with everything else instead of after the first render
if (!IS_FIRST_VISIT) loadEditor().catch(() => {})

const whenIdle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1))
const cancelIdle = window.cancelIdleCallback || clearTimeout

function LandingPage({ onStart }) {
  useDocumentMeta()

  // The editor is most of the app's code. The landing page shows without it and
  // fetches it once the phone has nothing better to do, so it's there on tap.
  useEffect(() => {
    let idle
    const wait = () => {
      idle = whenIdle(() => loadEditor().catch(() => {}))
    }
    if (document.readyState === 'complete') wait()
    else window.addEventListener('load', wait, { once: true })
    return () => {
      window.removeEventListener('load', wait)
      if (idle) cancelIdle(idle)
    }
  }, [])

  return <Landing onPaste={() => onStart('paste')} onUpload={() => onStart('file')} />
}

/** "/": the landing page for a first visit, the editor for everyone else. */
export default function HomePage() {
  // false until the editor is wanted, then what it opens with
  const [editor, setEditor] = useState(IS_FIRST_VISIT ? false : 'timeline')
  const [Editor, setEditorComponent] = useState(() => LoadedEditor || LazyEditor)
  const hasEvents = useTimelineStore((s) => s.events.length > 0)

  if (!editor && !hasEvents) {
    // As a transition the landing page stays put if the editor is still loading
    return <LandingPage onStart={(tab) =>
          startTransition(() => {
            if (LoadedEditor) setEditorComponent(() => LoadedEditor)
            setEditor(tab)
          })
        } />
  }
  return (
    <Suspense fallback={<div className="min-h-dvh px-3 sm:px-6 py-8" aria-hidden="true"><EditorSkeleton /></div>}>
      <Editor openImport={editor === 'paste' || editor === 'file' ? editor : false} />
    </Suspense>
  )
}
