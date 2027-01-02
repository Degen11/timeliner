// Registers the service worker and brings in new versions. On desktop a new
// version takes over by itself. A phone keeps the app open for days, and
// swapping the files under it breaks parts that haven't loaded yet, so there it
// waits until the person taps Update or the app is next started from scratch.
import useTimelineStore from '@/store/useTimelineStore'
import { UPDATE_CHECK_MS } from '@/utils/constants'
import { isTouchDevice } from '@/utils/platform'

const TOAST_ID = 'app-update'

function takeOver(worker) {
  worker.postMessage({ type: 'SKIP_WAITING' })
}

function offerUpdate(worker) {
  useTimelineStore.getState().showToast('A new version of Timeliner is ready', {
    id: TOAST_ID,
    duration: Infinity,
    actionLabel: 'Update',
    onAction: () => {
      navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true })
      takeOver(worker)
    },
  })
}

function handleWaiting(worker) {
  // Without a controller this is the first install, not an update
  if (!worker || !navigator.serviceWorker.controller) return
  if (isTouchDevice()) offerUpdate(worker)
  else takeOver(worker)
}

export async function startServiceWorker() {
  let registration
  try {
    registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' })
  } catch {
    return // Private windows and some in-app browsers refuse; the site still works
  }
  if (!registration) return
  handleWaiting(registration.waiting)
  registration.addEventListener('updatefound', () => {
    const worker = registration.installing
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed') handleWaiting(worker)
    })
  })

  // Browsers look for a new version when a page loads, which an app brought
  // back from the background doesn't do
  let checkedAt = Date.now()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !isTouchDevice()) return
    if (Date.now() - checkedAt < UPDATE_CHECK_MS) return
    checkedAt = Date.now()
    registration.update().catch(() => {})
  })
}

export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  window.addEventListener('load', startServiceWorker, { once: true })
}
