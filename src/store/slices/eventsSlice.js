import { safeDateCompare, shiftISODate, formatEventDate } from '@/utils/dateUtils'
import { findNearDuplicates } from '@/utils/dedupeHelpers'
import { generateId } from '@/utils/constants'
import {
  removeEventRemote,
} from '@/lib/dataService'

import { UNDO_WINDOW_MS, TOAST_DURATION } from '@/utils/constants'
import { pluralize } from '@/utils/ui'
import { haptic } from '@/utils/haptics'

// Event fields are JSON-shaped (strings, arrays, small objects), and the edit
// form rebuilds arrays, so compare by value rather than by reference
const sameValue = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b)

// ─── Constants ───────────────────────────────────────────

const MAX_HISTORY = 50
const PENDING_DELETES_KEY = 'timeliner_pending_deletes'

// ─── Pending delete persistence ─────────────────────────
// When a user deletes an event, remote deletion is deferred to allow undo.
// If the app crashes during that window, the remote delete never fires and the
// event reappears on next sync. This queue persists pending deletes to localStorage
// so they can be retried on startup.

function updatePendingDeletes(fn) {
  try {
    const raw = localStorage.getItem(PENDING_DELETES_KEY)
    const pending = fn(raw ? JSON.parse(raw) : [])
    if (pending?.length > 0) {
      localStorage.setItem(PENDING_DELETES_KEY, JSON.stringify(pending))
    } else {
      localStorage.removeItem(PENDING_DELETES_KEY)
    }
  } catch { /* localStorage unavailable — non-critical */ }
}

function addPendingDeletes(timelineId, eventIds) {
  const ts = Date.now()
  updatePendingDeletes((pending) => [
    ...pending,
    ...eventIds.map((eventId) => ({ timelineId, eventId, ts })),
  ])
}

function removePendingDeletes(eventIds) {
  const idSet = new Set(eventIds)
  updatePendingDeletes((pending) => pending.filter((d) => !idSet.has(d.eventId)))
}

/** Events that are back on the timeline (undo, redo) must not be deleted later. */
function keepRestored(timelineId, events) {
  try {
    if (!localStorage.getItem(PENDING_DELETES_KEY)) return
  } catch {
    return
  }
  const liveIds = new Set(events.map((e) => e.id))
  updatePendingDeletes((pending) => pending.filter((d) => d.timelineId !== timelineId || !liveIds.has(d.eventId)))
}

/**
 * Flush any pending deletes that survived a crash/tab close.
 * Called once during store initialization.
 */
export function flushPendingDeletes(removeEventRemoteFn) {
  try {
    const raw = localStorage.getItem(PENDING_DELETES_KEY)
    if (!raw) return
    const pending = JSON.parse(raw)
    if (!Array.isArray(pending) || pending.length === 0) return
    localStorage.removeItem(PENDING_DELETES_KEY)
    for (const { timelineId, eventId } of pending) {
      removeEventRemoteFn(timelineId, eventId).catch((err) => {
        console.error('[Timeliner] Deferred delete retry failed:', err?.message)
      })
    }
  } catch { /* non-critical */ }
}

// History is stored per-timeline to prevent cross-contamination when switching.
const historyByTimeline = new Map()
let activeHistoryId = null
let undoStack = []
let redoStack = []

// Prevent concurrent commits from corrupting undo state.
// Queued transforms drain one at a time so rapid-fire mutations
// (batch tag + batch delete + undo) never see stale state.
let isCommitting = false
const commitQueue = []

function pushUndo(events) {
  undoStack.push(structuredClone(events))
  if (undoStack.length > MAX_HISTORY) undoStack.shift()
  redoStack = []
}

/**
 * Drain one queued commit at a time via microtask, so rapid-fire mutations
 * (e.g. batch tag + batch delete + undo) each see the previous mutation's
 * result instead of all reading the same stale state.
 */
// Selected events that were deleted, merged or undone away no longer count
function pruneSelection(get, set) {
  const selected = get().selectedEventIds
  if (!selected?.length) return
  const ids = new Set(get().events.map((e) => e.id))
  const left = selected.filter((id) => ids.has(id))
  if (left.length < selected.length) set({ selectedEventIds: left })
}

