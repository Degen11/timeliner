import { VIEWS, SORT_OPTIONS, TOAST_DURATION, setCustomTagRegistry } from '@/utils/constants'
import {
  loadLocalAsync,
  IS_FIRST_VISIT,
  migrateToIndexedDB,
  checkRemoteConnection,
  fetchRemoteData,
  removeTimelineRemote,
  renameTimeline,
} from '@/lib/dataService'
import { resetHistory, switchHistory, historyFlags, adoptHistory } from './eventsSlice'
import {
  markUnsynced,
  clearUnsynced,
  hasUnsyncedChanges,
  currentMark,
  changedSince,
  forgetUnsynced,
  getDeletedTimelines,
  markTimelineDeleted,
  forgetDeletedTimeline,
} from '@/lib/syncState'
import { cancelSync, enqueueRemote, pushInBackground, pushUnsynced } from '../remoteSync'
import { cancelInsights, freshTimelineUI } from './uiSlice'

function generateTimelineId() {
  return 'tl_' + crypto.randomUUID().slice(0, 12)
}

/**
 * Saves the currently active timeline's events into the timelines array
 * and pushes it to remote in the background, so switching works at once on a
 * slow or missing connection. Used before switching or creating timelines.
 */
function persistActiveTimeline(get, set) {
  const state = get()
  if (!state.activeTimelineId) return
  // Don't snapshot a half-loaded state over good data during initial hydration.
  if (state._hydrating) return
  // Only persist if the active timeline actually exists in the array.
  // (Previously this also skipped when events were empty, which caused deleted
  //  events to resurface after switching away from and back to a timeline.)
  if (!state.timelines.some((t) => t.id === state.activeTimelineId)) return

  const timelines = state.timelines.map((t) =>
    t.id === state.activeTimelineId
      ? {
          ...t,
          events: structuredClone(state.events),
          updatedAt: new Date().toISOString(),
        }
      : t
  )
  set({ timelines })

  // Flagged until the push lands, so a failed one leaves this copy winning on
  // next start
  pushInBackground({
    id: state.activeTimelineId,
    name: timelines.find((t) => t.id === state.activeTimelineId)?.name,
    sortOrder: state.sortOrder,
    activeView: state.activeView,
    events: state.events,
  })
}

/** Delete the remote copy. Until that works, the id is remembered so it stays gone. */
function removeTimelineInBackground(id) {
  enqueueRemote(id, () => removeTimelineRemote(id)).then(
    () => forgetDeletedTimeline(id),
    (err) => console.error('[Timeliner] Remote timeline delete failed:', err?.message)
  )
}

