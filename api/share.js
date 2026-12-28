import { createClient } from '@supabase/supabase-js'
import { getClientIP, limitRequest, applySecurityHeaders, applyCorsHeaders } from './_rateLimit.js'
import { YEAR_S, MISSING_CACHE_CONTROL, shareCacheControl, tagShare } from './_cache.js'

// ─── Supabase client for server-side share storage ───────
// Requires the service role key in production: shared_timelines has RLS with
// no policies, so only service_role (which bypasses RLS) can read or insert.
// The anon-key fallback only works against a DB that still has the old open
// policies (see supabase-migration.sql).
const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  process.env.SUPABASE_ANON_KEY

const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null

// Social-media / search-engine crawlers that need OG meta tags
const CRAWLER_UA_RE =
  /facebookexternalhit|Facebot|Twitterbot|LinkedInBot|Slackbot|WhatsApp|TelegramBot|Discordbot|Googlebot|bingbot|Embedly|Quora Link Preview|Showyoubot|outbrain|pinterest|vkShare|W3C_Validator/i

// Assistants fetching a link because a person handed it to them. They don't run
// the app's JavaScript, so they get the events themselves as plain HTML: the same
// data the link shows anyone. Training and indexing crawlers are left out on
// purpose (robots.txt keeps them away from shares). vercel.json lists names from
// both patterns, so /s?id= links work too; a test keeps them in step.
const READER_UA_RE =
  /ChatGPT-User|Claude-User|Perplexity-User|MistralAI-User|DuckAssistBot|meta-externalfetcher|Google-NotebookLM/i

const RATE_LIMIT_MAX_REQUESTS = 20
const RATE_LIMIT_DAILY_MAX = 500
const MAX_SHARE_SIZE = 500_000
const MAX_SHARE_ID_LENGTH = 20
const MAX_META_TITLE_LENGTH = 200
const MAX_META_DESCRIPTION_LENGTH = 500
const ALLOWED_EXPIRY_DAYS = [30, 90, 365]
const DEFAULT_EXPIRY_DAYS = 90
// PostgREST's code for .single() finding nothing
const NO_ROWS_CODE = 'PGRST116'
const MS_PER_DAY = 86_400_000

// ─── Helpers ─────────────────────────────────────────────

function generateShareId() {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  let id = ''
  const bytes = new Uint8Array(10)
  crypto.getRandomValues(bytes)
  for (const b of bytes) id += chars[b % chars.length]
  return id
}

/**
 * Resolve the public origin for canonical/OG/redirect URLs.
 *
 * The request Host header is attacker-controllable and must not be reflected
 * into OG previews or redirect targets (link-preview poisoning / open redirect).
 * Prefer an explicitly configured origin; only fall back to the Host header for
 * self-hosted/dev setups that haven't configured one.
 */
