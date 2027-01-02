// Where the app is running. Read at call time: a phone can gain a mouse, and a
// tab can be turned into an installed app while it's open.

const matches = (query) => Boolean(window.matchMedia?.(query)?.matches)

/** A phone or tablet: fingers are the main way in. Desktops are never this. */
export const isTouchDevice = () => matches('(pointer: coarse)')

/** Running from the home screen, in a window without browser controls. */
export const isStandalone = () => matches('(display-mode: standalone)') || navigator.standalone === true

/** Installed on a phone or tablet. Installed desktop windows work like the website. */
export const isInstalledApp = () => isTouchDevice() && isStandalone()

/** iPhone or iPad, in any browser (an iPad says it's a Mac, but has touch). */
export const isIOS = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
