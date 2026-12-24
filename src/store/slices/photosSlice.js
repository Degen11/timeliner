import { TOAST_DURATION, UNDO_WINDOW_MS } from '@/utils/constants'
import {
  initPhotos,
  savePhotos,
  removePhoto,
  syncPhotosToRemote,
} from '@/lib/dataService'
import { uploadPhotos } from '@/lib/photoSync'
import { deleteRemotePhoto } from '@/lib/photoSync'
import { getPhotoBlob } from '@/lib/photoStore'
import { commitEvents } from './eventsSlice'
import { pluralize } from '@/utils/ui'

// Photos deleted a moment ago: filename → { url, index, timer }. The files stay
// until the undo window closes, so Undo and Ctrl+Z can bring them back.
const pendingDeletes = new Map()

const isLinked = (events, filename) => events?.some((e) => e.photos?.includes(filename))

export function createPhotosSlice(set, get, { persist, sync }) {
  const usedElsewhere = (filename) => {
    const { timelines, activeTimelineId } = get()
    return timelines.some((t) => t.id !== activeTimelineId && isLinked(t.events, filename))
  }

  const restorePhoto = (filename) => {
    const pending = pendingDeletes.get(filename)
    if (!pending) return
    clearTimeout(pending.timer)
    pendingDeletes.delete(filename)
    const photoOrder = [...get().photoOrder]
    if (!photoOrder.includes(filename)) photoOrder.splice(pending.index, 0, filename)
    set({ photoMap: { ...get().photoMap, [filename]: pending.url }, photoOrder })
    persist({ ...get(), photoOrder })
  }

  const linkTo = (filename, hasPhoto) =>
    commitEvents(get, set, (events) =>
      events.map((e) => {
        const has = Boolean(e.photos?.includes(filename))
        if (has === hasPhoto(e)) return e
        const others = (e.photos || []).filter((p) => p !== filename)
        return { ...e, photos: has ? others : [...others, filename] }
      }),
      { persist, sync }
    )

  return {
    photoMap: {},
    photoOrder: [],
    photoUploadProgress: null, // { loaded, total } or null when idle

    setPhotoUploadProgress: (progress) => set({ photoUploadProgress: progress }),

    addToPhotoMap: (entries) => {
      const photoMap = { ...get().photoMap, ...entries }
      const currentOrder = get().photoOrder
      const newNames = Object.keys(entries).filter((name) => !currentOrder.includes(name))
      const photoOrder = [...currentOrder, ...newNames]
      set({ photoMap, photoOrder })
      persist({ ...get(), photoOrder })
      savePhotos(entries).then(async (result) => {
        if (result?.oversized?.length) {
          const names = result.oversized.join(', ')
          get().showToast(`Photo too large to save (max 10 MB): ${names}`, {
            variant: 'error',
            duration: TOAST_DURATION.LONG,
          })
        }
        if (result?.ok === false) {
          get().showToast('This browser couldn’t save your photos. Its storage may be full, so they’ll be gone after a reload.', {
            variant: 'error',
            duration: TOAST_DURATION.LONG,
          })
        }
        if (result?.unreadable?.length) {
          get().showToast(`Timeliner couldn’t read ${result.unreadable.join(', ')}. Try saving it as a JPG or PNG.`, {
            variant: 'error',
            duration: TOAST_DURATION.LONG,
          })
        }
        // Upload to Supabase Storage in the background
        const uploadable = Object.keys(entries).filter((f) => !result?.oversized?.includes(f))
        const blobs = await Promise.all(uploadable.map((f) => getPhotoBlob(f).then((b) => [f, b])))
        const blobEntries = {}
        for (const [filename, blob] of blobs) {
          if (blob) blobEntries[filename] = blob
          else if (import.meta.env.DEV) console.warn('[photoSync] No blob for', filename, '— skipping upload')
        }
        const count = Object.keys(blobEntries).length
        if (count > 0) {
          if (import.meta.env.DEV) console.log(`[photoSync] Uploading ${count} new photo(s) to Supabase…`)
          const { succeeded, failed } = await uploadPhotos(blobEntries)
          if (import.meta.env.DEV && succeeded.length > 0) console.log(`[photoSync] ${succeeded.length} photo(s) uploaded`)
          if (failed.length > 0) {
            if (import.meta.env.DEV) console.warn(`[photoSync] ${failed.length} photo upload(s) failed:`, failed)
            get().showToast(
              `${pluralize(failed.length, 'photo')} saved on this device but not in the cloud yet. Timeliner tries again next time you open it.`,
              { variant: 'warning', duration: TOAST_DURATION.LONG }
            )
          }
        } else {
          if (import.meta.env.DEV) console.log('[photoSync] No blobs to upload (saved locally only)')
        }
      })
    },

    getPhotoUrl: (filename) => {
      return get().photoMap[filename] || null
    },

    attachPhotoToEvent: (filename, eventId) => {
      commitEvents(get, set, (events) =>
        events.map((e) => {
          if (e.id === eventId) {
            const photos = e.photos || []
            if (!photos.includes(filename)) return { ...e, photos: [...photos, filename] }
          }
          return e
        }),
        { persist, sync }
      )
    },

    detachPhotoFromEvent: (filename, eventId) => {
      commitEvents(get, set, (events) =>
        events.map((e) =>
          e.id === eventId ? { ...e, photos: (e.photos || []).filter((p) => p !== filename) } : e
        ),
        { persist, sync }
      )
    },

    /**
     * Link a photo to one event only, or to none (`eventId` null), as a single
     * undo step.
     */
    relinkPhoto: (filename, eventId) => linkTo(filename, (e) => e.id === eventId),

    /**
     * Delete a photo, with Undo. The file goes once the undo window closes,
     * unless the photo is linked again by then.
     */
    deletePhoto: (filename) => {
      const timelineId = get().activeTimelineId
      const linkedIds = new Set(get().events.filter((e) => e.photos?.includes(filename)).map((e) => e.id))
      const relink = () => {
        if (linkedIds.size > 0 && get().activeTimelineId === timelineId)
          linkTo(filename, (e) => linkedIds.has(e.id) || Boolean(e.photos?.includes(filename)))
      }
      const unlink = () => {
        if (linkedIds.size > 0) linkTo(filename, () => false)
      }

      // The file belongs to another timeline too, so it only leaves this one
      if (usedElsewhere(filename)) {
        unlink()
        get().showToast('Photo removed from this timeline. Another one still uses it.', {
          duration: TOAST_DURATION.MEDIUM,
          actionLabel: 'Undo',
          onAction: relink,
        })
        return
      }

      const { [filename]: url, ...rest } = get().photoMap
      const index = Math.max(0, get().photoOrder.indexOf(filename))
      const photoOrder = get().photoOrder.filter((n) => n !== filename)
      const timer = setTimeout(() => {
        if (isLinked(get().events, filename) || usedElsewhere(filename)) {
          restorePhoto(filename)
          return
        }
        pendingDeletes.delete(filename)
        removePhoto(filename)
        deleteRemotePhoto(filename) // Remove from Supabase Storage
      }, UNDO_WINDOW_MS)
      pendingDeletes.set(filename, { url, index, timer })
      set({ photoMap: rest, photoOrder })
      persist({ ...get(), photoOrder })
      unlink()
      get().showToast('Photo deleted', {
        duration: TOAST_DURATION.MEDIUM,
        actionLabel: 'Undo',
        onAction: () => {
          restorePhoto(filename)
          relink()
        },
      })
    },

    /** After undo or redo: photos the events link to again aren't deleted. */
    _keepLinkedPhotos: () => {
      for (const filename of [...pendingDeletes.keys()]) {
        if (isLinked(get().events, filename)) restorePhoto(filename)
      }
    },

    reorderPhotos: (fromName, toName) => {
      const order = [...get().photoOrder]
      const fromIdx = order.indexOf(fromName)
      const toIdx = order.indexOf(toName)
      if (fromIdx === -1 || toIdx === -1) return
      order.splice(fromIdx, 1)
      order.splice(toIdx, 0, fromName)
      set({ photoOrder: order })
      persist({ ...get(), photoOrder: order })
    },

    // ─── Hydrate photos from IndexedDB on startup ────────

    hydratePhotos: async () => {
      const photos = await initPhotos()
      if (Object.keys(photos).length > 0) {
        // Photos added while these were loading stay
        const photoMap = { ...photos, ...get().photoMap }
        const validOrder = get().photoOrder.filter((name) => name in photoMap)
        const newPhotos = Object.keys(photoMap).filter((name) => !validOrder.includes(name))
        const photoOrder = [...validOrder, ...newPhotos]
        set({ photoMap, photoOrder })
      }
    },

    // ─── Sync remote photos to local on startup ──────────

    syncRemotePhotos: async () => {
      const { downloaded, failedUploads } = await syncPhotosToRemote(get().photoMap)
      for (const filename of Object.keys(downloaded || {})) {
        // Deleted here while the cloud's list was loading
        if (pendingDeletes.has(filename)) delete downloaded[filename]
      }
      if (downloaded && Object.keys(downloaded).length > 0) {
        const photoMap = { ...get().photoMap, ...downloaded }
        const currentOrder = get().photoOrder
        const newNames = Object.keys(downloaded).filter((n) => !currentOrder.includes(n))
        const photoOrder = [...currentOrder, ...newNames]
        set({ photoMap, photoOrder })
      }
      if (failedUploads > 0) {
        get().showToast(
          `${pluralize(failedUploads, 'photo')} saved on this device but not in the cloud yet. Timeliner tries again next time you open it.`,
          { variant: 'warning', duration: TOAST_DURATION.LONG }
        )
      }
    },
  }
}
