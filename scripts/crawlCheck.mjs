// Crawl the built site the way a scraper without JavaScript does: apply the
// redirects, rewrites and headers in vercel.json to dist/, start from robots.txt
// and the sitemap, follow every internal link, and check what comes back.
// Run it after `npm run build`: `npm run check:crawl`.

import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { JSDOM } from 'jsdom'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dist = path.join(root, 'dist')
const config = JSON.parse(readFileSync(path.join(root, 'vercel.json'), 'utf8'))
const ORIGIN = 'https://www.timeliner.app'
const MIN_TEXT_LENGTH = 1000 // a public page has at least this much readable text

const failures = []
const check = (ok, message) => {
  if (!ok) failures.push(message)
}

// Enough of Vercel's path syntax for this file: ":name" and ":name(regex)" segments, and regex groups
const matches = (source, pathname) =>
  new RegExp(`^${source.replace(/:\w+(\([^)]*\))?/g, (_, pattern) => pattern || '[^/]+')}$`).test(pathname)

/** What Vercel would answer: { status, location, file, api, headers }. */
function request(pathname) {
  if (config.trailingSlash === false && pathname !== '/' && pathname.endsWith('/')) {
    return { status: 308, location: pathname.replace(/\/+$/, '') }
  }
  const redirect = config.redirects.find((r) => !r.has && matches(r.source, pathname))
  if (redirect) return { status: redirect.permanent ? 308 : 307, location: redirect.destination }

  const headers = {}
  for (const rule of config.headers) {
    if (matches(rule.source, pathname)) for (const { key, value } of rule.headers) headers[key.toLowerCase()] = value
  }
  const serve = (target, status = 200) => {
    const file = path.join(dist, target === '/' ? 'index.html' : target)
    return existsSync(file) && statSync(file).isFile() ? { status, file, headers } : null
  }
  const direct = serve(pathname)
  if (direct) return direct
  // `has` rules need headers or a query, which this crawler doesn't send
  const rewrite = config.rewrites.find((r) => !r.has && matches(r.source, pathname))
  if (rewrite?.destination.startsWith('/api/')) return { status: 200, api: true, headers }
  return (rewrite && serve(rewrite.destination)) || serve('/404.html', 404) || { status: 404, headers }
}

function readPage(pathname) {
  const res = request(pathname)
  if (!res.file) return { res }
  const { document } = new JSDOM(readFileSync(res.file, 'utf8')).window
  const meta = (selector) => document.querySelector(selector)?.getAttribute('content') || ''
  const page = {
    title: document.title,
    description: meta('meta[name="description"]'),
    robots: meta('meta[name="robots"]'),
    canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href') || null,
    ogUrl: meta('meta[property="og:url"]'),
    h1: [...document.querySelectorAll('h1')].map((h) => h.textContent),
    links: [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')),
    ids: new Set([...document.querySelectorAll('[id]')].map((el) => el.id)),
    jsonLd: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent)),
  }
  document.querySelectorAll('script, style, svg').forEach((el) => el.remove())
  page.text = document.body.textContent.replace(/\s+/g, ' ').trim()
  return { res, page }
}

// ── robots.txt, llms.txt and the sitemap are real files ──
for (const file of ['/robots.txt', '/sitemap.xml', '/llms.txt', '/favicon.ico', '/og-image.png']) {
  check(request(file).status === 200, `${file} is missing`)
}
const sitemap = readFileSync(path.join(dist, 'sitemap.xml'), 'utf8')
const sitemapUrls = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1])
check(sitemapUrls.length > 0, 'the sitemap is empty')

