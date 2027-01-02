// Part of the service worker (workbox.importScripts in vite.config.js).

// ── Changing over from the first service worker ──
// Pages it served don't know how to let a waiting version in, so the first
// version with this file takes over by itself, the way they all used to.
const CHANGED_OVER = 'updates-wait'

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.has(CHANGED_OVER).then(async (done) => {
      if (done) return
      await caches.open(CHANGED_OVER)
      await self.skipWaiting()
    }),
  )
})

// ── Sharing into the app ──
// When someone shares text or a file to the installed app, the system posts it to
// /share-target. It's answered here and kept on the device: src/lib/launch.js
// picks it up. Nothing is sent to the server.
const SHARED_CACHE = 'shared-in'

async function receiveShare(request) {
  try {
    const form = await request.formData()
    const parts = ['title', 'text', 'url'].map((key) => String(form.get(key) || '').trim())
    const file = form.get('file')
    const hasFile = file instanceof File && file.size > 0
    // A plain text file holds writing to read, like pasted text
    const isText = hasFile && (/\.txt$/i.test(file.name) || (file.type === 'text/plain' && !/\.\w+$/.test(file.name)))
    if (isText) parts.push((await file.text()).trim())

    await caches.delete(SHARED_CACHE)
    const cache = await caches.open(SHARED_CACHE)
    // Many apps repeat the title or the link inside the text
    const text = parts.filter((part, i) => part && !parts.some((other, j) => j !== i && other.includes(part) && (other !== part || j < i)))
    await cache.put('/shared/text', new Response(text.join('\n\n')))
    if (hasFile && !isText) {
      await cache.put(
        '/shared/file',
        new Response(file, {
          headers: {
            'Content-Type': file.type || 'application/octet-stream',
            'X-File-Name': encodeURIComponent(file.name),
          },
        }),
      )
    }
    return Response.redirect('/?action=shared', 303)
  } catch {
    return Response.redirect('/?action=import', 303)
  }
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'POST') return
  if (new URL(event.request.url).pathname !== '/share-target') return
  event.respondWith(receiveShare(event.request))
})
