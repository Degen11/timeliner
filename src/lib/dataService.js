import { STORAGE_KEY, LOCAL_LOAD_TIMEOUT_MS } from '@/utils/constants'
import { getAllPhotos, migrateFromLocalStorage, putPhoto, getPhoto } from './photoStore'
import { listRemotePhotos, downloadPhoto, uploadPhoto } from './photoSync'
import { getPhotoBlob } from './photoStore'
import { saveData, loadData } from './dataStore'
import { supabase } from './supabase'
import { withTimeout } from '@/utils/request'

// ─── Fields split between localStorage (lightweight) and IndexedDB (heavy) ──

const SETTINGS_FIELDS = [
  'activeView', 'activeTimelineId', 'sortOrder', 'groupZoom',
  'verticalCompact', 'sidebarCollapsed', 'customTags', 'photoOrder', 'darkMode',
  'filters', 'verticalDesign', 'horizontalDesign',
]

const HEAVY_FIELDS = ['events', 'timelines']

// ─── Persistent storage ─────────────────────────────────────────────────
// This is a local-first app: events, timelines, and photo blobs live in
// best-effort IndexedDB, which browsers may evict under storage pressure
// (e.g. Safari's ITP eviction for non-persisted origins). Requesting
// persistent storage tells the browser to keep our data. Run it once, lazily,
// after the first real save so we ask when there's actually data worth keeping.
let persistenceRequested = false

async function requestPersistentStorage() {
  if (persistenceRequested) return
  persistenceRequested = true
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist()
    }
  } catch {
    // Best-effort; not all browsers support the Storage API.
  }
}

/**
 * Load persisted state synchronously from localStorage.
 * Returns lightweight settings immediately. Heavy data (events, timelines)
 * is loaded async via loadLocalAsync().
 */
export function loadLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    return JSON.parse(raw)
  } catch {
    return null
  }
}

// Every save writes settings to localStorage, so none means a first visit: there's
// nothing in IndexedDB worth waiting for. Those visitors get the landing page on
// first paint instead of the hydration skeleton (it's the page's LCP element).
const initialSettings = loadLocal()
export const IS_FIRST_VISIT = initialSettings === null
// They had a timeline open last time, so the editor's frame can be drawn before
// the data (or the editor's code) arrives and nothing jumps when it does
export const EXPECTS_TIMELINE = Boolean(initialSettings?.activeTimelineId)

/**
 * Load heavy data (events, timelines) from IndexedDB.
 * Falls back to localStorage data if IndexedDB is empty (migration case).
 * Throws when IndexedDB can't be read or doesn't answer.
 */
export async function loadLocalAsync() {
  const idbData = await withTimeout(loadData(), LOCAL_LOAD_TIMEOUT_MS)
  if (idbData) return idbData

  try {
    // Fallback: first run after migration, read from localStorage
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (parsed?.events?.length > 0 || parsed?.timelines?.length > 0) {
      return parsed
    }
    return null
  } catch {
    return null
  }
}

/**
 * Save state to both IndexedDB (heavy data) and localStorage (settings).
 * IndexedDB is the primary store; localStorage is a lightweight cache
 * for fast synchronous reads on startup.
 * Resolves with { ok }: false when the timelines themselves couldn't be stored.
 */
export function saveLocal(state, onError) {
  // 1. Save heavy data to IndexedDB (async, large quota)
  const heavyData = {}
  for (const field of HEAVY_FIELDS) {
    if (state[field] !== undefined) heavyData[field] = state[field]
  }
  // Also include settings in IDB for completeness
  for (const field of SETTINGS_FIELDS) {
    if (state[field] !== undefined) heavyData[field] = state[field]
  }
  // Before the timelines have loaded (or when they couldn't be), an empty store
  // means "not known yet". Writing it would wipe what's saved.
  const notLoaded = (state._hydrating || state._loadError) && !state.events?.length
  const saved = notLoaded
    ? Promise.resolve({ ok: true })
    : saveData(heavyData).then((result) => {
        const ok = result?.ok !== false
        if (ok) requestPersistentStorage()
        return { ok }
      })

  // 2. Save lightweight settings to localStorage (sync, fast reads)
  try {
    const settings = {}
    for (const field of SETTINGS_FIELDS) {
      if (state[field] !== undefined) settings[field] = state[field]
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  } catch (err) {
    // localStorage quota error is non-fatal now since IndexedDB is primary
    if (import.meta.env.DEV)
      console.warn('[DataService] localStorage settings save failed:', err?.message)
    // Only show error to user if it's truly a problem (shouldn't happen
    // since we're only saving small settings now, but just in case)
    onError?.(err)
  }
  return saved
}

/**
 * Migrate heavy data out of localStorage into IndexedDB.
 * Call once on startup. After migration, trims localStorage
 * to settings-only to free space.
 */
export async function migrateToIndexedDB() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return

    const data = JSON.parse(raw)
    const hasHeavyData = data?.events?.length > 0 || data?.timelines?.length > 0

    if (!hasHeavyData) return

    // Check if IndexedDB already has data (already migrated)
    const existing = await withTimeout(loadData(), LOCAL_LOAD_TIMEOUT_MS)
    if (existing?.events?.length > 0) {
      // Already migrated — just trim localStorage
      trimLocalStorage(data)
      return
    }

    // Save heavy data to IndexedDB
    const result = await saveData(data)
    // Not stored: localStorage still has the only copy, so leave it alone
    if (result?.ok === false) return

    // Trim localStorage to settings-only
    trimLocalStorage(data)

    if (import.meta.env.DEV)
      console.log(`[DataService] Migrated ${data.events?.length || 0} events to IndexedDB`)
  } catch (err) {
    if (import.meta.env.DEV)
      console.warn('[DataService] Migration error:', err)
  }
}

