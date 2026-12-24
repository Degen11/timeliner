// Post-build prerender: renders the real app for the public, indexable routes and
// bakes the resulting markup + per-route <head> tags into static HTML, so crawlers
// that don't run JavaScript (AI crawlers, some link unfurlers) see actual content.
//
//   /         → dist/index.html
//   /privacy  → dist/privacy.html (served at /privacy via a rewrite in vercel.json)
//   (unknown) → dist/404.html     (Vercel serves it with a 404 for any unmatched path)
//
// It also writes dist/s.html, an empty noindex shell for /s: that page's content
// depends on the link, so it must not arrive carrying the landing page's.
//
// How: load the built HTML into jsdom, load src/main.jsx through Vite's SSR module
// loader (so aliases, the React Compiler and env handling match the real build),
// let it render into #root with effects running (useDocumentMeta updates the head),
// then serialize. The browser still boots with createRoot, which replaces this
// markup with an identical render — it's there for first paint and for crawlers.
//
// The prerendered markup is only correct for first-time visitors on its own path,
// so an inline script right after #root (scripts/prerenderGate.mjs) removes it for anything else (another
// route given the service worker's cached index.html, or a returning visitor with saved data on
// "/", who'd otherwise see the landing page flash before their timeline).

import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { JSDOM } from 'jsdom'
import { createServer } from 'vite'
import { removalScript, missingCspHashes } from './prerenderGate.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dist = path.join(root, 'dist')
const ORIGIN = 'https://www.timeliner.app'
const RENDER_SETTLE_MS = 1500

// Expected noise from running the app without IndexedDB or Supabase; anything
// else the app logs during prerender still gets through.
const EXPECTED_LOG_RE = /IndexedDB API missing|Supabase (env vars missing|offline)/

const ROUTES = [
  { path: '/', out: 'index.html' },
  { path: '/privacy', out: 'privacy.html' },
  // Right for every path it's served on, so it needs no removal script
  { path: '/404', out: '404.html', gate: false, noindex: true },
]

// Prerendering must not touch the real backend: without these the app runs in
// local-only mode (see src/lib/supabase.js).
delete process.env.VITE_SUPABASE_URL
delete process.env.VITE_SUPABASE_ANON_KEY

function filterExpectedLogs() {
  for (const level of ['log', 'warn', 'error']) {
    const original = console[level]
    console[level] = (...args) => {
      const text = args.map((a) => (a instanceof Error ? a.message : String(a))).join(' ')
      if (!EXPECTED_LOG_RE.test(text)) original(...args)
    }
  }
}

// index.html's JSON-LD describes the landing page, FAQ included. Other public
// pages swap the FAQ for their own WebPage entry; noindex pages carry none.
function setStructuredData(document, route) {
  const script = document.querySelector('script[type="application/ld+json"]')
  if (route.noindex) return script.remove()
  const data = JSON.parse(script.textContent)
  const url = `${ORIGIN}${route.path}`
  data['@graph'] = data['@graph'].filter((node) => node['@type'] !== 'FAQPage')
  data['@graph'].push({
    '@type': 'WebPage',
    '@id': `${url}#webpage`,
    url,
    name: document.title,
    description: document.querySelector('meta[name="description"]').content,
    dateModified: document.querySelector('#root time[datetime]')?.getAttribute('datetime'),
    inLanguage: 'en',
    isPartOf: { '@id': `${ORIGIN}/#website` },
    about: { '@id': `${ORIGIN}/#app` },
  })
  script.textContent = `\n    ${JSON.stringify(data, null, 2).replace(/\n/g, '\n    ')}\n    `
}

/** The page /s starts from, before the app has loaded the shared timeline. */
function buildSharedShell(template) {
  const dom = new JSDOM(template)
  const { document } = dom.window
  const title = 'Shared timeline — Timeliner'
  const description = 'A read-only timeline someone shared from Timeliner.'
  document.title = title
  for (const [selector, content] of [
    ['meta[name="description"]', description],
    ['meta[name="robots"]', 'noindex, follow'],
    ['meta[property="og:title"]', title],
    ['meta[property="og:description"]', description],
    ['meta[name="twitter:title"]', title],
    ['meta[name="twitter:description"]', description],
  ]) {
    document.querySelector(selector).setAttribute('content', content)
  }
  // The timeline's address is in the query, which a static file can't know
  document.querySelector('link[rel="canonical"]').remove()
  document.querySelector('meta[property="og:url"]').remove()
  setStructuredData(document, { noindex: true })
  // Added to the text because jsdom escapes markup inside a noscript element
  const noscript =
    '<noscript><h1>Shared timeline</h1><p>Turn on JavaScript to see this timeline. <a href="/">Go to Timeliner</a></p></noscript>'
  return dom.serialize().replace('<div id="root"></div>', (rootEl) => rootEl + noscript)
}