function getTrustedOrigin(req) {
  const configured = process.env.PUBLIC_BASE_URL || process.env.ALLOWED_ORIGIN
  if (configured && configured !== '*') return configured.replace(/\/+$/, '')
  const host = req.headers.host
  return host ? `https://${host}` : ''
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function formatEventDate(event) {
  const range = [event.dateStart, event.dateEnd].filter(Boolean).join(' to ')
  if (!range) return 'No date'
  if (event.datePrecision === 'approximate') return `About ${range}`
  if (event.datePrecision === 'decade') return `${range} (decade)`
  return range
}

function buildEventHtml(event) {
  const list = (value) => (Array.isArray(value) ? value.filter(Boolean).join(', ') : '')
  const details = [
    ['Date', formatEventDate(event)],
    ['People', list(event.people)],
    ['Place', event.location],
    ['Tags', list(event.tags)],
  ].filter(([, value]) => value)
  return `<li>
      <h2>${escapeHtml(event.title)}</h2>
      ${details.map(([label, value]) => `<p>${label}: ${escapeHtml(value)}</p>`).join('\n      ')}
      ${event.description ? `<p>${escapeHtml(event.description)}</p>` : ''}
    </li>`
}

/** The whole timeline as plain HTML, oldest first, undated events last. */
function buildReaderBody(title, description, events, spaUrl) {
  const year = (e) => parseInt(e.dateStart, 10)
  const sorted = events
    .filter((e) => e && e.title)
    .sort((a, b) => {
      if (!a.dateStart || !b.dateStart) return Number(!a.dateStart) - Number(!b.dateStart)
      return year(a) - year(b) || String(a.dateStart).localeCompare(String(b.dateStart))
    })
  return `<main>
    <h1>${title}</h1>
    <p>${description}</p>
    <p><a href="${spaUrl}">Open the interactive timeline</a></p>
    <ol>
    ${sorted.map(buildEventHtml).join('\n    ')}
    </ol>
  </main>`
}

/** Preview tags for link unfurlers; with `events`, a readable page for assistants. */
function buildShareHtml(meta, shareId, origin, events = null) {
  const title = escapeHtml(meta?.title || 'Shared Timeline')
  const description = escapeHtml(
    meta?.description || `A timeline with ${meta?.eventCount || 0} events — created with Timeliner`
  )
  const safeId = encodeURIComponent(shareId)
  const canonicalUrl = `${origin}/share/${safeId}`
  const spaUrl = `${origin}/s?id=${safeId}`
  // Per-share preview image rendered by api/og.js (served at /og/:id so it isn't
  // caught by robots.txt's Disallow: /api/). It falls back to the static site image.
  const ogImage = `${origin}/og/${safeId}`

  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'CreativeWork',
    name: meta?.title || 'Shared Timeline',
    description: meta?.description || `A timeline with ${meta?.eventCount || 0} events`,
    url: canonicalUrl,
    image: ogImage,
    isPartOf: { '@id': `${origin}/#website` },
    creator: { '@id': `${origin}/#organization` },
  })
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${title} — Timeliner</title>
  <meta name="description" content="${description}">
  <meta name="robots" content="noindex, follow">
  <link rel="canonical" href="${canonicalUrl}">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta property="og:type" content="article">
  <meta property="og:url" content="${canonicalUrl}">
  <meta property="og:image" content="${ogImage}">
  <meta property="og:image:type" content="image/png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${title}">
  <meta property="og:site_name" content="Timeliner">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${title}">
  <meta name="twitter:description" content="${description}">
  <meta name="twitter:image" content="${ogImage}">
  <meta name="twitter:image:alt" content="${title}">
  <script type="application/ld+json">${jsonLd}</script>
  ${events ? '' : `<meta http-equiv="refresh" content="0;url=${spaUrl}">`}
</head>
<body>
  ${events ? buildReaderBody(title, description, events, spaUrl) : `<p>Redirecting to <a href="${spaUrl}">${title}</a>...</p>`}
