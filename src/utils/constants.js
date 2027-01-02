export const VIEWS = {
  VERTICAL: 'vertical',
  HORIZONTAL: 'horizontal',
  GRID: 'grid',
  MAP: 'map',
  GRAPH: 'graph',
}

/** Label-value pairs for date precision <select> options */
export const DATE_PRECISION_OPTIONS = [
  { value: 'day', label: 'Exact day', short: 'Day' },
  { value: 'month', label: 'Month', short: 'Month' },
  { value: 'year', label: 'Year', short: 'Year' },
  { value: 'decade', label: 'Decade', short: 'Decade' },
  { value: 'approximate', label: 'Approximate', short: 'About' },
]

// ─── Recurrence Options ─────────────────────────────────────
export const RECURRENCE_OPTIONS = [
  { value: 'yearly', label: 'Yearly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'custom', label: 'Custom' },
]

// The canonical host: the bare domain redirects here. index.html, public/ and
// scripts/prerender.mjs spell it out; src/test/seo.test.js checks they agree.
export const SITE_URL = 'https://www.timeliner.app'

export const STORAGE_KEY = 'timeliner_data'

// Longest paste the import accepts. Text over PARSE_CHUNK_SIZE is split on
// paragraph breaks and sent as several /api/parse requests (each capped at
// 50,000 characters server-side), PARSE_CHUNK_CONCURRENCY at a time. 200k
// stays at 5 requests, under the endpoint's 10-per-minute burst limit.
export const MAX_TEXT_LENGTH = 200_000
export const PARSE_CHUNK_SIZE = 40_000
export const PARSE_CHUNK_CONCURRENCY = 2
// Photo names one /api/parse request may carry (its MAX_PHOTO_FILENAMES)
export const MAX_PARSE_PHOTOS = 100

// Drag-to-redate on the horizontal views: pointer travel before a press
// becomes a drag, so a click still opens the card
export const REDATE_DRAG_THRESHOLD_PX = 5

// Cards given a view-transition-name when switching views (the rest just
// crossfade with the page); keeps the snapshot cheap on long timelines
export const VIEW_TRANSITION_MAX_CARDS = 40

export const SORT_OPTIONS = {
  DATE_ASC: 'date-asc',
  DATE_DESC: 'date-desc',
  TITLE_ASC: 'title-asc',
  TITLE_DESC: 'title-desc',
}

// ─── Timing Constants ────────────────────────────────────────
export const LOCAL_SAVE_DEBOUNCE_MS = 500
export const REMOTE_SYNC_DEBOUNCE_MS = 1500
export const TOAST_DURATION = {
  DEFAULT: 3000,
  MEDIUM: 5000,
  LONG: 7000,
  SYNC_ERROR: 10000,
  UNTIL_CLOSED: Infinity,
}
export const UNDO_WINDOW_MS = 6000
// How long a request may take before it's dropped and the person hears about it
export const REQUEST_TIMEOUT_MS = {
  DEFAULT: 20000,
  PLACES: 10000,
  ANALYZE: 60000,
  // Uploads and downloads of full-size photos
  PHOTOS: 120000,
  // Longest silence in a streamed reply, not its whole length
  STREAM_IDLE: 90000,
}
export const LOCAL_LOAD_TIMEOUT_MS = 10000
// OpenStreetMap's place search allows one request a second
export const PLACE_SEARCH_GAP_MS = 1100
export const CHUNK_RETRY_DELAY_MS = 600
// Waits shorter than this show nothing, so quick ones don't flash
// How long an installed app stays in the background before it looks for a new version
export const UPDATE_CHECK_MS = 60 * 60 * 1000
export const BUSY_DELAY_MS = 200
// After this long, a wait says it's taking longer than usual
export const SLOW_WAIT_MS = 12000

// ─── Import screens ─────────────────────────────────────────
// Pause between the last event arriving and the check screen
export const IMPORT_SETTLE_MS = 700
// Check screen: events drawn at once, with a "Show more" button for the rest
export const IMPORT_CHECK_PAGE = 60
export const IMPORT_DATE_CHIPS_MAX = 14
export const IMPORT_DATE_CHOICES_MAX = 3
export const IMPORT_DONE_CARDS_MAX = 10
export const SHARE_LINK_DAYS = 90

// ─── Landing page (ms) ──────────────────────────────────────
// Length of the entrance (the .intro-* keyframes in landing.css add up to this)
export const LANDING_INTRO_MS = 2200
// Hero demo: a date flies over in FLIGHT and its event shows at LAND, one event
// every STEP; the finished timeline rests for REST before the next sample
export const LANDING_DEMO = { BEGIN: 700, STEP: 950, LAND: 430, FLIGHT: 560, REST: 5000 }
export const LANDING_VIEW_MS = 3000
export const LANDING_PEOPLE_VIEW_MS = 5500

// ─── API Constants ───────────────────────────────────────────
export const PHOTO_CACHE_TTL = '31536000' // 1 year in seconds (immutable content)

// ─── Motion / Animation Constants ────────────────────────
export const MOTION_DURATION = {
  INSTANT: 0.1,
  FAST: 0.15,
  NORMAL: 0.25,
  SLOW: 0.4,
}

export const SPRING = {
  /** Modals, overlays — gentle, minimal bounce */
  GENTLE: { type: 'spring', duration: 0.4, bounce: 0.05 },
  /** Tabs, nav indicators — subtle bounce */
  SNAPPY: { type: 'spring', duration: 0.35, bounce: 0.15 },
  /** Success badges, celebratory — visible bounce */
  BOUNCY: { type: 'spring', duration: 0.5, bounce: 0.3 },
}

export const EASE_OUT = [0.16, 1, 0.3, 1]

// ─── Shared card visual language ─────────────────────────
export const CARD_STYLE = {
  base: 'rounded-[14px] bg-surface border border-gray-300',
  hover: 'hover:border-gray-400 hover:shadow-[0_10px_24px_-14px_rgba(24,48,104,0.35)] hover:-translate-y-0.5',
  transition: 'transition-all duration-250 ease-out',
}

// ─── Virtualization ──────────────────────────────────────────
export const VIRTUALIZE_THRESHOLD = 60

// Render caps for non-virtualized heavy views. Horizontal variants and the
// relationship graph render every item into the DOM/SVG at once, so large
// timelines are capped with a "showing first N" notice instead of janking.
export const HORIZONTAL_RENDER_CAP = 200
export const GRAPH_MAX_PEOPLE = 60
// People over time: pairs offered as "Events in common" shortcuts
export const LANES_MAX_PAIRS = 3

// Classic vertical view: years with nothing in them before the gap is spelled out
export const QUIET_YEARS_MIN = 5

// Places the map couldn't find that are listed by name under it
export const MAP_MISSING_MAX = 3

// ─── Sidebar filters ─────────────────────────────────────────
// People/tag chips shown before the rest collapse behind a "N more" chip
export const FILTER_CHIPS_VISIBLE = 6
// Upper bound on chips measured when the sidebar fits chips to its height
export const FILTER_CHIPS_MEASURE_CAP = 60
// Stats modal: most periods in the events-over-time chart, and rows per ranked list
export const STATS_MAX_PERIODS = 16
export const STATS_TOP_N = 5

// Command palette: recently opened events kept per session, and results per group
export const RECENT_EVENTS_MAX = 5
export const PALETTE_GROUP_MAX = 5

// Unselected tags offered one tap away in the event form
export const TAG_SUGGESTIONS_VISIBLE = 4
// Year histogram above the date-range slider
export const YEAR_HISTOGRAM_MAX_BINS = 24
// YearRangeFilter shows decade shortcuts when the timeline has events in this many decades
export const DECADE_SHORTCUTS_MIN = 2
export const DECADE_SHORTCUTS_MAX = 6
// FilterEmptyState names the events a single filter removal would bring back
// when there are at most this many of them
export const FILTER_EMPTY_REVEAL_MAX = 3
// Batch action bar menus open above the whole bar, clearing its summary row
export const BATCH_MENU_OFFSET = 68
// Names offered in the batch bar's Add person menu
export const PERSON_SUGGESTIONS_MAX = 5
// Debounce for committing range-slider drags to the store
export const YEAR_RANGE_COMMIT_MS = 150

// Browser chrome theme color (<meta name="theme-color">), kept in sync with dark mode
export const THEME_COLOR = { LIGHT: '#f2f6fd', DARK: '#0f1216', LANDING_LIGHT: '#dbe6fa', LANDING_DARK: '#131a28' }

/** Sync the browser chrome color with the current theme. */
export function applyThemeColor(darkMode) {
  const meta = document.querySelector('meta[name="theme-color"]')
  // The landing page's header is a deeper blue than the app's frame
  const page = document.querySelector('.landing') ? 'LANDING_' : ''
  if (meta) meta.setAttribute('content', THEME_COLOR[`${page}${darkMode ? 'DARK' : 'LIGHT'}`])
}

// Touch-only devices (phones, tablets without a trackpad) can't hover.
// Evaluated once at load; the prerender's jsdom has no matchMedia, so default to true.
export const CAN_HOVER = typeof window === 'undefined' || !window.matchMedia
  ? true
  : !window.matchMedia('(hover: none)').matches

// Horizontal swipe distance (px) that commits a card swipe action on touch
export const SWIPE_ACTION_PX = 96

// Calendar popover: distance from its field and from the screen edge, and the
// room it needs (larger day cells on touch)
export const CALENDAR_GAP = 6
export const CALENDAR_SCREEN_MARGIN = 8
export const CALENDAR_SIZE = { width: 280, height: 340 }
export const CALENDAR_SIZE_TOUCH = { width: 320, height: 410 }

// Gap kept beside an opened card on the horizontal timeline
export const SELECTED_CARD_MARGIN = 8

// Vertical room the photo-less Panoramic and Wave timelines need on a phone
export const PHONE_AXIS_Y = 245
export const PHONE_WAVE_AMPLITUDE = 60

// Connections graph: below this width names shorten to fit beside each other
export const GRAPH_NARROW_WIDTH = 520
export const GRAPH_NARROW_LABEL_CHARS = 16
export const GRAPH_ZOOM_MIN = 0.3
export const GRAPH_ZOOM_MAX = 4

// Photo viewer: how far (px) or how fast (px/s) a swipe has to go to count
export const LIGHTBOX_SWIPE_PX = 80
export const LIGHTBOX_SWIPE_VELOCITY = 500

/** Whether the user prefers reduced motion — check at call time, JS smooth-scroll ignores the CSS media query */
export function prefersReducedMotion() {
  return !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
}

/**
 * Apply dark mode to the document: toggles the `dark` class and syncs theme-color.
 * With `animate: true`, wraps the switch in the View Transitions API for a single
 * GPU-composited crossfade — far cheaper than transitioning colors on every element.
 * Falls back to an instant switch when unsupported or when the user prefers reduced motion.
 */
export function applyDarkMode(darkMode, { animate = false } = {}) {
  const apply = () => {
    document.documentElement.classList.toggle('dark', darkMode)
    applyThemeColor(darkMode)
  }
  const reduceMotion = prefersReducedMotion()
  if (animate && !reduceMotion && typeof document.startViewTransition === 'function') {
    document.startViewTransition(apply)
  } else {
    apply()
  }
}

export const TAG_OPTIONS = [
  'career',
  'education',
  'travel',
  'family',
  'health',
  'military',
  'relocation',
]

// ─── 16-Color Tag Palette ────────────────────────────────────────
// Each color has: light mode (bg, text, border) + dark sidebar variant + button states
// All light-mode pairs achieve ≥ 5.5:1 WCAG AA contrast ratio.

const TAG_PALETTE = [
  // 1. Sapphire — Career, work, professional
  {
    name: 'sapphire',
    bg: '#DBEAFE',
    text: '#1E3A5F',
    border: '#93C5FD',
    darkBg: 'rgba(59,130,246,0.30)',
    darkText: '#93C5FD',
    darkBorder: 'rgba(96,165,250,0.45)',
    activeBg: '#2563EB',
    activeBorder: '#1D4ED8',
    hoverBg: '#BFDBFE',
  },
  // 2. Violet — Education, learning, academic
  {
    name: 'violet',
    bg: '#EDE9FE',
    text: '#4C1D95',
    border: '#C4B5FD',
    darkBg: 'rgba(139,92,246,0.30)',
    darkText: '#C4B5FD',
    darkBorder: 'rgba(167,139,250,0.45)',
    activeBg: '#7C3AED',
    activeBorder: '#6D28D9',
    hoverBg: '#DDD6FE',
  },
  // 3. Emerald — Travel, outdoors, movement
  {
    name: 'emerald',
    bg: '#D1FAE5',
    text: '#064E3B',
    border: '#6EE7B7',
    darkBg: 'rgba(16,185,129,0.30)',
    darkText: '#6EE7B7',
    darkBorder: 'rgba(52,211,153,0.45)',
    activeBg: '#059669',
    activeBorder: '#047857',
    hoverBg: '#A7F3D0',
  },
  // 4. Rose — Family, relationships, personal
  {
    name: 'rose',
    bg: '#FFE4E6',
    text: '#881337',
    border: '#FDA4AF',
    darkBg: 'rgba(244,63,94,0.30)',
    darkText: '#FDA4AF',
    darkBorder: 'rgba(251,113,133,0.45)',
    activeBg: '#E11D48',
    activeBorder: '#BE123C',
    hoverBg: '#FECDD3',
  },
  // 5. Crimson — Health, medical, critical
  {
    name: 'crimson',
    bg: '#FEE2E2',
    text: '#7F1D1D',
    border: '#FCA5A5',
    darkBg: 'rgba(239,68,68,0.30)',
    darkText: '#FCA5A5',
    darkBorder: 'rgba(248,113,113,0.45)',
    activeBg: '#DC2626',
    activeBorder: '#B91C1C',
    hoverBg: '#FECACA',
  },
  // 6. Graphite — Military, government, formal
  {
    name: 'graphite',
    bg: '#E2E8F0',
    text: '#1E293B',
    border: '#CBD5E1',
    darkBg: 'rgba(100,116,139,0.30)',
    darkText: '#CBD5E1',
    darkBorder: 'rgba(148,163,184,0.45)',
    activeBg: '#475569',
    activeBorder: '#334155',
    hoverBg: '#CBD5E1',
  },
  // 7. Amber — Relocation, housing, life change
  {
    name: 'amber',
    bg: '#FEF3C7',
    text: '#78350F',
    border: '#FCD34D',
    darkBg: 'rgba(245,158,11,0.30)',
    darkText: '#FCD34D',
    darkBorder: 'rgba(251,191,36,0.45)',
    activeBg: '#D97706',
    activeBorder: '#B45309',
    hoverBg: '#FDE68A',
  },
  // 8. Cyan — Water, nature, environment
  {
    name: 'cyan',
    bg: '#CFFAFE',
    text: '#155E75',
    border: '#67E8F9',
    darkBg: 'rgba(6,182,212,0.30)',
    darkText: '#67E8F9',
    darkBorder: 'rgba(34,211,238,0.45)',
    activeBg: '#0891B2',
    activeBorder: '#0E7490',
    hoverBg: '#A5F3FC',
  },
  // 9. Fuchsia — Creative, arts, expression
  {
    name: 'fuchsia',
    bg: '#FAE8FF',
    text: '#701A75',
    border: '#E879F9',
    darkBg: 'rgba(217,70,239,0.30)',
    darkText: '#E879F9',
    darkBorder: 'rgba(232,121,249,0.45)',
    activeBg: '#C026D3',
    activeBorder: '#A21CAF',
    hoverBg: '#F0ABFC',
  },
  // 10. Teal — Science, technology, innovation
  {
    name: 'teal',
    bg: '#CCFBF1',
    text: '#134E4A',
    border: '#5EEAD4',
    darkBg: 'rgba(20,184,166,0.30)',
    darkText: '#5EEAD4',
    darkBorder: 'rgba(45,212,191,0.45)',
    activeBg: '#0D9488',
    activeBorder: '#0F766E',
    hoverBg: '#99F6E4',
  },
  // 11. Orange — Sports, fitness, activity
  {
    name: 'orange',
    bg: '#FFEDD5',
    text: '#7C2D12',
    border: '#FDBA74',
    darkBg: 'rgba(249,115,22,0.30)',
    darkText: '#FDBA74',
    darkBorder: 'rgba(251,146,60,0.45)',
    activeBg: '#EA580C',
    activeBorder: '#C2410C',
    hoverBg: '#FED7AA',
  },
  // 12. Indigo — Spiritual, philosophical, culture
  {
    name: 'indigo',
    bg: '#E0E7FF',
    text: '#312E81',
    border: '#A5B4FC',
    darkBg: 'rgba(99,102,241,0.30)',
    darkText: '#A5B4FC',
    darkBorder: 'rgba(129,140,248,0.45)',
    activeBg: '#4F46E5',
    activeBorder: '#4338CA',
    hoverBg: '#C7D2FE',
  },
  // 13. Lime — Agriculture, food, growth
  {
    name: 'lime',
    bg: '#ECFCCB',
    text: '#365314',
    border: '#BEF264',
    darkBg: 'rgba(132,204,22,0.30)',
    darkText: '#BEF264',
    darkBorder: 'rgba(163,230,53,0.45)',
    activeBg: '#65A30D',
    activeBorder: '#4D7C0F',
    hoverBg: '#D9F99D',
  },
  // 14. Pink — Social, celebration, events
  {
    name: 'pink',
    bg: '#FCE7F3',
    text: '#831843',
    border: '#F9A8D4',
    darkBg: 'rgba(236,72,153,0.30)',
    darkText: '#F9A8D4',
    darkBorder: 'rgba(244,114,182,0.45)',
    activeBg: '#DB2777',
    activeBorder: '#BE185D',
    hoverBg: '#FBCFE8',
  },
  // 15. Sky — Weather, aviation, open spaces
  {
    name: 'sky',
    bg: '#E0F2FE',
    text: '#0C4A6E',
    border: '#7DD3FC',
    darkBg: 'rgba(14,165,233,0.30)',
    darkText: '#7DD3FC',
    darkBorder: 'rgba(56,189,248,0.45)',
    activeBg: '#0284C7',
    activeBorder: '#0369A1',
    hoverBg: '#BAE6FD',
  },
  // 16. Stone — Miscellaneous, general, neutral
  {
    name: 'stone',
    bg: '#F5F5F4',
    text: '#292524',
    border: '#D6D3D1',
    darkBg: 'rgba(120,113,108,0.30)',
    darkText: '#D6D3D1',
    darkBorder: 'rgba(168,162,158,0.45)',
    activeBg: '#57534E',
    activeBorder: '#44403C',
    hoverBg: '#E7E5E4',
  },
]

// Map built-in tags to palette indices (1-indexed in spec, 0-indexed here)
const BUILTIN_TAG_MAP = {
  career: 0, // Sapphire
  education: 1, // Violet
  travel: 2, // Emerald
  family: 3, // Rose
  health: 4, // Crimson
  military: 5, // Graphite
  relocation: 6, // Amber
}

// Custom tags cycle through indices 7–15 (Cyan through Stone)
const CUSTOM_PALETTE_START = 7
const CUSTOM_PALETTE_SIZE = TAG_PALETTE.length - CUSTOM_PALETTE_START

// Registry maps custom tag names to a stable palette index.
// Populated by setCustomTagRegistry() — called from the store on load and every addCustomTag.
let _customTagOrder = []

export function setCustomTagRegistry(orderedTags) {
  _customTagOrder = orderedTags
}

function getCustomTagIndex(tag) {
  const idx = _customTagOrder.indexOf(tag)
  if (idx === -1) return CUSTOM_PALETTE_START + (hashStr(tag) % CUSTOM_PALETTE_SIZE)
  return CUSTOM_PALETTE_START + (idx % CUSTOM_PALETTE_SIZE)
}

function hashStr(s) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

/** Get the full palette entry for any tag (built-in or custom) */
export function getTagPalette(tag) {
  const idx = BUILTIN_TAG_MAP[tag]
  if (idx != null) return TAG_PALETTE[idx]
  return TAG_PALETTE[getCustomTagIndex(tag)]
}

/** Get inline style object for a tag badge (light mode) */
export function getTagStyle(tag) {
  const p = getTagPalette(tag)
  return {
    backgroundColor: p.bg,
    color: p.text,
    borderColor: p.border,
  }
}

/** Get inline style object for a tag badge on dark sidebar */
export function getTagDarkStyle(tag) {
  const p = getTagPalette(tag)
  return {
    backgroundColor: p.darkBg,
    color: p.darkText,
    borderColor: p.darkBorder,
  }
}

export function generateId() {
  return 'evt_' + crypto.randomUUID().slice(0, 12)
}

// ─── Default color for untagged events ──────────────────────
const DEFAULT_EVENT_COLOR = { dot: '#525252', light: '#F5F5F5', stroke: '#D4D4D4' }

/**
 * Get display colors (dot, light bg, stroke) for an event based on its first tag.
 * Falls back to neutral gray (DEFAULT_EVENT_COLOR) if untagged.
 */
export function getEventColor(event) {
  const tag = event.tags?.[0]
  if (!tag) return DEFAULT_EVENT_COLOR
  const p = getTagPalette(tag)
  return { dot: p.activeBg, light: p.bg, stroke: p.border }
}

/**
 * True if a user/import-supplied link is safe to use as an href: http(s) only,
 * or scheme-less (resolves as a relative link). Parses with the URL API so
 * obfuscated schemes like "java\tscript:" are caught the way browsers read them.
 */
export function isSafeLinkUrl(url) {
  if (typeof url !== 'string') return false
  try {
    const { protocol } = new URL(url, 'https://relative.invalid')
    return protocol === 'https:' || protocol === 'http:'
  } catch {
    return false
  }
}

/**
 * Turn a typed web address into one that opens: "example.com/a" gets its
 * https://, since a scheme-less link would resolve inside this site. Returns
 * null for anything that isn't a web address.
 */
export function normalizeLinkUrl(text) {
  const typed = text.trim()
  const url = /^https?:\/\//i.test(typed) ? typed : `https://${typed}`
  try {
    const { hostname, username } = new URL(url)
    const isHost = hostname.includes('.') || hostname === 'localhost'
    return isHost && !username && !/\s/.test(typed) ? url : null
  } catch {
    return null
  }
}

/**
 * Escape a string for safe HTML embedding.
 * Handles &, <, >, and " characters.
 */
export function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export const SAMPLE_TEXT = `My grandfather, James Mitchell, was born in rural Wisconsin in 1928. He grew up on a small dairy farm during the Great Depression.

In the spring of 1946, he enlisted in the Army and served in occupied Germany until 1948. After returning home, he used the GI Bill to attend the University of Wisconsin, where he studied engineering.

He met my grandmother, Eleanor Price, at a campus dance in October 1950. They married on June 14, 1952, at St. Mary's Church in Madison.

Their first child, my father Robert, was born in March 1954. The family moved to Chicago in 1956 when James took a job at an aerospace company. A second child, my aunt Patricia, was born in 1958.

James worked on early satellite programs throughout the 1960s. Eleanor volunteered at the local school and was active in the neighborhood association.

In the summer of 1972, the family took a cross-country road trip to California. James retired from the company in 1990 after 34 years of service.`

const SAMPLE_BIOGRAPHY = `Marie Sklodowska was born in Warsaw on November 7, 1867. In 1891 she moved to Paris to study physics and mathematics at the Sorbonne.

She married the physicist Pierre Curie on July 26, 1895. Working together, they announced the discovery of polonium and radium in 1898.

In 1903 Marie and Pierre Curie shared the Nobel Prize in Physics with Henri Becquerel. Pierre was killed in a street accident in Paris on April 19, 1906, and Marie took over his professorship.

She received a second Nobel Prize, in Chemistry, in 1911. Marie Curie died on July 4, 1934.`

const SAMPLE_PROJECT_LOG = `Kickoff for the Atlas redesign was on January 9, 2024, with Priya Shah and Marcus Lee in the Austin office.

The first clickable prototype was ready in late February 2024. User testing ran for two weeks in March with twelve customers.

Marcus joined the platform team in April 2024 and Dana Ortiz took over engineering. The private beta opened on May 15, 2024.

After the beta feedback we cut the reporting module and shipped version 1.0 on September 3, 2024. The retrospective was held the following week in Denver.`

// Import modal "Try a sample" options
export const SAMPLE_TEXTS = [
  { label: 'Biography', text: SAMPLE_BIOGRAPHY },
  { label: 'Family history', text: SAMPLE_TEXT },
  { label: 'Project log', text: SAMPLE_PROJECT_LOG },
]