function trimLocalStorage(data) {
  try {
    const settings = {}
    for (const field of SETTINGS_FIELDS) {
      if (data[field] !== undefined) settings[field] = data[field]
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // If even settings don't fit, clear entirely (IndexedDB has the data)
    try { localStorage.removeItem(STORAGE_KEY) } catch {}
  }
}

export async function initPhotos() {
  const migrated = await migrateFromLocalStorage(STORAGE_KEY)
  const stored = await getAllPhotos()
  return { ...stored, ...migrated }
}

/**
 * Sync photos between local IndexedDB and Supabase Storage.
 * 1. Downloads photos that exist remotely but not locally.
 * 2. Uploads photos that exist locally but not remotely.
 * Returns a map of newly downloaded photos { filename: displayUrl }.
 */
export async function syncPhotosToRemote(localPhotoMap) {
  // No Supabase configured — nothing to sync, not a failure
  if (!supabase) return { downloaded: {}, failedUploads: 0 }

  try {
    const remoteFiles = await listRemotePhotos()
    if (remoteFiles.length === 0 && Object.keys(localPhotoMap).length === 0) return { downloaded: {}, failedUploads: 0 }

    const localNames = new Set(Object.keys(localPhotoMap))
    const remoteNames = new Set(remoteFiles)

    // Download remote photos that are missing locally. Run in bounded-
    // concurrency batches instead of one-at-a-time — sequential awaits meant a
    // new device waited for dozens of round-trips in series before photos showed.
    const toDownload = remoteFiles.filter((name) => !localNames.has(name))
    const downloaded = {}
    const DOWNLOAD_CONCURRENCY = 6

    for (let i = 0; i < toDownload.length; i += DOWNLOAD_CONCURRENCY) {
      const batch = toDownload.slice(i, i + DOWNLOAD_CONCURRENCY)
      await Promise.allSettled(
        batch.map(async (filename) => {
          const blob = await downloadPhoto(filename)
          if (blob) {
            await putPhoto(filename, blob)
            const url = await getPhoto(filename)
            if (url) downloaded[filename] = url
          }
        })
      )
    }

    if (import.meta.env.DEV && toDownload.length > 0) {
      console.log(`[photoSync] Downloaded ${Object.keys(downloaded).length}/${toDownload.length} remote photos`)
    }

    // Upload local photos that are missing remotely
    const toUpload = Object.keys(localPhotoMap).filter((name) => !remoteNames.has(name))
    if (toUpload.length > 0) {
      if (import.meta.env.DEV) console.log(`[photoSync] Uploading ${toUpload.length} local-only photos to remote`)

      const uploadResults = await Promise.allSettled(
        toUpload.map(async (filename) => {
          const blob = await getPhotoBlob(filename)
          if (!blob) return { filename, ok: false, reason: 'no-blob' }
          const result = await uploadPhoto(filename, blob)
          return { filename, ...result, reason: result.ok ? undefined : (result.error || 'upload-failed') }
        })
      )

      const failed = uploadResults
        .map((r) => (r.status === 'fulfilled' ? r.value : { filename: 'unknown', ok: false, reason: 'rejected' }))
        .filter((r) => !r.ok)

      if (failed.length > 0) {
        const noBlob = failed.filter((r) => r.reason === 'no-blob').length
        const uploadErr = failed.length - noBlob
        // Log each unique error reason to help diagnose RLS / bucket issues
        const errorReasons = [...new Set(failed.map((r) => r.reason).filter(Boolean))]
        if (import.meta.env.DEV)
          console.warn(
            `[photoSync] ${failed.length}/${toUpload.length} photo uploads failed` +
            (noBlob > 0 ? ` (${noBlob} missing from local store)` : '') +
            (uploadErr > 0 ? ` (${uploadErr} remote upload errors)` : '') +
            (errorReasons.length > 0 ? `\n  Reasons: ${errorReasons.join(', ')}` : '')
          )
        return { downloaded, failedUploads: failed.length }
      }
    }

    return { downloaded, failedUploads: 0 }
  } catch (err) {
    console.error('[photoSync] syncPhotosToRemote error:', err)
    return { downloaded: {}, failedUploads: 0 }
  }
}

// Re-exports — the store imports these by name from this module.
// Using re-exports instead of wrapper functions eliminates indirection.
export {
  putPhotos as savePhotos,
  clearAllPhotos as clearPhotos,
  deletePhoto as removePhoto,
} from './photoStore'
export {
  testConnection as checkRemoteConnection,
  loadInitialData as fetchRemoteData,
  upsertTimeline as syncTimelineRemote,
  syncEvents as syncEventsRemote,
  deleteTimelineRemote as removeTimelineRemote,
  renameTimelineRemote as renameTimeline,
  deleteEventRemote as removeEventRemote,
} from './db'