</body>
</html>`
}

// ─── Route handlers ──────────────────────────────────────

/** Counts the request against its IP's limit; answers 429 and returns true when it's over. */
async function isOverLimit(req, res) {
  const rl = await limitRequest(`share:${getClientIP(req)}`, {
    maxRequests: RATE_LIMIT_MAX_REQUESTS,
    dailyMax: RATE_LIMIT_DAILY_MAX,
  })
  if (rl.allowed) return false
  res.setHeader('Retry-After', rl.retryAfter)
  res.status(429).json({ error: 'Rate limit exceeded' })
  return true
}

async function handleGet(req, res) {
  const { id, og, _r } = req.query
  if (!id || typeof id !== 'string' || id.length > MAX_SHARE_ID_LENGTH) {
    return res.status(400).json({ error: 'Invalid share ID' })
  }

  // Detect crawlers for automatic OG HTML serving
  const ua = req.headers['user-agent'] || ''
  const isCrawler = CRAWLER_UA_RE.test(ua)
  const isReader = READER_UA_RE.test(ua)
  const wantsOg = og === '1' || isCrawler || isReader

  // Shares are people's own content: keep every form of them out of search
  res.setHeader('X-Robots-Tag', 'noindex')

  // The same address answers a browser, a link preview and an assistant differently,
  // so the CDN has to keep their copies apart
  res.setHeader('Vary', 'Origin, User-Agent')

  // Arrived via the /share/:id rewrite (_r=1), but not from a crawler: send it to the
  // app. vercel.json redirects browsers before they get here; this catches the rest.
  if (_r === '1' && !wantsOg) {
    res.setHeader('Location', `/s?id=${encodeURIComponent(id)}`)
    res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${YEAR_S}`)
    return res.status(302).end()
  }

  if (await isOverLimit(req, res)) return

  // Link previews only show the title, so don't load and parse up to 500KB of events
  const needsEvents = !wantsOg || isReader
  const { data, error } = await supabase
    .from('shared_timelines')
    .select(needsEvents ? 'data, meta, expires_at' : 'meta, expires_at')
    .eq('id', id)
    .single()

  // Only "no such row" means the share is gone. Anything else is the database
  // having trouble, and the link still works once that clears.
  if (error && error.code !== NO_ROWS_CODE) {
    console.error('Share fetch error:', error)
    return res.status(503).json({ error: 'This timeline couldn’t be loaded. Try again in a moment.' })
  }
  if (!data) {
    res.setHeader('Cache-Control', MISSING_CACHE_CONTROL)
    return res.status(404).json({ error: 'Share not found' })
  }

  if (data.expires_at && new Date(data.expires_at) < new Date()) {
    // There's no scheduled cleanup job for shared_timelines, so opportunistically
    // purge the row now that an expired link has actually been visited. A link
    // that's never revisited after expiring may persist longer than its stated
    // expiry, but this keeps storage bounded for links people actually follow.
    await supabase.from('shared_timelines').delete().eq('id', id)
    res.setHeader('Cache-Control', MISSING_CACHE_CONTROL)
    return res.status(410).json({ error: 'This share link has expired' })
  }

  tagShare(res, id)
  res.setHeader('Cache-Control', shareCacheControl(data.expires_at))

  if (wantsOg) {
    const origin = getTrustedOrigin(req)
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    return res.status(200).send(buildShareHtml(data.meta, id, origin, isReader ? data.data?.events || [] : null))
  }

  return res.status(200).json({
    events: data.data?.events || [],
    meta: data.meta || {},
  })
}

async function handlePost(req, res) {
  if (await isOverLimit(req, res)) return

  const { events, meta, expiresInDays } = req.body || {}

  if (!events || !Array.isArray(events) || events.length === 0) {
    return res.status(400).json({ error: 'Events array is required' })
  }

  const payload = JSON.stringify({ events })
  if (payload.length > MAX_SHARE_SIZE) {
    return res.status(413).json({
      error: `Timeline too large for sharing (${Math.round(payload.length / 1024)}KB). Maximum is ${Math.round(MAX_SHARE_SIZE / 1024)}KB.`,
    })
  }

  // Bound caller-supplied meta so it can't be used as an unbounded-storage vector.
  const metaTitle = String(meta?.title || 'Shared Timeline').slice(0, MAX_META_TITLE_LENGTH)
  const metaDescription = String(meta?.description || '').slice(0, MAX_META_DESCRIPTION_LENGTH)

  const id = generateShareId()
  const days = ALLOWED_EXPIRY_DAYS.includes(expiresInDays) ? expiresInDays : DEFAULT_EXPIRY_DAYS
  const expiresAt = new Date(Date.now() + days * MS_PER_DAY).toISOString()

  const { error } = await supabase.from('shared_timelines').insert({
    id,
    data: { events },
    meta: {
      title: metaTitle,
      description: metaDescription,
      eventCount: events.length,
    },
    expires_at: expiresAt,
    created_at: new Date().toISOString(),
  })

  if (error) {
    console.error('Share insert error:', error)
    return res.status(500).json({ error: 'The link couldn’t be created. Try again in a moment.' })
  }

  const origin = getTrustedOrigin(req)
  return res.status(201).json({ id, url: `${origin}/share/${id}`, expiresAt })
}

// ─── Main handler ────────────────────────────────────────

export default async function handler(req, res) {
  applySecurityHeaders(res)
  applyCorsHeaders(req, res)

  if (req.method === 'OPTIONS') return res.status(204).end()

  if (!supabase) {
    return res.status(503).json({ error: 'Share service not configured' })
  }

  if (req.method === 'GET' || req.method === 'HEAD') return handleGet(req, res)
  if (req.method === 'POST') return handlePost(req, res)

  return res.status(405).json({ error: 'Method not allowed' })
}
