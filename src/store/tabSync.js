import { loadData } from '@/lib/dataStore'
import { setCustomTagRegistry } from '@/utils/constants'
import { resetHistory } from './slices/eventsSlice'
import { cancelInsights, freshTimelineUI } from './slices/uiSlice'

// Every tab saves the whole state, so a second tab that knows nothing of the
// first one's work would write it away. Each save is announced, and the other
// tabs take over what changed before they save themselves.

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/**
 * What this tab (`mine`) should take from the state another tab `saved`.
 * `pending`: this tab has edits that aren't saved yet, which win for its open
 * timeline. Returns { updates, resave }: the store changes (or null), and
 * whether this tab holds something the saved state lacks.
 */
export function mergeTabs(mine, saved, { deletedHere, deletedThere, pending }) {
  const activeId = mine.activeTimelineId
  const myTimelines = mine.timelines || []
  // The open timeline's own entry is only refreshed on a switch
  const theirs = (saved.timelines || []).map((t) =>
    t.id === saved.activeTimelineId ? { ...t, events: saved.events || [] } : t
  )
  const theirById = new Map(theirs.map((t) => [t.id, t]))
  const myIds = new Set(myTimelines.map((t) => t.id))
  let resave = pending
  let events = mine.events

  const timelines = []
  for (const t of myTimelines) {
    const other = theirById.get(t.id)
    const isOpen = t.id === activeId
    if (!other) {
      if (deletedThere.has(t.id) && !(isOpen && pending)) continue
      timelines.push(t)
      resave = true
      continue
    }
    const newerHere = (t.updatedAt || '') > (other.updatedAt || '')
    const openThere = saved.activeTimelineId === t.id
    if (isOpen) {
      const newerThere = (other.updatedAt || '') > (t.updatedAt || '')
      const take = !pending && (openThere || newerThere)
      if (take) events = other.events
      else if (!same(other.events, mine.events)) resave = true
    }
    if (newerHere && (pending || !openThere)) {
      timelines.push(t)
      resave = true
    } else {
      timelines.push(other)
    }
  }
  for (const t of theirs) {
    if (myIds.has(t.id)) continue
    if (deletedHere.has(t.id)) resave = true
    else timelines.push(t)
  }

  const updates = {}
  // The open timeline's entry may lag behind its events, which is no change
  const comparable = (list) => list.map((t) => (t.id === activeId ? { ...t, events: null } : t))
  if (!same(comparable(timelines), comparable(myTimelines))) updates.timelines = timelines
  if (activeId && myIds.has(activeId) && !timelines.some((t) => t.id === activeId)) {
    updates.activeTimelineId = null
    updates.events = []
  } else if (!activeId && myTimelines.length === 0 && !mine.events?.length && theirById.has(saved.activeTimelineId)) {
    updates.activeTimelineId = saved.activeTimelineId
    updates.events = saved.events || []
  } else if (!same(events, mine.events)) {
    updates.events = events
  }
  const customTags = [...new Set([...(mine.customTags || []), ...(saved.customTags || [])])]
  if (customTags.length > (mine.customTags || []).length) updates.customTags = customTags
  return { updates: Object.keys(updates).length > 0 ? updates : null, resave }
}

/**
 * Keeps this tab in step with the others. `hasPending()` says whether a save is
 * waiting, `persist(state)` schedules one.
 */
export function createTabSync(get, set, { hasPending, persist }) {
  const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('timeliner')
  // Timeline ids as of the last save or merge, to notice deletes
  let known = new Set()
  const deletedHere = new Set()

  const noteDeletes = () => {
    const now = new Set(get().timelines.map((t) => t.id))
    for (const id of known) if (!now.has(id)) deletedHere.add(id)
    for (const id of now) deletedHere.delete(id)
    known = new Set([...known, ...now].filter((id) => now.has(id)))
  }

  const takeOver = async (deletedThere) => {
    if (get()._hydrating || get()._loadError) return
    const saved = await loadData().catch(() => null)
    if (!saved || get()._hydrating) return
    noteDeletes()
    const { updates, resave } = mergeTabs(get(), saved, {
      deletedHere, deletedThere: new Set(deletedThere), pending: hasPending(),
    })
    if (updates) {
      const openId = get().activeTimelineId
      if (updates.events) {
        // Undo steps from before would wipe what the other tab did
        if (openId) resetHistory(openId)
        Object.assign(updates, { canUndo: false, canRedo: false })
      }
      if ('activeTimelineId' in updates) {
        cancelInsights()
        Object.assign(updates, freshTimelineUI())
      } else if (updates.events) {
        const ids = new Set(updates.events.map((e) => e.id))
        updates.selectedEventIds = get().selectedEventIds.filter((id) => ids.has(id))
      }
      if (updates.customTags) setCustomTagRegistry(updates.customTags)
      set(updates)
      known = new Set(get().timelines.map((t) => t.id))
      const { events, photoMap } = get()
      if (events.some((e) => e.photos?.some((name) => !(name in photoMap)))) get().hydratePhotos()
    }
    if (resave) persist({ ...get() })
  }

  // One at a time: each merge has to see the one before
  let queue = Promise.resolve()
  channel?.addEventListener('message', ({ data }) => {
    queue = queue
      .then(() => takeOver(data?.deleted || []))
      .catch((err) => console.error('[Timeliner] Taking over another tab’s changes failed:', err))
  })
  // Node keeps a process alive for an open channel (tests)
  channel?.unref?.()

  return {
    /** The saved timelines have been read. */
    loaded: () => { known = new Set(get().timelines.map((t) => t.id)) },
    /** Tell the other tabs that a save landed. */
    announce: () => {
      noteDeletes()
      channel?.postMessage({ deleted: [...deletedHere] })
    },
    close: () => channel?.close(),
  }
}
