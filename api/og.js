import { readFile } from 'node:fs/promises'
import { createClient } from '@supabase/supabase-js'
import { ImageResponse } from '@vercel/og'
import { getClientIP, limitRequest, applySecurityHeaders } from './_rateLimit.js'
import { DAY_S, YEAR_S, MISSING_CACHE_CONTROL, NO_STORE, shareCacheControl, tagShare } from './_cache.js'

// ─── Per-share Open Graph image ──────────────────────────
// GET /og/:id (rewritten to /api/og?id=:id in vercel.json — the public path
// keeps it outside robots.txt's `Disallow: /api/`, which Twitterbot honors).
// Renders a 1200x630 PNG in the colors and type of public/og-image.png, showing the
// shared timeline's title, event count, date span and a few of its events.
// Missing or expired shares redirect to the static site image.

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  process.env.SUPABASE_ANON_KEY

const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null

const IMAGE_WIDTH = 1200
const IMAGE_HEIGHT = 630
const FALLBACK_IMAGE = '/og-image.png?v=7'
const MAX_SHARE_ID_LENGTH = 20
const MAX_CARD_EVENTS = 4
const MAX_TITLE_LENGTH = 80
const MAX_EVENT_TITLE_LENGTH = 60 // a line's worth shows; the card adds the ellipsis
// Crawlers fetch previews in bursts from shared IPs, and the CDN absorbs repeats,
// so this is looser than the share endpoint's limit.
const RATE_LIMIT_MAX_REQUESTS = 60
const RATE_LIMIT_DAILY_MAX = 2000
// PostgREST's code for .single() finding nothing
const NO_ROWS_CODE = 'PGRST116'
// Images kept per warm instance, for repeats the CDN can't match: another
// region, or the same address with a tracking parameter added
const RENDER_CACHE_MAX = 50
// The landing page's look (tokens in src/index.css, dots in landing/data.js)
const COLORS = {
  ink: '#1f1e1c',
  muted: '#5f5d58',
  sky: '#dbe6fa',
  surface: '#ffffff',
  raised: '#f5f8fe',
  line: '#d5dff2',
  highlight: '#f97316',
}
const DOT_COLORS = ['#1f8ea3', '#dc8420', '#d64f6c', '#9055b5']
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

const LOGO_SVG =
  'data:image/svg+xml;base64,' +
  Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
      '<rect width="64" height="64" rx="14" fill="#1f1e1c"/>' +
      '<line x1="12" y1="32" x2="52" y2="32" stroke="#fafaf9" stroke-width="3" stroke-linecap="round" opacity="0.35"/>' +
      '<circle cx="16" cy="32" r="4" fill="#fafaf9" opacity="0.55"/>' +
      '<circle cx="48" cy="32" r="4" fill="#fafaf9"/>' +
      '<circle cx="32" cy="32" r="8" fill="#f97316"/>' +
      '</svg>'
  ).toString('base64')

// ─── Fonts (loaded once per warm instance) ───────────────

// Satori only looks for a missing glyph in the next *named* family, so the
// latin-ext files get names of their own and follow in each font stack.
const FONT_FILES = [
  { name: 'Barlow Condensed', weight: 500, file: 'barlow-condensed-latin-500-normal.woff' },
  { name: 'Barlow Condensed Ext', weight: 500, file: 'barlow-condensed-latin-ext-500-normal.woff' },
  { name: 'Public Sans', weight: 500, file: 'public-sans-latin-500-normal.woff' },
  { name: 'Public Sans Ext', weight: 500, file: 'public-sans-latin-ext-500-normal.woff' },
  { name: 'Public Sans', weight: 700, file: 'public-sans-latin-700-normal.woff' },
  { name: 'Public Sans Ext', weight: 700, file: 'public-sans-latin-ext-700-normal.woff' },
]
const DISPLAY_FONT = 'Barlow Condensed, Barlow Condensed Ext'
const BODY_FONT = 'Public Sans, Public Sans Ext'

let fontsPromise = null

function loadFonts() {
  fontsPromise ??= Promise.all(
    FONT_FILES.map(async ({ name, weight, file }) => ({
      name,
      weight,
      style: 'normal',
      data: await readFile(new URL(`./_fonts/${file}`, import.meta.url)),
    }))
  )
  return fontsPromise
}

// ─── Helpers ─────────────────────────────────────────────

function truncate(text, max) {
  const s = String(text || '').trim()
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s
}

/**
 * How a card leads with its date: the year large beside it and what the year
 * leaves out inside ({ lead: '1867', detail: 'November 7' }). When every card
 * falls in one year (the subtitle has it), months lead instead.
 */