export function createTimelinesSlice(set, get, { persist, sync }) {
  return {
    timelines: [],
    activeTimelineId: null,

    // True while IndexedDB hydration is in progress
    _hydrating: true,
    // The browser couldn't read the saved timelines
    _loadError: false,
    // The browser refused to store the latest changes
    localSaveFailed: false,
    _setLocalSaveFailed: (localSaveFailed) => set({ localSaveFailed }),

    // Remote sync status
    isSyncing: false,
    syncError: null,
    saveStatus: 'idle',
    _setSaveStatus: (saveStatus) => set({ saveStatus }),

    // ─── Hydrate heavy data from IndexedDB on startup ──────

    hydrateLocalData: async () => {
      await migrateToIndexedDB()
      let data
      try {
        data = await loadLocalAsync()
      } catch (err) {
        console.error('[Timeliner] Loading saved timelines failed:', err)
        // Someone with nothing saved yet isn't missing anything
        set({ _hydrating: false, _loadError: !IS_FIRST_VISIT && get().events.length === 0 })
        return
      }
      if (!data) {
        set({ _hydrating: false, _loadError: false })
        return
      }

      const updates = { _hydrating: false, _loadError: false }
      if (data.events?.length > 0 && get().events.length === 0) {
        updates.events = data.events
      }
      if (data.timelines?.length > 0 && get().timelines.length === 0) {
        updates.timelines = data.timelines
      }
      if (data.activeTimelineId && !get().activeTimelineId) {
        updates.activeTimelineId = data.activeTimelineId
      }
      if (data.customTags?.length > 0 && get().customTags.length === 0) {
        updates.customTags = data.customTags
        setCustomTagRegistry(data.customTags)
      }
      set(updates)
    },

    /** After a failed load: carry on without the saved timelines. */
    startWithoutSaved: () => set({ _loadError: false }),

    // ─── Hydrate from Supabase on startup ──────────────────

    hydrateFromRemote: async () => {
      // Never let the remote copy replace saved timelines that couldn't be read
      if (get()._loadError) return
      try {
        set({ isSyncing: true })

        const connected = await checkRemoteConnection()
        if (!connected) {
          set({ isSyncing: false })
          // Edits still waiting get the usual retries, and an error if those fail
          pushUnsynced(get)
          return
        }

        // Events from a first run that never got a timeline record: give them
        // one now and flag it, so the merge below keeps it and pushes it up
        let adopted = false
        if (!get().activeTimelineId && get().events.length > 0) {
          const id = get().ensureActiveTimeline()
          if (id) {
            markUnsynced(id)
            adopted = true
          }
        }

        // Deletes that never reached the cloud: finish them, and don't bring
        // those timelines back below
        const pendingDeletes = getDeletedTimelines()
        pendingDeletes.forEach(removeTimelineInBackground)

        const mark = currentMark()
        const idsBefore = get().timelines.map((t) => t.id)
        const fetched = await fetchRemoteData()
        // The app stays usable during the fetch, so the answer can be older
        // than what's here: timelines deleted or edited meanwhile keep their
        // local state, even when that change has already synced.
        const idsNow = new Set(get().timelines.map((t) => t.id))
        const deletedIds = new Set([
          ...pendingDeletes.filter((id) => !idsNow.has(id)),
          ...getDeletedTimelines(),
          ...idsBefore.filter((id) => !idsNow.has(id)),
        ])
        const keepsLocal = (id) => hasUnsyncedChanges(id) || changedSince(id, mark)
        const remoteTimelines = fetched?.filter((t) => !deletedIds.has(t.id))
        if (!remoteTimelines || remoteTimelines.length === 0) {
          if (import.meta.env.DEV)
            console.log('[Timeliner] No remote timelines found (empty database)')
          set({ isSyncing: false })
          if (adopted) sync(get)
          pushUnsynced(get)
          return
        }
        if (import.meta.env.DEV)
          console.log('[Timeliner] Loaded', remoteTimelines.length, 'timeline(s) from Supabase')

        // Conflict rule (src/lib/syncState.js): a timeline with local changes
        // that never reached Supabase keeps its local copy and is pushed up;
        // every other timeline takes the remote copy. Timelines only one side
        // has are kept as they are.
        const localTimelines = get().timelines
        const localMap = new Map(localTimelines.map((t) => [t.id, t]))
        const merged = []
        const remoteIds = new Set()

        for (const rt of remoteTimelines) {
          remoteIds.add(rt.id)
          const local = localMap.get(rt.id)
          if (local && keepsLocal(rt.id)) {
            merged.push(local)
          } else {
            merged.push({
              id: rt.id,
              name: rt.name,
              // An empty remote list is more likely a remote that never got the
              // events than a deliberate clear elsewhere
              events: rt.events.length > 0 ? rt.events : (local?.events ?? []),
              sortOrder: rt.sortOrder || SORT_OPTIONS.DATE_ASC,
              activeView: rt.activeView || VIEWS.VERTICAL,
              createdAt: rt.createdAt,
              updatedAt: rt.updatedAt,
            })
          }
        }

        for (const lt of localTimelines) {
          if (!remoteIds.has(lt.id)) {
            merged.push(lt)
          }
        }

        const updates = { timelines: merged, isSyncing: false }

        const activeId = get().activeTimelineId
        if (activeId) {
          const active = merged.find((t) => t.id === activeId)
          const remoteHasEvents = remoteTimelines.find((t) => t.id === activeId)?.events.length > 0
          // Otherwise keep the live events; pushUnsynced finishes any sync below
          if (active && remoteHasEvents && !keepsLocal(activeId)) updates.events = active.events
        } else if (localTimelines.length === 0 && get().events.length === 0) {
          // This browser lost its timelines but the cloud still has them: open
          // the latest, or they'd sit unseen behind the landing page
          const latest = merged.reduce((a, b) => ((b.updatedAt || '') > (a.updatedAt || '') ? b : a))
          switchHistory(latest.id)
          updates.activeTimelineId = latest.id
          updates.events = latest.events
        }

        set(updates)
        persist({ ...get(), ...updates })
        pushUnsynced(get)
      } catch (err) {
        console.error('hydrateFromRemote error:', err)
        set({ isSyncing: false, syncError: err.message })
      }
    },

    // ─── Timeline CRUD ──────────────────────────────────────

    saveCurrentAsTimeline: async (name, eventsOverride) => {
      // When importing external events (e.g. shared timeline), persist the
      // current timeline first so its data isn't lost.
      if (eventsOverride) {
        // Saving now would replace timelines that haven't been read yet
        if (get()._hydrating || get()._loadError) await get().hydrateLocalData()
        if (get()._loadError) return null
        persistActiveTimeline(get, set)
      }

      const state = get()
      const eventsToSave = eventsOverride || state.events
      const id = generateTimelineId()
      const timeline = {
        id,
        name,
        events: structuredClone(eventsToSave),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
      const timelines = [...state.timelines, timeline]
      switchHistory(id)
      set({
        timelines,
        activeTimelineId: id,
        events: structuredClone(eventsToSave),
        ...(eventsOverride && freshTimelineUI()),
        canUndo: false,
        canRedo: false,
      })
      persist({ ...get(), timelines, activeTimelineId: id })

      if (eventsOverride) cancelInsights()
      pushInBackground({ id, name, sortOrder: state.sortOrder, activeView: state.activeView, events: eventsToSave })

      return id
    },

    updateTimelineName: (id, name) => {
      const timelines = get().timelines.map((t) =>
        t.id === id ? { ...t, name, updatedAt: new Date().toISOString() } : t
      )
      set({ timelines })
      persist({ ...get(), timelines })
      // Flagged until it lands: the remote copy would bring the old name back.
      // Earlier unsynced edits keep their own flag.
      const hadChanges = hasUnsyncedChanges(id)
      const mark = markUnsynced(id)
      enqueueRemote(id, () => renameTimeline(id, name)).then(
        () => { if (!hadChanges) clearUnsynced(id, mark) },
        (err) => console.error('[Timeliner] Remote rename failed:', err?.message)
      )
    },

    loadTimeline: async (id) => {
      if (id === get().activeTimelineId) return
      persistActiveTimeline(get, set)

      const timeline = get().timelines.find((t) => t.id === id)
      if (!timeline) return
      // photoMap covers every timeline on this device, so photos stay as they are
      switchHistory(id)
      cancelInsights()
      const events = structuredClone(timeline.events)
      set({
        events,
        activeTimelineId: id,
        // Restore undo/redo availability for this timeline's restored stacks
        // instead of hardcoding false (which left undo unreachable after a switch).
        ...historyFlags(),
        ...freshTimelineUI(),
        saveStatus: 'idle',
      })
      persist({ ...get(), events, activeTimelineId: id })
    },

    deleteTimeline: (id) => {
      const state = get()
      const wasActive = state.activeTimelineId === id
      const saved = state.timelines.find((t) => t.id === id)
      // The open timeline's entry in the list is only refreshed on a switch, so
      // Undo has to bring back what was on screen
      const deleted = saved && wasActive ? { ...saved, events: state.events } : saved
      const timelines = state.timelines.filter((t) => t.id !== id)
      const updates = { timelines }
      if (state.activeTimelineId === id) {
        updates.activeTimelineId = null
        updates.events = []
        updates.canUndo = false
        updates.canRedo = false
        updates.saveStatus = 'idle'
        Object.assign(updates, freshTimelineUI())
        cancelInsights()
      }
      resetHistory(id)
      forgetUnsynced(id)
      cancelSync(id)
      markTimelineDeleted(id)
      set(updates)
      persist({ ...get(), ...updates })
      removeTimelineInBackground(id)
      if (deleted) {
        get().showToast(`“${deleted.name}” deleted`, {
          duration: TOAST_DURATION.MEDIUM,
          actionLabel: 'Undo',
          onAction: () => {
            const current = get().timelines
            const restored = [...current, deleted]
            set({ timelines: restored })
            persist({ ...get(), timelines: restored })
            // The timeline is back, so neither this tab nor the next start may delete it
            forgetDeletedTimeline(deleted.id)
            pushInBackground({
              id: deleted.id,
              name: deleted.name,
              sortOrder: deleted.sortOrder || SORT_OPTIONS.DATE_ASC,
              activeView: deleted.activeView || VIEWS.VERTICAL,
              events: deleted.events || [],
            })
            if (wasActive && !get().activeTimelineId) get().loadTimeline(deleted.id)
          },
        })
      }
    },

    /**
     * Make sure the events on screen belong to a timeline record. A first run
     * starts with events but no timeline, and sync skips a store without an
     * activeTimelineId, so those events never reached Supabase. Returns the
     * active id (or null while hydrating, when the real one isn't known yet).
     */
    ensureActiveTimeline: () => {
      const state = get()
      if (state.activeTimelineId) return state.activeTimelineId
      if (state._hydrating) return null
      const id = generateTimelineId()
      const now = new Date().toISOString()
      adoptHistory(id)
      const timelines = [
        ...state.timelines,
        {
          id,
          name: 'Untitled timeline',
          events: structuredClone(state.events),
          sortOrder: state.sortOrder,
          activeView: state.activeView,
          createdAt: now,
          updatedAt: now,
        },
      ]
      set({ timelines, activeTimelineId: id })
      persist({ ...get(), timelines, activeTimelineId: id })
      return id
    },

    createNewTimeline: async (name) => {
      persistActiveTimeline(get, set)

      const id = generateTimelineId()
      switchHistory(id)
      const timeline = {
        id,
        name,
        events: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
      const timelines = [...get().timelines, timeline]
      set({
        timelines,
        activeTimelineId: id,
        events: [],
        canUndo: false,
        canRedo: false,
        ...freshTimelineUI(),
      })
      persist({ ...get(), timelines, activeTimelineId: id, events: [] })

      cancelInsights()
      pushInBackground({ id, name, sortOrder: SORT_OPTIONS.DATE_ASC, activeView: VIEWS.VERTICAL, events: [] })

      return id
    },
  }
}
