import { useState } from 'react'
import { X, GitMerge, Check } from 'lucide-react'
import AnimatedModal from '@/components/shared/AnimatedModal'
import { Button } from '@/components/ui/Button'
import EmptyState from '@/components/shared/EmptyState'
import { findDuplicatesWithin } from '@/utils/dedupeHelpers'
import { formatEventDate, safeDateCompare } from '@/utils/dateUtils'
import { getTagPalette } from '@/utils/constants'
import { pluralize } from '@/utils/ui'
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

const ONLY_HERE = 'font-semibold text-text-strong underline decoration-highlight decoration-2 underline-offset-[3px]'

// One side of the pair. Picking it keeps its title; what only this side has
// is marked, since that's what the merge brings over.
function PairOption({ event, other, name, checked, onPick }) {
  const isNew = (field, v) => !(other[field] || []).includes(v)
  return (
    <label className="relative flex min-w-0 flex-col gap-2 p-4 cursor-pointer transition-colors duration-150 hover:bg-surface-raised">
      <span className="flex items-start gap-2.5">
        <input type="radio" name={name} checked={checked} onChange={onPick} className="peer sr-only" />
        <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border peer-focus-visible:ring-2 peer-focus-visible:ring-focus-ring ${checked ? 'border-text-strong bg-text-strong' : 'border-gray-300'}`} aria-hidden="true">
          {checked && <span className="h-1.5 w-1.5 rounded-full bg-surface" />}
        </span>
        <span className="text-sm font-semibold leading-snug text-text-strong">{event.title || 'Untitled'}</span>
      </span>
      <span className="flex flex-col gap-2 pl-[26px]">
        <span className="font-serif text-[13px] tabular-nums text-text-default">{formatEventDate(event) || 'No date'}</span>
        {event.description && <span className="line-clamp-4 text-[13px] leading-relaxed text-text-default">{event.description}</span>}
        {event.people?.length > 0 && (
          <span className="text-xs leading-relaxed text-text-muted">
            {event.people.map((p, i) => (
              <span key={p}>
                <span className={isNew('people', p) ? ONLY_HERE : ''}>{p}</span>
                {i < event.people.length - 1 && ', '}
              </span>
            ))}
          </span>
        )}
        {event.tags?.length > 0 && (
          <span className="flex flex-wrap gap-x-3 gap-y-1">
            {event.tags.map((t) => (
              <span key={t} className="inline-flex items-center gap-1.5 text-xs capitalize text-text-default">
                <span className="size-2 rounded-[2px]" style={{ backgroundColor: getTagPalette(t).activeBg }} aria-hidden="true" />
                <span className={isNew('tags', t) ? ONLY_HERE : ''}>{t}</span>
              </span>
            ))}
          </span>
        )}
      </span>
    </label>
  )
}

const union = (a, b, field) => [...new Set([...(a[field] || []), ...(b[field] || [])])]

function DuplicatePair({ a, b, onMerge, onKeepBoth }) {
  const [targetId, setTargetId] = useState(() => pickTarget(a, b).id)
  const target = targetId === a.id ? a : b
  const source = target === a ? b : a
  const name = pairKey(a, b)
  const people = union(a, b, 'people').length
  const tags = union(a, b, 'tags').length
  const parts = [
    people > 0 && pluralize(people, 'person', 'people'),
    tags > 0 && pluralize(tags, 'tag'),
    a.description && b.description && a.description !== b.description && 'both descriptions',
  ].filter(Boolean)
  return (
    <fieldset className="overflow-hidden rounded-xl border border-gray-200 bg-surface">
      <legend className="sr-only">Which title to keep</legend>
      <div className="grid grid-cols-1 divide-y divide-gray-200 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
        <PairOption event={a} other={b} name={name} checked={target === a} onPick={() => setTargetId(a.id)} />
        <PairOption event={b} other={a} name={name} checked={target === b} onPick={() => setTargetId(b.id)} />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-gray-200 bg-surface-raised px-4 py-3">
        <div className="min-w-0 flex-1 space-y-0.5" aria-live="polite">
          <p className="text-xs text-text-muted">After merging</p>
          <p className="text-[13px] font-semibold text-text-strong">{target.title || 'Untitled'}</p>
          {parts.length > 0 && <p className="text-xs text-text-default">{parts.join(', ')}</p>}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => onKeepBoth(a, b)}>Keep both</Button>
          <Button size="sm" onClick={() => onMerge(source, target)}>
            <GitMerge size={14} />
            Merge
          </Button>
        </div>
      </div>
    </fieldset>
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

  const handleMerge = (source, target) => mergeEvents(source.id, target.id)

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
      className="bg-surface rounded-xl shadow-2xl max-w-2xl w-full sm:mx-4 max-h-[85vh] flex flex-col overflow-hidden modal-surface"
    >
      <div className="flex shrink-0 items-start justify-between gap-4 px-5 sm:px-6 pt-4 sm:pt-5 pb-4">
        <div className="min-w-0 space-y-1">
          <h2 className="font-serif text-2xl font-semibold text-text-strong">Find duplicates</h2>
          {pairs.length > 0 && (
            <p className="text-[13px] text-text-default">
              {pairs.length} possible duplicate{pairs.length !== 1 ? 's' : ''}. Pick the title to keep. People, tags, photos and notes from both stay.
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
          {pairs.map(({ a, b }) => (
            <DuplicatePair key={pairKey(a, b)} a={a} b={b} onMerge={handleMerge} onKeepBoth={handleKeepBoth} />
          ))}
        </div>
      )}
    </AnimatedModal>
  )
}