export function describeDates(events) {
  const parts = events.map((e) => {
    const [, year, month, day] = /^(-?\d{1,4})(?:-(\d{2}))?(?:-(\d{2}))?/.exec(String(e.dateStart || '')) || []
    return { year, month: month ? MONTHS[Number(month) - 1] : null, day: day ? Number(day) : null, precision: e.datePrecision }
  })
  const monthsLead = parts.length > 1 && parts.every((p) => p.month && p.year === parts[0].year)
  return parts.map(({ year, month, day, precision }) => {
    if (!year) return { lead: '', detail: '' }
    if (precision === 'decade') return { lead: `${year}s`, detail: '' }
    if (precision === 'approximate') return { lead: year, detail: `About ${year}` }
    const finer = month ? (day ? `${month} ${day}` : month) : ''
    return { lead: monthsLead ? month.slice(0, 3) : year, detail: finer }
  })
}

function yearOf(dateStr) {
  return /^(-?\d{1,4})/.exec(String(dateStr || ''))?.[1] || null
}

/**
 * Pick up to MAX_CARD_EVENTS events that show the timeline's span: the first,
 * the last, and evenly spaced ones between (by date). Undated events fill in
 * only when there aren't enough dated ones.
 */
export function pickCardEvents(events) {
  const valid = (Array.isArray(events) ? events : []).filter((e) => e && e.title)
  const dated = valid
    .filter((e) => yearOf(e.dateStart))
    .sort((a, b) => String(a.dateStart).localeCompare(String(b.dateStart)))
  const pool = dated.length >= MAX_CARD_EVENTS ? dated : [...dated, ...valid.filter((e) => !yearOf(e.dateStart))]
  if (pool.length <= MAX_CARD_EVENTS) return pool
  const gap = (pool.length - 1) / (MAX_CARD_EVENTS - 1)
  return Array.from({ length: MAX_CARD_EVENTS }, (_, i) => pool[Math.round(i * gap)])
}

/** "1962 – 2019" (or a single year), from the earliest and latest dated events. */
export function getDateSpan(events) {
  const years = (Array.isArray(events) ? events : [])
    .map((e) => yearOf(e?.dateStart))
    .filter(Boolean)
    .map(Number)
  if (years.length === 0) return ''
  const min = Math.min(...years)
  const max = Math.max(...years)
  return min === max ? String(min) : `${min} – ${max}`
}

function titleFontSize(title) {
  if (title.length <= 24) return 104
  if (title.length <= 48) return 82
  return 64
}

// Satori takes React-element-shaped objects; this keeps the tree readable
// without JSX (api/ is plain JS).
// Satori follows browser defaults (content-box, static), but this layout is drawn
// with padding inside each width and later siblings painting over the line.
function h(type, ownStyle, ...children) {
  const style = { boxSizing: 'border-box', position: 'relative', ...ownStyle }
  const flat = children.flat().filter((c) => c !== null && c !== undefined && c !== false)
  // Satori rejects an empty children array on a non-flex div, so leave it off.
  if (flat.length === 0) return { type, props: { style } }
  return { type, props: { style, children: flat.length === 1 ? flat[0] : flat } }
}

