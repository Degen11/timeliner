// ─── Modal z-index stacking manager ─────────────────────
// Tracks open modals and assigns incrementing z-indexes so that
// modals opened from within other modals always render on top.
//
// On touch devices each open layer also gets a browser history entry, so the
// Android back button (or an iOS back swipe) closes the top sheet the way it
// does in a native app, instead of leaving the page.

const BASE_Z = 1100  // Must exceed Leaflet's highest z-index (controls: 1000)
const STEP = 10

let stack = [] // [{ id, onBack }]
let counter = 0

// React Router numbers its history entries (`history.state.idx`). Our entries
// carry on that count, so the number says how many of them are still ahead of
// the page's own entry, even after a filter change replaced the entry's state.
let baseIdx = null
let basePath = null
let stepping = false // a history.go() of ours that hasn't landed yet
let timer = null

const currentIdx = () => window.history.state?.idx
const usesBackButton = () => Boolean(window.matchMedia?.('(pointer: coarse)').matches)

// One history entry per open layer, no more and no less. Runs a tick after
// the change, so a sheet that hands over to the next one costs nothing.
function syncHistory() {
  timer = null
  if (stepping) return
  const idx = currentIdx()
  const wanted = stack.filter((l) => l.onBack).length

  if (baseIdx === null) {
    if (wanted === 0 || !usesBackButton() || !Number.isInteger(idx)) return
    baseIdx = idx
    basePath = window.location.pathname
    // The page is locked behind the sheet; don't let the browser scroll it
    window.history.scrollRestoration = 'manual'
  }

  const depth = idx - baseIdx
  // A link inside the sheet moved on to another page
  if (!Number.isInteger(idx) || depth < 0 || window.location.pathname !== basePath) {
    settle()
  } else if (depth > wanted) {
    stepping = true
    window.history.go(wanted - depth)
  } else if (depth < wanted) {
    for (let next = idx + 1; next <= baseIdx + wanted; next++) {
      window.history.pushState({ ...window.history.state, idx: next }, '')
    }
  } else if (depth === 0) {
    settle()
  }
}

function settle() {
  baseIdx = null
  window.history.scrollRestoration = 'auto'
}

function scheduleSync() {
  if (typeof window === 'undefined' || timer !== null) return
  timer = setTimeout(syncHistory, 0)
}

function handlePopState() {
  if (baseIdx === null) return
  if (window.location.pathname !== basePath) {
    stepping = false
  } else if (stepping) {
    stepping = false
  } else {
    // Back was pressed: close the layers whose entry is gone, top one first
    const depth = Math.max(0, (currentIdx() ?? baseIdx) - baseIdx)
    const layers = stack.filter((l) => l.onBack)
    for (const layer of layers.slice(depth).reverse()) layer.onBack()
  }
  scheduleSync()
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', handlePopState)
}

/** `onBack` closes the layer; without it the back button ignores the layer. */
export function pushModal(onBack) {
  const id = ++counter
  const zIndex = BASE_Z + stack.length * STEP
  stack.push({ id, onBack })
  scheduleSync()
  return { id, zIndex }
}

export function popModal(id) {
  stack = stack.filter((l) => l.id !== id)
  scheduleSync()
}

/** True if any modal/lightbox is currently open. */
export function isModalOpen() {
  return stack.length > 0
}