function drainQueue(get, set, { persist, sync }) {
  if (isCommitting || commitQueue.length === 0) return
  isCommitting = true

  const { transformer, originTimeline } = commitQueue.shift()

  try {
    // Skip if the user switched timelines while this was queued
    if (get().activeTimelineId !== originTimeline) return

    pushUndo(get().events)
    const events = transformer(get().events)
    set({ events, canUndo: true, canRedo: false })
    pruneSelection(get, set)
    persist({ ...get(), events })
    sync(get)
  } finally {
    isCommitting = false
    // Continue draining on the next microtask so each commit reads fresh state
    if (commitQueue.length > 0) {
      queueMicrotask(() => drainQueue(get, set, { persist, sync }))
    }
  }
}

/**
 * Shared mutation pattern: push undo, transform events, persist, sync.
 * `persist` and `sync` are injected by the store to avoid circular deps.
 * If a commit is already in progress, the transform is queued and will
 * execute after the current commit finishes, seeing up-to-date state.
 */
export function commitEvents(get, set, transformer, { persist, sync }) {
  // A first-run store has events but no timeline record, and nothing syncs
  // without one, so give it a timeline before the first change lands
  if (!get().activeTimelineId) get().ensureActiveTimeline?.()
  commitQueue.push({ transformer, originTimeline: get().activeTimelineId })

  if (!isCommitting) {
    drainQueue(get, set, { persist, sync })
  }
}

/**
 * Save current stacks and restore (or create) stacks for the given timeline.
 * Called when switching or creating timelines.
 */
export function switchHistory(timelineId) {
  // Persist current stacks
  if (activeHistoryId) {
    historyByTimeline.set(activeHistoryId, { undoStack, redoStack })
  }
  activeHistoryId = timelineId
  const saved = historyByTimeline.get(timelineId)
  if (saved) {
    undoStack = saved.undoStack
    redoStack = saved.redoStack
  } else {
    undoStack = []
    redoStack = []
  }
}

/**
 * Give the current, not-yet-named history an id without clearing it. Used
 * when a first-run store gets its timeline record, so the undo stack the user
 * already built stays reachable.
 */
export function adoptHistory(timelineId) {
  if (activeHistoryId === null) activeHistoryId = timelineId
  else switchHistory(timelineId)
}

/**
 * Current undo/redo availability for the active timeline's stacks.
 * Used after switchHistory() so the UI flags reflect the restored stacks
 * instead of being hardcoded to false.
 */
export function historyFlags() {
  return { canUndo: undoStack.length > 0, canRedo: redoStack.length > 0 }
}

/**
 * Clear history for a specific timeline (e.g. on delete).
 * Falls back to clearing the active stacks if no ID is given.
 */
export function resetHistory(timelineId) {
  if (timelineId) {
    historyByTimeline.delete(timelineId)
    if (activeHistoryId === timelineId) {
      undoStack = []
      redoStack = []
    }
  } else {
    undoStack = []
    redoStack = []
  }
}

