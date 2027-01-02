import { Download, X } from 'lucide-react'
import AnimatedModal from '@/components/shared/AnimatedModal'
import { Button } from '@/components/ui/Button'
import useTimelineStore from '@/store/useTimelineStore'
import { isIOS } from '@/utils/platform'
import { pluralize } from '@/utils/ui'

const IOS_STEPS = [
  'Open your browser’s Share menu. In newer versions of Safari it’s behind the ••• button.',
  'Scroll down and choose “Add to Home Screen”.',
  'Tap Add, then open Timeliner from your home screen.',
]
const OTHER_STEPS = [
  'Open your browser’s menu.',
  'Choose “Install app” or “Add to Home screen”.',
  'Open Timeliner from your home screen. Your timelines are already there.',
]

// An iPhone gives the home screen app storage of its own, so what was made in
// the browser doesn't show up there
function BringTimelines() {
  const timelines = useTimelineStore((s) => s.timelines)
  const activeTimelineId = useTimelineStore((s) => s.activeTimelineId)
  const events = useTimelineStore((s) => s.events)
  const showToast = useTimelineStore((s) => s.showToast)
  // The open timeline's latest edits are in `events`, not in its saved copy
  const filled = timelines
    .map((t) => (t.id === activeTimelineId ? { ...t, events } : t))
    .filter((t) => t.events.length > 0)
  if (filled.length === 0) return null

  const backUp = async (timeline) => {
    try {
      const { exportJSON } = await import('@/utils/exportHelpers')
      await exportJSON(timeline.events, timeline.name)
    } catch {
      showToast('The backup couldn’t be saved. Check your connection and try again.', { variant: 'error' })
    }
  }

  return (
    <section aria-labelledby="install-bring" className="space-y-3 rounded-2xl border border-gray-200 p-4">
      <div className="space-y-1">
        <h3 id="install-bring" className="text-[15px] font-semibold text-text-strong">Bring your timelines along</h3>
        <p className="text-sm text-text-default">
          The app starts empty, because it can’t see what’s saved in your browser. Save a backup to Files now, then choose
          it in the app. Photos aren’t included.
        </p>
      </div>
      <ul className="space-y-2">
        {filled.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              onClick={() => backUp(t)}
              className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-[10px] border border-gray-200 px-3 text-left active:bg-surface-raised"
            >
              <Download size={16} className="shrink-0 text-text-default" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-text-strong">{t.name}</span>
              <span className="shrink-0 text-xs text-text-muted">{pluralize(t.events.length, 'event')}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** How to put Timeliner on the home screen, where the browser has no install dialog to open. */
export default function InstallSheet({ open, onClose }) {
  const ios = isIOS()
  return (
    <AnimatedModal
      label="Add to home screen"
      open={open}
      onClose={onClose}
      className="bg-surface sm:rounded-2xl shadow-2xl max-w-md w-full sm:mx-4 max-h-[92dvh] flex flex-col overflow-hidden modal-surface"
    >
      <div className="flex shrink-0 items-start justify-between gap-4 px-5 pb-3 pt-4">
        <div className="space-y-1">
          <h2 className="font-display text-3xl font-medium text-text-strong">Add to home screen</h2>
          <p className="text-sm text-text-default">Timeliner opens full screen, like any other app, and works offline.</p>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close" className="-mr-2">
          <X size={16} />
        </Button>
      </div>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 pb-6 app-scroll">
        <ol className="space-y-3">
          {(ios ? IOS_STEPS : OTHER_STEPS).map((step, i) => (
            <li key={step} className="flex gap-3 text-[15px] leading-snug text-text-strong">
              <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-highlight text-xs font-bold text-ink">{i + 1}</span>
              {step}
            </li>
          ))}
        </ol>
        {open && ios && <BringTimelines />}
      </div>
    </AnimatedModal>
  )
}
