// Putting Timeliner on the home screen. Chrome and Edge on Android hand over an
// event that opens their install dialog; everywhere else the person does it
// from the browser's own menu (see InstallSheet).
import { isStandalone, isTouchDevice } from '@/utils/platform'

let promptEvent = null
let installed = false
const listeners = new Set()
const emit = () => listeners.forEach((fn) => fn())

/** Call before the app renders: the browser offers the event once, early. */
export function watchInstall() {
  window.addEventListener('beforeinstallprompt', (e) => {
    // Desktop browsers keep their own install button and behavior
    if (!isTouchDevice()) return
    e.preventDefault()
    promptEvent = e
    emit()
  })
  window.addEventListener('appinstalled', () => {
    promptEvent = null
    installed = true
    emit()
  })
}

export function subscribeInstall(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Worth offering: on a phone or tablet, in a browser tab. */
export const canOfferInstall = () => isTouchDevice() && !isStandalone() && !installed

/** Opens the browser's install dialog. False when it has none to open. */
export async function promptInstall() {
  if (!promptEvent) return false
  const event = promptEvent
  // Each event opens one dialog; the browser sends a new one if it's turned down
  promptEvent = null
  try {
    await event.prompt()
    return true
  } catch {
    return false
  }
}
