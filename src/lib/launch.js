// What the app was opened to do: a home-screen shortcut (`/?action=add`), or
// text and files shared from another app, which public/sw-extras.js
// leaves in a cache before it opens `/?action=shared`.
//
// Importing this takes the action out of the address, before the router reads
// it, so a reload doesn't do it again. main.jsx imports it first.

const SHARED_CACHE = 'shared-in' // keep in sync with public/sw-extras.js
const ACTIONS = ['add', 'import', 'shared']

export function readLaunchAction() {
  const url = new URL(window.location.href)
  const action = url.searchParams.get('action')
  if (url.pathname !== '/' || action === null) return null
  url.searchParams.delete('action')
  window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
  return ACTIONS.includes(action) ? action : null
}

export const LAUNCH_ACTION = readLaunchAction()

/** What another app shared: { text, file }. Each share is handed over once. */
export async function takeShared() {
  const nothing = { text: '', file: null }
  try {
    const cache = await caches.open(SHARED_CACHE)
    const [text, file] = await Promise.all([cache.match('/shared/text'), cache.match('/shared/file')])
    const shared = {
      text: text ? await text.text() : '',
      file: file
        ? new File([await file.blob()], decodeURIComponent(file.headers.get('X-File-Name') || 'shared'), {
            type: file.headers.get('Content-Type') || '',
          })
        : null,
    }
    await caches.delete(SHARED_CACHE)
    return shared
  } catch {
    return nothing
  }
}