export function createEventsSlice(set, get, { persist, sync }) {
  const commit = (transformer) => commitEvents(get, set, transformer, { persist, sync })

  /**
   * Revert one action (the change from `before` to `after`) on top of the
   * current events, leaving later edits alone. Events the action added are
   * removed, events it changed get their old values back and events it
   * removed go back at their old positions. If an event was edited again
   * after the action, only the fields that later edit didn't touch are
   * reverted, so the later edit isn't lost.
   */
  function revertAction(before, after) {
    const beforeById = new Map(before.map((event, index) => [event.id, { event, index }]))
    const afterById = new Map(after.map((event) => [event.id, event]))
    commit((events) => {
      const next = events.flatMap((e) => {
        const afterVersion = afterById.get(e.id)
        if (!afterVersion) return [e] // not part of the action's result
        const prev = beforeById.get(e.id)?.event
        if (!prev) return e === afterVersion ? [] : [e] // added by the action; keep it if edited since
        if (e === afterVersion) return [prev]
        if (prev === afterVersion) return [e] // the action didn't touch it
        const reverted = { ...e }
        for (const key of new Set([...Object.keys(prev), ...Object.keys(afterVersion)])) {
          const changedByAction = !sameValue(prev[key], afterVersion[key])
          const untouchedSince = sameValue(e[key], afterVersion[key])
          if (changedByAction && untouchedSince) reverted[key] = prev[key]
        }
        return [reverted]
      })
      const liveIds = new Set(next.map((e) => e.id))
      for (const [id, { event, index }] of beforeById) {
        if (!afterById.has(id) && !liveIds.has(id)) next.splice(Math.min(index, next.length), 0, event)
      }
      return next
    })
  }

  /**
   * Undo for one action's toast. When nothing has changed since the action,
   * a plain undo() is exact (and keeps redo). Otherwise undo() would revert
   * the latest edit instead, so revert just this action's changes. Does
   * nothing after a timeline switch: the action belongs to the other timeline.
   */
  function makeActionUndo(before, after) {
    const timelineId = get().activeTimelineId
    return () => {
      if (get().activeTimelineId !== timelineId) return false
      if (get().events === after) {
        get().undo()
      } else {
        revertAction(before, after)
        get().showToast('Undone')
      }
      return true
    }
  }

  /**
   * Show a toast whose Undo reverts the action that just committed. `before`
   * is the events array from just before that commit; call this right after
   * it, so get().events is the action's result.
   */
  function showUndoableToast(message, before) {
    const undoAction = makeActionUndo(before, get().events)
    get().showToast(message, {
      duration: TOAST_DURATION.MEDIUM,
      actionLabel: 'Undo',
      onAction: undoAction,
    })
  }

  /**
   * Delete events with deferred remote deletion, undo support and crash-safe
   * persistence. Shared by deleteEvent and batchDelete (localStorage queue →
   * timer → remote call → undo cancel).
   */
  function deleteWithUndo(ids, message) {
    // Undo from the keyboard or toolbar doesn't come through this toast, so
    // look again before deleting for good
    const stillDeleted = (id) => {
      const { activeTimelineId, events, timelines } = get()
      const live = activeTimelineId === timelineId ? events : timelines?.find((t) => t.id === timelineId)?.events
      return !live?.some((e) => e.id === id)
    }
    const timelineId = get().activeTimelineId
    const eventIds = [...ids]

    const before = get().events
    commit((events) => events.filter((e) => !ids.has(e.id)))
    const undoDelete = makeActionUndo(before, get().events)

    if (timelineId) addPendingDeletes(timelineId, eventIds)

    let undone = false
    const deleteTimer = timelineId
      ? setTimeout(() => {
          if (!undone) {
            removePendingDeletes(eventIds)
            Promise.all(eventIds.filter(stillDeleted).map((id) => removeEventRemote(timelineId, id))).catch((err) => {
              console.error('[Timeliner] Remote delete failed:', err?.message)
              get()._setSaveStatus('error')
              // The next sync removes them too: syncEvents drops remote events that
              // are gone here. Until then the status line says it isn't synced.
            })
          }
        }, UNDO_WINDOW_MS)
      : null

    get().showToast(message, {
      duration: TOAST_DURATION.MEDIUM,
      actionLabel: 'Undo',
      onAction: () => {
        // Only restore on the timeline the delete happened on — the removed
        // events don't belong anywhere else.
        if (!undoDelete()) return
        undone = true
        if (deleteTimer) clearTimeout(deleteTimer)
        removePendingDeletes(eventIds)
      },
    })
  }

  /**
   * Apply a transformer to only the selected events, then clear selection.
   * Returns the count of affected events.
   */
  function commitSelected(transformer) {
    const ids = new Set(get().selectedEventIds)
    if (ids.size === 0) return 0
    commit((events) =>
      events.map((e) => (ids.has(e.id) ? transformer(e) : e))
    )
    set({ selectedEventIds: [] })
    return ids.size
  }

  return {
    events: [],
    canUndo: false,
    canRedo: false,

    setEvents: (events) => {
      commit(() => events)
    },

    /**
     * Add events, skipping ones the timeline already has. `keepDuplicates` is
     * for events the person picked one by one: all of them go in, with a new
     * id where theirs is taken.
     */
    appendEvents: (newEvents, { keepDuplicates = false } = {}) => {
      const existing = get().events
      const existingIds = new Set(existing.map((e) => e.id))
      let toAdd
      if (keepDuplicates) {
        toAdd = newEvents.map((e) => (existingIds.has(e.id) ? { ...e, id: generateId() } : e))
      } else {
        const unique = newEvents.filter((e) => !existingIds.has(e.id))
        const dupeIds = new Set(findNearDuplicates(unique, existing).map((d) => d.newEvent.id))
        toAdd = unique.filter((e) => !dupeIds.has(e.id))
      }
      const skipped = newEvents.length - toAdd.length

      // Re-filter by id against the live events list inside the transformer:
      // if another commit lands between this call and the queued drain, the
      // call-time `existing` snapshot is stale and could let an id reappear.
      commit((events) => {
        const liveIds = new Set(events.map((e) => e.id))
        return [...events, ...toAdd.filter((e) => !liveIds.has(e.id))]
      })

      if (skipped > 0) {
        get().showToast(
          `Added ${toAdd.length} event${toAdd.length !== 1 ? 's' : ''}, skipped ${skipped} duplicate${skipped !== 1 ? 's' : ''}`,
          { variant: 'warning', duration: TOAST_DURATION.LONG }
        )
      }

      return { added: toAdd.length, duplicatesSkipped: skipped }
    },

    updateEvent: (id, changes) => {
      commit((events) =>
        events.map((e) => (e.id === id ? { ...e, ...changes } : e))
      )
    },

    // Drag-to-redate on the horizontal views: move an event (and the end of
    // its range, keeping the duration) by a whole number of months
    moveEventDate: (id, months) => {
      const target = get().events.find((e) => e.id === id)
      if (!target?.dateStart || !months) return
      const before = get().events
      commit((events) =>
        events.map((e) =>
          e.id === id
            ? {
                ...e,
                dateStart: shiftISODate(e.dateStart, months, 'month'),
                dateEnd: e.dateEnd ? shiftISODate(e.dateEnd, months, 'month') : e.dateEnd,
              }
            : e
        )
      )
      const moved = get().events.find((e) => e.id === id)
      showUndoableToast(`Moved “${target.title || 'Event'}” to ${formatEventDate(moved)}`, before)
    },

    deleteEvent: (id) => {
      const deleted = get().events.find((e) => e.id === id)
      if (!deleted) return
      deleteWithUndo(new Set([id]), `"${deleted.title || 'Event'}" deleted`)
    },

    addEvent: (event) => {
      commit((events) => [...events, event])
    },

    duplicateEvent: (id) => {
      const source = get().events.find((e) => e.id === id)
      if (!source) return null
      const clone = {
        ...structuredClone(source),
        id: generateId(),
        title: `${source.title} (copy)`,
      }
      const before = get().events
      commit((events) => {
        const idx = events.findIndex((e) => e.id === id)
        const copy = [...events]
        copy.splice(idx + 1, 0, clone)
        return copy
      })
      showUndoableToast(`Duplicated “${source.title}”`, before)

      return clone
    },

    reorderEvents: (newEvents) => {
      commit(() => newEvents)
    },

    // ─── Merge events ─────────────────────────────────────

    mergeEvents: (sourceId, targetId) => {
      if (sourceId === targetId) return
      const source = get().events.find((e) => e.id === sourceId)
      const target = get().events.find((e) => e.id === targetId)
      if (!source || !target) return

      const useSourceDate =
        source.dateStart && target.dateStart
          ? safeDateCompare(source.dateStart, target.dateStart) < 0
          : !!source.dateStart
      const earliestStart = useSourceDate ? source.dateStart : target.dateStart

      const endCandidates = [target.dateEnd, source.dateEnd].filter(Boolean)
      let dateEnd = null
      if (endCandidates.length > 0) {
        dateEnd = endCandidates.reduce((latest, d) =>
          safeDateCompare(d, latest) > 0 ? d : latest
        )
      }
      if (
        !dateEnd &&
        source.dateStart &&
        target.dateStart &&
        source.dateStart !== target.dateStart
      ) {
        dateEnd =
          safeDateCompare(source.dateStart, target.dateStart) > 0
            ? source.dateStart
            : target.dateStart
      }

      const dateRawParts = [target.dateRaw, source.dateRaw].filter(Boolean)
      const dateRaw =
        dateRawParts.length === 2 && dateRawParts[0] !== dateRawParts[1]
          ? dateRawParts.join(' / ')
          : dateRawParts[0] || null

      const merged = {
        ...target,
        // Dedupe identical descriptions so merging exact duplicates (the common
        // case for the Find-duplicates tool) doesn't double the text.
        description: [...new Set([target.description, source.description].filter(Boolean))].join('\n\n'),
        people: [...new Set([...(target.people || []), ...(source.people || [])])],
        tags: [...new Set([...(target.tags || []), ...(source.tags || [])])],
        photos: [...new Set([...(target.photos || []), ...(source.photos || [])])],
        // Fields that hold one value keep the target's, else the source's
        location: target.location || source.location || null,
        recurrence: target.recurrence || source.recurrence || null,
        attachments: [...(target.attachments || []), ...(source.attachments || [])].filter(
          (att, i, all) => all.findIndex((other) => other.url === att.url) === i
        ),
        dateStart: earliestStart,
        dateEnd,
        dateRaw,
      }

      const before = get().events
      commit((events) =>
        events.map((e) => (e.id === targetId ? merged : e)).filter((e) => e.id !== sourceId)
      )

      const timelineId = get().activeTimelineId
      if (timelineId) {
        removeEventRemote(timelineId, sourceId).catch((err) => {
          console.error('[Timeliner] Remote delete after merge failed:', err?.message)
          get()._setSaveStatus('error')
        })
      }

      showUndoableToast(`Merged “${source.title}” into “${target.title}”`, before)

    },

    // ─── Selection & batch actions ────────────────────────

    selectedEventIds: [],

    toggleSelectEvent: (id) => {
      const ids = get().selectedEventIds
      const newIds = ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]
      set({ selectedEventIds: newIds })
    },

    selectEvents: (ids) => set({ selectedEventIds: ids }),
    clearSelection: () => set({ selectedEventIds: [] }),

    batchAddTag: (tagOrTags) => {
      const tags = Array.isArray(tagOrTags) ? tagOrTags : [tagOrTags]
      if (tags.length === 0) return
      const before = get().events
      const count = commitSelected((e) => ({
        ...e,
        tags: [...new Set([...(e.tags || []), ...tags])],
      }))
      if (count === 0) return
      const label = tags.length === 1 ? `"${tags[0]}"` : pluralize(tags.length, 'tag')
      showUndoableToast(`Added ${label} to ${pluralize(count, 'event')}`, before)
    },

    batchRemoveTag: (tagOrTags) => {
      const tags = Array.isArray(tagOrTags) ? tagOrTags : [tagOrTags]
      if (tags.length === 0) return
      const tagSet = new Set(tags)
      const before = get().events
      const count = commitSelected((e) => ({
        ...e,
        tags: (e.tags || []).filter((t) => !tagSet.has(t)),
      }))
      if (count === 0) return
      const label = tags.length === 1 ? `"${tags[0]}"` : pluralize(tags.length, 'tag')
      showUndoableToast(`Removed ${label} from ${pluralize(count, 'event')}`, before)
    },

    batchDelete: () => {
      const ids = new Set(get().selectedEventIds)
      if (ids.size === 0) return
      const count = ids.size

      // Collect summary info before deleting for a richer toast message
      const selected = get().events.filter((e) => ids.has(e.id))
      const titles = selected.slice(0, 3).map((e) => e.title)
      let message = `Deleted ${pluralize(count, 'event')}`
      if (count <= 3) {
        message += `: ${titles.map((t) => `"${t}"`).join(', ')}`
      } else {
        message += `: "${titles[0]}", "${titles[1]}", and ${count - 2} more`
      }

      deleteWithUndo(ids, message)
      set({ selectedEventIds: [] })
    },

    batchAddPerson: (person) => {
      const before = get().events
      const count = commitSelected((e) => ({
        ...e,
        people: [...new Set([...(e.people || []), person])],
      }))
      if (count === 0) return
      showUndoableToast(`Added “${person}” to ${pluralize(count, 'event')}`, before)
    },

    batchShiftDates: (amount, unit) => {
      const before = get().events
      const count = commitSelected((e) => {
        const shifted = { ...e }
        if (shifted.dateStart) shifted.dateStart = shiftISODate(shifted.dateStart, amount, unit)
        if (shifted.dateEnd) shifted.dateEnd = shiftISODate(shifted.dateEnd, amount, unit)
        return shifted
      })
      if (count === 0) return
      const dir = amount > 0 ? 'forward' : 'back'
      const abs = Math.abs(amount)
      showUndoableToast(`Shifted ${pluralize(count, 'event')} ${dir} ${abs} ${unit}${abs !== 1 ? 's' : ''}`, before)
    },

    // ─── Undo / Redo ──────────────────────────────────────

    undo: () => {
      if (undoStack.length === 0) return
      haptic('medium')
      const current = get().events
      redoStack.push(structuredClone(current))
      const previous = undoStack.pop()
      const canUndo = undoStack.length > 0
      const canRedo = true
      set({ events: previous, canUndo, canRedo })
      pruneSelection(get, set)
      keepRestored(get().activeTimelineId, previous)
      get()._keepLinkedPhotos?.()
      persist({ ...get(), events: previous })
      sync(get)
      get().showToast('Undone')
    },

    redo: () => {
      if (redoStack.length === 0) return
      haptic('medium')
      const current = get().events
      undoStack.push(structuredClone(current))
      const next = redoStack.pop()
      const canUndo = true
      const canRedo = redoStack.length > 0
      set({ events: next, canUndo, canRedo })
      pruneSelection(get, set)
      keepRestored(get().activeTimelineId, next)
      get()._keepLinkedPhotos?.()
      persist({ ...get(), events: next })
      sync(get)
      get().showToast('Redone')
    },
  }
}
