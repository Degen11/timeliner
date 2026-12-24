import { REMOTE_SYNC_DEBOUNCE_MS, TOAST_DURATION } from '@/utils/constants'
import { syncTimelineRemote, syncEventsRemote } from '@/lib/dataService'
import { supabase } from '@/lib/supabase'
import { isOffline } from '@/utils/request'
import { markUnsynced, getUnsyncedMark, clearUnsynced, hasUnsyncedChanges } from '@/lib/syncState'

// ─── One remote write at a time per timeline ──────────────
// On a slow connection an older push could otherwise land after a newer one
// and leave stale events in the cloud, which would then win on the next start.

const tails = new Map() // timelineId → the last write queued for it

/** Run a remote write once the earlier writes for that timeline have settled. */
export function enqueueRemote(timelineId, write) {
  const previous = tails.get(timelineId)
  const next = previous ? previous.then(write, write) : write()
  tails.set(timelineId, next)
  const settle = () => {
    if (tails.get(timelineId) === next) tails.delete(timelineId)
  }
  next.then(settle, settle)
  return next
}

function pushTimeline({ id, name, sortOrder, activeView, events }) {
  // The timeline goes first: its events can't be stored until it exists
  return enqueueRemote(id, async () => {
    await syncTimelineRemote({ id, name, sortOrder, activeView })
    await syncEventsRemote(id, events)
  })
}

/**
 * Push a timeline that isn't being waited on (switched away from, just created,
 * restored). Nothing on screen depends on it, so it never throws: a failed push
 * leaves the timeline flagged, and pushUnsynced sends it again later.
 */
export async function pushInBackground(timeline, mark = markUnsynced(timeline.id)) {
  if (isOffline() && supabase) return
  try {
    await pushTimeline(timeline)
    clearUnsynced(timeline.id, mark)
  } catch (err) {
    console.error('[Timeliner] Background sync failed:', err?.message)
  }
}

/** Send everything that still waits for the cloud, e.g. once back online. */
export function pushUnsynced(get) {
  const { timelines, activeTimelineId, _hydrating, _loadError } = get()
  if (_hydrating || _loadError) return
  for (const timeline of timelines) {
    if (timeline.id === activeTimelineId) continue
    const mark = getUnsyncedMark(timeline.id)
    if (mark !== null) pushInBackground(timeline, mark)
  }
  if (hasUnsyncedChanges(activeTimelineId)) debouncedSync(get)
}

// ─── Debounced remote sync with retry ─────────────────────

export const MAX_SYNC_RETRIES = 3
export const RETRY_DELAYS = [2000, 4000, 8000] // exponential backoff

const SYNC_TOAST_ID = 'sync-failed'

// timelineId → its newest run. A run that's waiting to retry stops when a newer
// one has started: it holds older events and would report on the wrong sync.
const latestRun = new Map()

/** Drop any retry still waiting for a timeline (it was deleted). */
export function cancelSync(timelineId) {
  latestRun.delete(timelineId)
}

/**
 * Push the active timeline and its events to Supabase, retrying with
 * backoff. On success the timeline's unsynced flag is cleared (unless a newer
 * edit landed mid-sync); after the last failure the flag stays set, so the
 * local copy wins on the next start, and a toast offers to try again. Without a
 * connection it doesn't try: the edit waits and `online` sends it.
 */
export async function syncWithRetry(get) {
  const { activeTimelineId, events, sortOrder, activeView, timelines } = get()
  if (!activeTimelineId) {
    // Nothing to sync, so don't leave "Saving…" up
    get()._setSaveStatus('idle')
    return
  }

  const run = {}
  latestRun.set(activeTimelineId, run)
  const isCurrent = () => latestRun.get(activeTimelineId) === run
  // The indicator is about the timeline on screen
  const report = (status) => {
    if (get().activeTimelineId === activeTimelineId) get()._setSaveStatus(status)
  }

  const tl = timelines.find((t) => t.id === activeTimelineId)
  const name = tl?.name || 'Untitled'
  const mark = getUnsyncedMark(activeTimelineId)
  const snapshot = structuredClone(events)

  for (let attempt = 0; attempt <= MAX_SYNC_RETRIES; attempt++) {
    if (supabase && isOffline()) {
      report('offline')
      return
    }
    try {
      if (import.meta.env.DEV)
        console.log(
          `[Timeliner] Syncing to Supabase...${attempt > 0 ? ` (retry ${attempt})` : ''}`,
          activeTimelineId
        )
      report('syncing')
      await pushTimeline({ id: activeTimelineId, name, sortOrder, activeView, events: snapshot })
      clearUnsynced(activeTimelineId, mark)
      if (isCurrent()) {
        latestRun.delete(activeTimelineId)
        report('saved')
        get().dismissToast?.(SYNC_TOAST_ID)
      }
      return // success
    } catch (err) {
      console.error(`[Timeliner] Sync attempt ${attempt + 1} failed:`, err?.message)
      if (!isCurrent()) return
      if (attempt < MAX_SYNC_RETRIES) {
        await new Promise((r) => setTimeout(r, RETRY_DELAYS[attempt]))
        if (!isCurrent()) return
      } else {
        latestRun.delete(activeTimelineId)
        report('error')
        get().showToast('Sync failed. Your changes are saved on this device.', {
          id: SYNC_TOAST_ID,
          variant: 'error',
          duration: TOAST_DURATION.SYNC_ERROR,
          actionLabel: 'Try again',
          onAction: () => syncWithRetry(get),
        })
      }
    }
  }
}

let syncTimer = null

/** Schedule a sync of the active timeline, marking it as having unsynced changes. */
export function debouncedSync(get) {
  markUnsynced(get().activeTimelineId)
  clearTimeout(syncTimer)
  syncTimer = setTimeout(() => syncWithRetry(get), REMOTE_SYNC_DEBOUNCE_MS)
  // Mark as pending immediately
  get()._setSaveStatus('pending')
}