function installGlobals(window) {
  // Expose the jsdom window as the global environment the app modules expect.
  for (const key of Object.getOwnPropertyNames(window)) {
    if (key in globalThis) continue
    try {
      globalThis[key] = window[key]
    } catch {
      // read-only globals — skip
    }
  }
  for (const key of ['window', 'self', 'document', 'navigator', 'location', 'history', 'localStorage', 'sessionStorage']) {
    Object.defineProperty(globalThis, key, { value: window[key], configurable: true, writable: true })
  }
  globalThis.window = window

  // APIs jsdom doesn't implement (mirrors src/test/setup.js).
  const noopObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return []
    }
  }
  window.IntersectionObserver = globalThis.IntersectionObserver = noopObserver
  window.ResizeObserver = globalThis.ResizeObserver = noopObserver
  window.matchMedia = globalThis.matchMedia = (query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent: () => false,
  })
  window.scrollTo = globalThis.scrollTo = () => {}
  window.HTMLElement.prototype.scrollIntoView = () => {}
}

async function prerender(template, route) {
  const dom = new JSDOM(template, { url: `${ORIGIN}${route.path}`, pretendToBeVisual: true })
  const { document } = dom.window
  installGlobals(dom.window)

  const originalHead = new Set(document.head.children)
  const originalBody = new Set(document.body.children)

  const vite = await createServer({
    root,
    configFile: path.join(root, 'vite.config.js'),
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  })

  try {
    await vite.ssrLoadModule('/src/main.jsx')
    await new Promise((resolve) => setTimeout(resolve, RENDER_SETTLE_MS))

    const rootEl = document.getElementById('root')
    if (!rootEl || !rootEl.querySelector('h1')) {
      throw new Error(`prerender of ${route.path} produced no <h1>`)
    }

    // Drop anything the runtime injected outside #root (analytics script, toast
    // styles, portals) — the client adds its own when it boots.
    for (const el of [...document.head.children]) {
      if (!originalHead.has(el) && el.tagName !== 'META' && el.tagName !== 'TITLE') el.remove()
    }
    for (const el of [...document.body.children]) {
      if (!originalBody.has(el)) el.remove()
    }
    if (route.path !== '/') setStructuredData(document, route)
    document.documentElement.removeAttribute('style')
    document.documentElement.classList.remove('dark')
    if (!document.documentElement.getAttribute('class')) document.documentElement.removeAttribute('class')

    const wrapper = document.createElement('div')
    wrapper.setAttribute('data-prerender-path', route.path)
    wrapper.innerHTML = rootEl.innerHTML
    const html = dom.serialize()
    const rootMarkup = `<div id="root">${wrapper.outerHTML}</div>${route.gate === false ? '' : removalScript(route.path)}`
    const serializedRoot = rootEl.outerHTML
    if (!html.includes(serializedRoot)) throw new Error('could not locate #root in serialized HTML')
    return html.replace(serializedRoot, rootMarkup)
  } finally {
    await vite.close()
    dom.window.close()
  }
}

// The removal script is allowed by hash, not 'unsafe-inline': refuse to ship
// HTML whose inline script the CSP would block
const vercelConfig = JSON.parse(await readFile(path.join(root, 'vercel.json'), 'utf8'))
const csp = vercelConfig.headers
  .flatMap((h) => h.headers)
  .find((h) => h.key === 'Content-Security-Policy')?.value || ''
const missing = missingCspHashes(csp)
if (missing.length > 0) {
  throw new Error(`vercel.json CSP script-src is missing ${missing.join(' ')} — run node scripts/prerenderGate.mjs`)
}

filterExpectedLogs()
const template = await readFile(path.join(dist, 'index.html'), 'utf8')
for (const route of ROUTES) {
  const html = await prerender(template, route)
  await writeFile(path.join(dist, route.out), html)
  console.log(`prerendered ${route.path} → dist/${route.out} (${Math.round(html.length / 1024)} KB)`)
}
await writeFile(path.join(dist, 's.html'), buildSharedShell(template))
console.log('wrote dist/s.html')
// Timers started by the rendered app (the landing page's demos) would keep Node alive.
process.exit(0)