// ── Every public page, reached from the sitemap and then by links ──
const queue = sitemapUrls.map((url) => new URL(url).pathname)
const seen = new Set()
const titles = new Map()
while (queue.length > 0) {
  const pathname = queue.shift()
  if (seen.has(pathname)) continue
  seen.add(pathname)
  const { res, page } = readPage(pathname)
  check(res.status === 200, `${pathname} answers ${res.status}${res.location ? ` → ${res.location}` : ''}`)
  if (!page) continue

  const url = `${ORIGIN}${pathname}`
  check(sitemapUrls.includes(url), `${pathname} is linked but not in the sitemap`)
  check(page.canonical === url, `${pathname} canonical is ${page.canonical}`)
  check(page.ogUrl === url, `${pathname} og:url is ${page.ogUrl}`)
  check(page.robots.startsWith('index') && !res.headers['x-robots-tag'], `${pathname} is not indexable`)
  check(page.h1.length === 1, `${pathname} has ${page.h1.length} h1s`)
  check(page.description.length >= 50, `${pathname} has a short description`)
  check(page.text.length >= MIN_TEXT_LENGTH, `${pathname} has only ${page.text.length} characters without JavaScript`)
  check(!titles.has(page.title), `${pathname} shares its title with ${titles.get(page.title)}`)
  titles.set(page.title, pathname)

  // Every @id a node points to is defined on the page
  const nodes = page.jsonLd.flatMap((data) => data['@graph'] || [data])
  const defined = new Set(nodes.map((n) => n['@id']))
  for (const node of nodes) {
    for (const [key, value] of Object.entries(node)) {
      if (value?.['@id']) check(defined.has(value['@id']), `${pathname} JSON-LD ${node['@type']}.${key} points nowhere`)
    }
  }
  check(nodes.some((n) => n.url === url), `${pathname} JSON-LD doesn't describe this page`)

  for (const href of page.links) {
    if (href.startsWith('#')) check(page.ids.has(href.slice(1)), `${pathname} links to missing ${href}`)
    else if (href.startsWith('/')) queue.push(new URL(href, ORIGIN).pathname)
  }
  console.log(`${res.status} ${pathname} "${page.title}" ${page.text.length} chars, ${page.links.length} links`)
}
for (const url of sitemapUrls) check(url.startsWith(`${ORIGIN}/`), `${url} is not on the canonical host`)

// ── Links in llms.txt ──
for (const [, url] of readFileSync(path.join(dist, 'llms.txt'), 'utf8').matchAll(/\]\((.*?)\)/g)) {
  check(sitemapUrls.includes(url), `llms.txt links to ${url}, which isn't a public page`)
}

// ── Unknown paths are real 404s ──
for (const pathname of ['/nope', '/a/b/c', '/og/not%20an%20id', '/share/an-id-far-too-long-to-be-real', '/.env', '/wp-login.php']) {
  const { res, page } = readPage(pathname)
  check(res.status === 404, `${pathname} answers ${res.status}`)
  check(page?.robots.startsWith('noindex') && !page.canonical, `${pathname} should be noindex with no canonical`)
  check(page?.h1[0] === 'Page not found', `${pathname} doesn't show the 404 page`)
  check(page?.jsonLd.length === 0, `${pathname} carries the site's structured data`)
}

// ── Shared timelines stay out of search and don't carry the landing page ──
const shared = readPage('/s')
check(shared.res.headers['x-robots-tag'] === 'noindex', '/s has no X-Robots-Tag: noindex')
check(shared.page?.robots.startsWith('noindex') && !shared.page.canonical, '/s should be noindex with no canonical')
check(!shared.page?.text.includes('Turn a page of writing'), '/s carries the landing page')
check(shared.page?.h1[0] === 'Shared timeline', '/s says nothing without JavaScript')
check(request('/share/abc').api && request('/og/abc').api, '/share/:id and /og/:id should reach the API')

// ── Duplicate addresses redirect ──
for (const [from, to] of [['/timeline', '/'], ['/privacy/', '/privacy'], ['/privacy.html', '/privacy']]) {
  const res = request(from)
  check(res.status === 308 && res.location === to, `${from} should redirect to ${to}`)
}

if (failures.length > 0) {
  console.error(`\n${failures.length} crawl problem(s):\n${failures.map((f) => `  - ${f}`).join('\n')}`)
  process.exit(1)
}
console.log('crawl check passed')
