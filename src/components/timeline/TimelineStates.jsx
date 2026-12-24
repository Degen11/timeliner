import { useState } from 'react'
import { CalendarPlus, FolderOpen, Plus, Type } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import EmptyState from '@/components/shared/EmptyState'
import ErrorState from '@/components/shared/ErrorState'
import useConfirmAction from '@/hooks/useConfirmAction'
import useTimelineStore from '@/store/useTimelineStore'
import { pluralize } from '@/utils/ui'

const PICK_MAX = 5

/** A timeline without events, or (after deleting the open one) no timeline picked. */
export function EmptyTimeline({ onAddEvent, onImportText }) {
  const activeTimelineId = useTimelineStore((s) => s.activeTimelineId)
  const timelines = useTimelineStore((s) => s.timelines)
  const loadTimeline = useTimelineStore((s) => s.loadTimeline)

  if (!activeTimelineId) {
    return (
      <EmptyState icon={FolderOpen} title="Pick a timeline" description="No timeline is open. Choose one of yours, or start a new one from text.">
        <div className="flex w-72 max-w-full flex-col gap-2">
          {timelines.slice(0, PICK_MAX).map((t) => (
            <Button key={t.id} variant="secondary" onClick={() => loadTimeline(t.id)} className="h-11 w-full justify-between">
              <span className="truncate">{t.name}</span>
              <span className="shrink-0 text-xs font-normal text-text-muted">{pluralize(t.events.length, 'event')}</span>
            </Button>
          ))}
          <Button onClick={onImportText} className="h-11 w-full">
            <Type size={16} aria-hidden="true" />
            Import text
          </Button>
        </div>
      </EmptyState>
    )
  }
  return (
    <EmptyState
      icon={CalendarPlus}
      title="No events yet"
      description="Add the first one yourself, or import some text and Timeliner finds the dates in it."
    >
      <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:gap-3">
        <Button onClick={onAddEvent} className="w-full sm:w-auto">
          <Plus size={16} aria-hidden="true" />
          Add event
        </Button>
        <Button variant="secondary" onClick={onImportText} className="w-full sm:w-auto">
          <Type size={16} aria-hidden="true" />
          Import text
        </Button>
      </div>
    </EmptyState>
  )
}

/** The browser couldn't read what's saved. Nothing is lost yet, so say so and don't write over it. */
export function LoadError() {
  const hydrateLocalData = useTimelineStore((s) => s.hydrateLocalData)
  const hydratePhotos = useTimelineStore((s) => s.hydratePhotos)
  const startWithoutSaved = useTimelineStore((s) => s.startWithoutSaved)
  const [busy, setBusy] = useState(false)
  const startFresh = useConfirmAction(startWithoutSaved)

  const retry = async () => {
    setBusy(true)
    await hydrateLocalData()
    setBusy(false)
    if (!useTimelineStore.getState()._loadError) hydratePhotos()
  }

  return (
    <ErrorState
      title="Your timelines didn’t open"
      description="Your browser couldn’t read what’s saved on this device. This often clears up after a reload, or after closing other Timeliner tabs. Nothing has been deleted."
      onRetry={retry}
      busy={busy}
    >
      <Button variant="secondary" onClick={() => window.location.reload()}>Reload page</Button>
      <Button variant="ghost" onClick={startFresh.isArmed ? startFresh.confirm : startFresh.arm}>
        {startFresh.isArmed ? 'This replaces them. Tap again' : 'Start without them'}
      </Button>
    </ErrorState>
  )
}
