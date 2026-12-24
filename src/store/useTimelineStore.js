import { create } from 'zustand'
import { setCustomTagRegistry, LOCAL_SAVE_DEBOUNCE_MS, TOAST_DURATION } from '@/utils/constants'
import { loadLocal, saveLocal, removeEventRemote } from '@/lib/dataService'
import { debouncedSync, pushUnsynced } from './remoteSync'
import { createTabSync } from './tabSync'
import { createEventsSlice, flushPendingDeletes } from './slices/eventsSlice'
import { createPhotosSlice } from './slices/photosSlice'
import { createUISlice } from './slices/uiSlice'
import { createTimelinesSlice } from './slices/timelinesSlice'

// ─── Local persistence (cache) ────────────────────────────

const persisted = loadLocal()

// Initialize custom tag color registry from persisted data
if (persisted?.customTags) setCustomTagRegistry(persisted.customTags)

// ─── Debounced localStorage save ──────────────────────────
// Batches rapid mutations (typing, drag-reorder) into a single write
// instead of blocking the main thread on every keystroke.

let localSaveTimer = null
let unsavedState = null

function saveNow() {
  clearTimeout(localSaveTimer)
  const state = unsavedState
  if (!state) return
  unsavedState = null
  saveLocal(state).then(({ ok }) => {
    reportLocalSave(ok)
    if (ok) tabSync.announce()
  })
}

function debouncedSaveToStorage(state) {
  clearTimeout(localSaveTimer)
  unsavedState = state
  localSaveTimer = setTimeout(saveNow, LOCAL_SAVE_DEBOUNCE_MS)
}

// The browser can refuse to store anything (disk full, some private modes).
// Without a word, the next reload would quietly lose the work.
const SAVE_TOAST_ID = 'local-save-failed'

function reportLocalSave(ok) {
  const { localSaveFailed, _setLocalSaveFailed, showToast, dismissToast } = _storeGetter()
  if (ok === !localSaveFailed) return
  _setLocalSaveFailed(!ok)
  if (ok) {
    dismissToast(SAVE_TOAST_ID)
    return
  }
  showToast('Your browser couldn’t store your latest changes. A backup keeps them safe.', {
    id: SAVE_TOAST_ID,
    variant: 'error',
    duration: TOAST_DURATION.UNTIL_CLOSED,
    actionLabel: 'Download backup',
    onAction: async () => {
      const { exportJSON } = await import('@/utils/exportHelpers')
      exportJSON(_storeGetter().events)
    },
  })
}

// ─── Debounced remote sync with retry ─────────────────────
// Lives in ./remoteSync so it can be tested on its own.

// ─── Retry sync on tab re-focus and reconnect ─────────────
// If a sync previously failed or waited for a connection, re-attempt when the
// user returns or the connection does. Leaving the tab writes the last edits
// out at once, since a closed tab never runs the debounce timer.

let _storeGetter = null
function handleVisibilityChange() {
  if (!_storeGetter) return
  if (document.visibilityState === 'hidden') {
    saveNow()
    return
  }
  const status = _storeGetter().saveStatus
  if (status === 'error' || status === 'pending' || status === 'offline') {
    pushUnsynced(_storeGetter)
  }
}
function handleOnline() {
  if (_storeGetter) pushUnsynced(_storeGetter)
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', handleVisibilityChange)
  window.addEventListener('pagehide', saveNow)
  window.addEventListener('online', handleOnline)
  // Clean up on HMR to prevent duplicate listeners
  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('pagehide', saveNow)
      window.removeEventListener('online', handleOnline)
    })
  }
}

// ─── Store ────────────────────────────────────────────────

const useTimelineStore = create((set, get) => {
  // Expose getter for the visibilitychange retry listener
  _storeGetter = get

  // Shared helpers injected into all slices — avoids circular deps
  const helpers = {
    persist: debouncedSaveToStorage,
    sync: debouncedSync,
  }

  const eventsSlice = createEventsSlice(set, get, helpers)
  const photosSlice = createPhotosSlice(set, get, helpers)
  const uiSlice = createUISlice(set, get, helpers)
  const timelinesSlice = createTimelinesSlice(set, get, helpers)

  // Apply persisted state over slice defaults
  const restored = {}
  if (persisted) {
    const fields = [
      'events', 'activeView', 'sortOrder', 'groupZoom', 'verticalCompact',
      'verticalDesign', 'horizontalDesign', 'sidebarCollapsed', 'customTags',
      'photoOrder', 'darkMode', 'timelines', 'activeTimelineId', 'photoMap',
      'filters',
    ]
    for (const field of fields) {
      if (persisted[field] !== undefined) restored[field] = persisted[field]
    }
    // Don't show hydrating skeleton if we already have events from localStorage
    if (persisted.events?.length > 0) restored._hydrating = false
  }

  return {
    ...eventsSlice,
    ...photosSlice,
    ...uiSlice,
    ...timelinesSlice,
    ...restored,
  }
})

// Flush any pending remote deletes that survived a crash/tab close
flushPendingDeletes(removeEventRemote)

// ─── Other open tabs ──────────────────────────────────────

const tabSync = createTabSync(useTimelineStore.getState, useTimelineStore.setState, {
  hasPending: () => unsavedState !== null,
  persist: debouncedSaveToStorage,
})
useTimelineStore.subscribe((state, before) => {
  if (before._hydrating && !state._hydrating) tabSync.loaded()
})
if (import.meta.hot) import.meta.hot.dispose(() => tabSync.close())

export default useTimelineStore
