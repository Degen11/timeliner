import { useState } from 'react'
import { X, GitMerge, Check } from 'lucide-react'
import AnimatedModal from '@/components/shared/AnimatedModal'
import { Button } from '@/components/ui/Button'
import EmptyState from '@/components/shared/EmptyState'
import { findDuplicatesWithin } from '@/utils/dedupeHelpers'
import { formatEventDate, safeDateCompare } from '@/utils/dateUtils'
import { getTagPalette } from '@/utils/constants'
import useTimelineStore from '@/store/useTimelineStore'

/** Stable key for an unordered pair, independent of scan order. */
function pairKey(a, b) {
  return [a.id, b.id].sort().join('::')
}

/**
 * Choose which event survives the merge as the base ("target"). Prefer the one
 * with the richer description; break ties by the earlier start date. mergeEvents
 * still unions people/tags/photos and joins descriptions either way — this just
 * decides whose title/id is kept.
 */
function pickTarget(a, b) {
  const da = (a.description || '').length
  const db = (b.description || '').length
  if (da !== db) return da > db ? a : b
  if (a.dateStart && b.dateStart) return safeDateCompare(a.dateStart, b.dateStart) <= 0 ? a : b
  return a
}

function EventSummary({ event, isTarget }) {
  return (
    <div className="min-w-0 space-y-1">
      <div className="flex items-baseline justify-between gap-3">
        <p className="truncate text-sm font-semibold text-text-strong">{event.title || 'Untitled'}</p>
        <span className="shrink-0 font-serif text-[13px] tabular-nums text-text-default">{formatEventDate(event) || 'No date'}</span>
      </div>
      {event.description && (
        <p className="line-clamp-2 text-[13px] leading-relaxed text-text-default">{event.description}</p>
      )}
      {event.people?.length > 0 && <p className="text-xs text-text-muted">{event.people.join(', ')}</p>}
      {(event.tags?.length > 0 || isTarget) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5">
          {event.tags?.map((t) => (
            <span key={t} className="inline-flex items-center gap-1.5 text-xs capitalize text-text-default">
              <span className="size-2 rounded-[2px]" style={{ backgroundColor: getTagPalette(t).activeBg }} aria-hidden="true" />
              {t}
            </span>
          ))}
          {isTarget && <span className="ml-auto text-xs font-medium text-text-default">Keeps this title</span>}
        </div>
      )}
    </div>
  )
}

export default function DuplicatesModal({ open, onClose, events }) {
  // Session-only: pairs the user chose to keep both of. Keyed so they stay
  // dismissed across the re-scan that follows each merge.
  const [dismissed, setDismissed] = useState(() => new Set())
  const mergeEvents = useTimelineStore((s) => s.mergeEvents)

  // Re-scan whenever events change (a merge deletes one event, so its pairs
  // vanish automatically). Only compute while open.
  const allPairs = open ? findDuplicatesWithin(events) : []
  const pairs = allPairs.filter((p) => !dismissed.has(pairKey(p.a, p.b)))

  const handleClose = () => {
    setDismissed(new Set())
    onClose()
  }

  const handleMerge = (a, b) => {
    const target = pickTarget(a, b)
    const source = target === a ? b : a
    mergeEvents(source.id, target.id)
  }

  const handleKeepBoth = (a, b) => {
    setDismissed((prev) => {
      const next = new Set(prev)
      next.add(pairKey(a, b))
      return next
    })
  }

  return (
    <AnimatedModal
      label="Find duplicate events"
      open={open}
      onClose={handleClose}
      className="bg-surface rounded-xl shadow-2xl max-w-xl w-full mx-4 max-h-[85vh] flex flex-col overflow-hidden modal-surface"
    >
      <div className="flex shrink-0 items-start justify-between gap-4 px-5 sm:px-6 pt-4 sm:pt-5 pb-4">
        <div className="min-w-0 space-y-1">
          <h2 className="font-serif text-2xl font-semibold text-text-strong">Find duplicates</h2>
          {pairs.length > 0 && (
            <p className="text-[13px] text-text-default">
              {pairs.length} possible duplicate{pairs.length !== 1 ? 's' : ''}. Merging keeps everyone, every tag and every photo.
            </p>
          )}
        </div>
        <Button variant="ghost" size="icon" onClick={handleClose} aria-label="Close" className="-mr-2">
          <X size={16} />
        </Button>
      </div>

      {pairs.length === 0 ? (
        <div className="px-5 py-8">
          <EmptyState
            icon={Check}
            title="No duplicates found"
            description="Every event looks distinct. Merging combines two events into one, keeping all people, tags, and photos."
          />
        </div>
      ) : (
        <div className="px-5 sm:px-6 pb-6 overflow-y-auto app-scroll flex-1 min-h-0 space-y-3">
          {pairs.map(({ a, b }) => {
            const target = pickTarget(a, b)
            return (
              <div
                key={pairKey(a, b)}
                className="rounded-xl border border-gray-200 bg-surface overflow-hidden"
              >
                <div className="space-y-3 p-4">
                  <EventSummary event={a} isTarget={target === a} />
                  <div className="border-t border-gray-100" />
                  <EventSummary event={b} isTarget={target === b} />
                </div>
                <div className="flex items-center justify-end gap-2 border-t border-gray-200 bg-surface-raised px-4 py-2.5">
                  <Button variant="secondary" size="sm" onClick={() => handleKeepBoth(a, b)}>
                    Keep both
                  </Button>
                  <Button size="sm" onClick={() => handleMerge(a, b)}>
                    <GitMerge size={14} />
                    Merge
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </AnimatedModal>
  )
}