export function buildShareImageTree({ title, eventCount, span, cards }) {
  const subtitle = [`${eventCount} event${eventCount === 1 ? '' : 's'}`, span].filter(Boolean).join(' · ')

  const left = h(
    'div',
    { display: 'flex', flexDirection: 'column', width: 510, height: '100%', justifyContent: 'space-between' },
    h(
      'div',
      { display: 'flex', alignItems: 'center' },
      { type: 'img', props: { src: LOGO_SVG, width: 48, height: 48 } },
      h('div', { fontWeight: 700, fontSize: 34, marginLeft: 14, letterSpacing: -0.7 }, 'timeliner')
    ),
    h(
      'div',
      { display: 'flex', flexDirection: 'column', alignItems: 'flex-start' },
      h(
        'div',
        { display: 'flex', fontFamily: DISPLAY_FONT, fontSize: titleFontSize(title), lineHeight: 1, letterSpacing: -0.5 },
        title
      ),
      h(
        'div',
        {
          display: 'flex',
          marginTop: 28,
          padding: '12px 24px',
          borderRadius: 16,
          backgroundColor: COLORS.highlight,
          fontWeight: 700,
          fontSize: 28,
        },
        subtitle
      )
    ),
    h('div', { display: 'flex', fontSize: 24 }, 'Made with timeliner.app')
  )

  const rows = cards.map((card, i) =>
    h(
      'div',
      { display: 'flex', alignItems: 'center', height: 104 },
      h(
        'div',
        {
          display: 'flex',
          justifyContent: 'flex-end',
          width: 104,
          fontFamily: DISPLAY_FONT,
          // Room for "1950s" and years before zero
          fontSize: card.lead.length > 4 ? 42 : 52,
        },
        card.lead
      ),
      h('div', {
        width: 30,
        height: 30,
        marginLeft: 13,
        marginRight: 13,
        borderRadius: 15,
        border: `6px solid ${COLORS.raised}`,
        backgroundColor: DOT_COLORS[i % DOT_COLORS.length],
      }),
      h(
        'div',
        {
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          width: 338,
          height: 84,
          padding: '0 18px',
          backgroundColor: COLORS.surface,
          border: `1px solid ${COLORS.line}`,
          borderRadius: 14,
        },
        h(
          'div',
          { display: 'block', width: 300, fontWeight: 700, fontSize: card.title.length > 21 ? 21 : 25, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' },
          card.title
        ),
        card.detail ? h('div', { display: 'flex', marginTop: 2, fontSize: 20, color: COLORS.muted }, card.detail) : null
      )
    )
  )

  const right = h(
    'div',
    {
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      position: 'relative',
      width: 546,
      height: '100%',
      padding: '0 24px',
      backgroundColor: COLORS.raised,
      borderRadius: 28,
      boxShadow: '0 18px 40px rgba(24,48,104,0.16)',
    },
    rows.length > 0 &&
      h('div', { position: 'absolute', left: 154, top: 28, bottom: 28, width: 3, backgroundColor: COLORS.highlight, borderRadius: 2 }),
    rows
  )

  return h(
    'div',
    {
      display: 'flex',
      justifyContent: 'space-between',
      width: '100%',
      height: '100%',
      padding: '56px 48px 56px 64px',
      backgroundColor: COLORS.sky,
      fontFamily: BODY_FONT,
      fontWeight: 500,
      color: COLORS.ink,
    },
    left,
    rows.length > 0 && right
  )
}

function fallback(res, cacheControl) {
  res.setHeader('Location', FALLBACK_IMAGE)
  res.setHeader('Cache-Control', cacheControl)
  return res.status(302).end()
}

const isExpired = (expiresAt) => Boolean(expiresAt) && new Date(expiresAt) < new Date()

const renderCache = new Map() // share id → { png, expiresAt }

function rememberRender(id, render) {
  if (renderCache.size >= RENDER_CACHE_MAX) renderCache.delete(renderCache.keys().next().value)
  renderCache.set(id, render)
}

function sendImage(res, id, { png, expiresAt }) {
  tagShare(res, id)
  res.setHeader('Content-Type', 'image/png')
  res.setHeader('Cache-Control', shareCacheControl(expiresAt, { browser: DAY_S, cdn: YEAR_S }))
  return res.status(200).send(png)
}

// ─── Main handler ────────────────────────────────────────

export default async function handler(req, res) {
  applySecurityHeaders(res)
  // The image shows a shared timeline's title and events: keep it out of image search
  res.setHeader('X-Robots-Tag', 'noindex')

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const { id } = req.query
  if (!id || typeof id !== 'string' || id.length > MAX_SHARE_ID_LENGTH) {
    return res.status(400).json({ error: 'Invalid share ID' })
  }

  const rendered = renderCache.get(id)
  if (rendered && !isExpired(rendered.expiresAt)) return sendImage(res, id, rendered)

  const rl = await limitRequest(`og:${getClientIP(req)}`, {
    maxRequests: RATE_LIMIT_MAX_REQUESTS,
    dailyMax: RATE_LIMIT_DAILY_MAX,
  })
  if (!rl.allowed) {
    res.setHeader('Retry-After', rl.retryAfter)
    return res.status(429).json({ error: 'Rate limit exceeded' })
  }

  if (!supabase) return fallback(res, NO_STORE)

  const { data, error } = await supabase
    .from('shared_timelines')
    .select('data, meta, expires_at')
    .eq('id', id)
    .single()

  // Only a share that's really gone may be remembered; database trouble clears up
  if (error && error.code !== NO_ROWS_CODE) {
    console.error('OG share fetch error:', error)
    return fallback(res, NO_STORE)
  }
  if (!data || isExpired(data.expires_at)) return fallback(res, MISSING_CACHE_CONTROL)

  const events = data.data?.events || []
  const cardEvents = pickCardEvents(events)
  const dates = describeDates(cardEvents)
  const tree = buildShareImageTree({
    title: truncate(data.meta?.title || 'Shared Timeline', MAX_TITLE_LENGTH),
    eventCount: data.meta?.eventCount ?? events.length,
    span: getDateSpan(events),
    cards: cardEvents.map((e, i) => ({
      ...dates[i],
      title: truncate(e.title, MAX_EVENT_TITLE_LENGTH),
    })),
  })

  try {
    const image = new ImageResponse(tree, {
      width: IMAGE_WIDTH,
      height: IMAGE_HEIGHT,
      fonts: await loadFonts(),
    })
    const png = Buffer.from(await image.arrayBuffer())
    const render = { png, expiresAt: data.expires_at }
    rememberRender(id, render)
    return sendImage(res, id, render)
  } catch (err) {
    console.error('OG image render error:', err)
    return fallback(res, NO_STORE)
  }
}
