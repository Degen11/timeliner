import { useState, useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import { MapPin, MapPinOff, Loader2, ChevronLeft, ChevronRight } from 'lucide-react'
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { formatEventDate } from '@/utils/dateUtils'
import { getTagPalette, MAP_MISSING_MAX, MOTION_DURATION, EASE_OUT, PLACE_SEARCH_GAP_MS, REQUEST_TIMEOUT_MS } from '@/utils/constants'
import { pluralize } from '@/utils/ui'
import { fetchWithTimeout, isOffline } from '@/utils/request'
import EmptyState from '@/components/shared/EmptyState'
import { Button } from '@/components/ui/Button'
import useTimelineStore from '@/store/useTimelineStore'

// Fix default Leaflet marker icons (broken in bundlers).
// This app uses custom divIcon markers exclusively, so default icons are unused —
// but we suppress the broken-image error by clearing the defaults.
delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: '',
  iconUrl: '',
  shadowUrl: '',
})

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search'
const GEOCODE_CACHE_KEY = 'timeliner_geocode_cache'

/** Load geocode cache from localStorage */
function loadCache() {
  try {
    return JSON.parse(localStorage.getItem(GEOCODE_CACHE_KEY) || '{}')
  } catch {
    return {}
  }
}

/** Save geocode cache to localStorage */
function saveCache(cache) {
  try {
    localStorage.setItem(GEOCODE_CACHE_KEY, JSON.stringify(cache))
  } catch {}
}

const keyOf = (location) => location.toLowerCase().trim()

// Places the search answered "no such place" to, kept until the page reloads so
// opening the map again doesn't ask for them again
const knownMisses = new Set()
let lastSearchAt = 0

/** Coordinates of a place, or null when there's no such place. Rejects when the search doesn't answer. */
async function searchPlace(location, signal) {
  const pause = lastSearchAt + PLACE_SEARCH_GAP_MS - Date.now()
  if (pause > 0) await new Promise((r) => setTimeout(r, pause))
  if (signal.aborted) return null
  lastSearchAt = Date.now()
  const params = new URLSearchParams({ q: location, format: 'json', limit: '1' })
  const data = await fetchWithTimeout(`${NOMINATIM_URL}?${params}`, {
    headers: { 'Accept-Language': 'en' },
    timeoutMs: REQUEST_TIMEOUT_MS.PLACES,
    signal,
  }, (res) => {
    if (!res.ok) throw new Error(`Place search failed (${res.status})`)
    return res.json()
  })
  return data.length > 0 ? { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) } : null
}

/**
 * Coordinates for the given place names, looked up one at a time (the search
 * allows one a second). Each place shows up as it's found, and an edit
 * elsewhere on the timeline doesn't start the search over. When the search
 * doesn't answer it stops there and waits for `retry`, or for the connection.
 */
function usePlaces(names) {
  const [found, setFound] = useState(loadCache)
  const [misses, setMisses] = useState(() => new Set(knownMisses))
  const [failed, setFailed] = useState(false)

  const waiting = names.filter((name) => !found[keyOf(name)] && !misses.has(keyOf(name)))
  const next = failed ? null : waiting[0] ?? null

  useEffect(() => {
    if (!next) return
    const controller = new AbortController()
    const key = keyOf(next)
    searchPlace(next, controller.signal).then(
      (coords) => {
        if (controller.signal.aborted) return
        if (coords) {
          setFound((prev) => ({ ...prev, [key]: coords }))
          saveCache({ ...loadCache(), [key]: coords })
        } else {
          knownMisses.add(key)
          setMisses((prev) => new Set(prev).add(key))
        }
      },
      () => {
        if (!controller.signal.aborted) setFailed(true)
      }
    )
    return () => controller.abort()
  }, [next])

  const retry = () => setFailed(false)
  useEffect(() => {
    const onBack = () => setFailed(false)
    window.addEventListener('online', onBack)
    return () => window.removeEventListener('online', onBack)
  }, [])

  return { found, misses, waiting: waiting.length, searching: Boolean(next), failed: failed && waiting.length > 0, retry }
}

/** Create a colored circular marker icon with optional count badge */
function createMarkerIcon(color, count = 1, delayMs = 0) {
  const dropIn = `animation: marker-drop-in 0.4s cubic-bezier(0.34, 1.56, 0.64, 1) both; animation-delay: ${delayMs}ms;`
  if (count <= 1) {
    return L.divIcon({
      className: 'custom-map-marker',
      html: `<div style="
        width: 24px; height: 24px; border-radius: 50%;
        background: ${color}; border: 3px solid white;
        box-shadow: 0 2px 8px rgba(0,0,0,0.3);
        ${dropIn}
      "></div>`,
      iconSize: [24, 24],
      iconAnchor: [12, 12],
      popupAnchor: [0, -14],
    })
  }
  return L.divIcon({
    className: 'custom-map-marker',
    html: `<div style="
      position: relative; width: 32px; height: 32px; border-radius: 50%;
      background: ${color}; border: 3px solid white;
      box-shadow: 0 2px 8px rgba(0,0,0,0.3);
      display: flex; align-items: center; justify-content: center;
      color: white; font-size: 11px; font-weight: 700;
      line-height: 1;
      ${dropIn}
    ">${count}</div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -18],
  })
}

/**
 * Fit the map to its markers: once when the first ones are there and again when
 * the search is done, so it doesn't jump with every place that comes in. Not
 * when someone has moved the map themselves in the meantime.
 */
function FitBounds({ positions, settled }) {
  const map = useMap()
  const fitted = useRef(false)
  const touched = useRef(false)

  useEffect(() => {
    const box = map.getContainer?.()
    if (!box || settled) return
    const onTouch = () => { touched.current = true }
    box.addEventListener('pointerdown', onTouch)
    box.addEventListener('wheel', onTouch, { passive: true })
    return () => {
      box.removeEventListener('pointerdown', onTouch)
      box.removeEventListener('wheel', onTouch)
    }
  }, [map, settled])

  const spots = JSON.stringify(positions)
  useEffect(() => {
    const points = JSON.parse(spots)
    if (points.length === 0 || (fitted.current && !settled)) return
    if (settled && touched.current) {
      touched.current = false
      return
    }
    fitted.current = true
    if (points.length === 1) map.setView(points[0], 6)
    else map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 12 })
  }, [spots, settled, map])
  return null
}

function PlaceMarker({ lat, lng, events, delay }) {
  // Fixed when it first shows: a new icon would play its entrance again
  const [delayMs] = useState(delay)
  const color = getTagPalette(events[0].tags?.[0] || 'general').activeBg
  return (
    <Marker position={[lat, lng]} icon={createMarkerIcon(color, events.length, delayMs)}>
      <Popup>
        <PopupContent events={events} />
      </Popup>
    </Marker>
  )
}

const popupArrowCls =
  'flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded-md text-text-default transition-colors hover:bg-surface-raised cursor-pointer disabled:text-gray-300 disabled:hover:bg-transparent disabled:cursor-default'

// Divs, not paragraphs: Leaflet gives every <p> in a popup an 18px margin
function PopupContent({ events: popupEvents }) {
  const [idx, setIdx] = useState(0)
  const evt = popupEvents[idx]
  const total = popupEvents.length
  const step = (by) => (e) => {
    e.stopPropagation()
    setIdx((i) => Math.min(total - 1, Math.max(0, i + by)))
  }

  return (
    <div className="w-56 font-sans">
      <div className="flex items-center gap-1.5 text-xs text-text-default">
        <MapPin size={12} className="shrink-0 text-text-muted" aria-hidden="true" />
        <span className="truncate">{evt.location}</span>
      </div>
      <div className="mt-2 text-[13px] text-text-default">{formatEventDate(evt)}</div>
      <div className="font-display text-xl font-medium leading-snug text-text-strong">{evt.title}</div>
      {evt.description && (
        <div className="mt-1 text-[13px] leading-relaxed text-text-default line-clamp-2">{evt.description}</div>
      )}
      {evt.people?.length > 0 && (
        <div className="mt-1.5 truncate text-xs text-text-default">{evt.people.join(', ')}</div>
      )}
      <div className="mt-3 flex items-center gap-1 border-t border-gray-200 pt-2">
        <button
          type="button"
          onClick={() => useTimelineStore.getState().openEventDetail(evt)}
          className="h-9 sm:h-7 text-[13px] font-semibold text-text-strong underline decoration-gray-300 underline-offset-4 hover:decoration-current cursor-pointer"
        >
          Open event
        </button>
        {total > 1 && (
          <div className="ml-auto flex items-center">
            <button type="button" onClick={step(-1)} disabled={idx === 0} aria-label="Previous event here" className={popupArrowCls}>
              <ChevronLeft size={16} />
            </button>
            <span className="text-xs text-text-default">{idx + 1} of {total}</span>
            <button type="button" onClick={step(1)} disabled={idx === total - 1} aria-label="Next event here" className={popupArrowCls}>
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function MapView({ events }) {
  const darkMode = useTimelineStore((s) => s.darkMode)
  const [tilesFailed, setTilesFailed] = useState(false)
  const [tilesTry, setTilesTry] = useState(0)

  // Events that have location data
  const eventsWithLocation = events.filter((e) => e.location?.trim())
  const noLocations = eventsWithLocation.length === 0

  // "New York" is looked up once, not per event
  const names = [...new Map(eventsWithLocation.map((e) => [keyOf(e.location), e.location])).values()]
  const { found, misses, waiting, searching, failed, retry } = usePlaces(names)

  const placed = eventsWithLocation.filter((e) => found[keyOf(e.location)])
  // One event per place the search couldn't find, to open and fix the spelling
  const missing = names
    .filter((name) => misses.has(keyOf(name)))
    .map((name) => eventsWithLocation.find((e) => keyOf(e.location) === keyOf(name)))

  // Events at the same spot share a marker
  const groups = new Map()
  for (const event of placed) {
    const { lat, lng } = found[keyOf(event.location)]
    const key = `${lat.toFixed(5)},${lng.toFixed(5)}`
    if (!groups.has(key)) groups.set(key, { key, lat, lng, events: [] })
    groups.get(key).events.push(event)
  }
  const markers = [...groups.values()]

  // One tile that loads means the map is there, gaps and all
  const tileEvents = {
    tileerror: () => setTilesFailed(true),
    tileload: () => setTilesFailed(false),
  }

  if (noLocations) {
    return (
      <EmptyState
        icon={MapPin}
        title="No events with locations"
        description="Add locations to your events to see them on the map."
        hint="Edit an event and use the location field to add a place."
      />
    )
  }

  return (
    <div className="space-y-3">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: MOTION_DURATION.SLOW, ease: EASE_OUT }}
        className="view-frame relative isolate rounded-xl border border-gray-200/60 overflow-hidden"
      >
        <MapContainer
          center={[20, 0]}
          zoom={2}
          style={{ height: '100%', width: '100%' }}
          scrollWheelZoom
          zoomControl
        >
          {/* key forces a tile remount on theme switch — Leaflet doesn't re-render on url change */}
          {darkMode ? (
            <TileLayer
              key={`dark-${tilesTry}`}
              eventHandlers={tileEvents}
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
              url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
            />
          ) : (
            <TileLayer
              key={`light-${tilesTry}`}
              eventHandlers={tileEvents}
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
          )}

          {/* Cap the stagger so a huge marker set doesn't leave late markers popping in seconds late */}
          {markers.map((m, i) => (
            <PlaceMarker key={m.key} lat={m.lat} lng={m.lng} events={m.events} delay={Math.min(i, 20) * 25} />
          ))}

          {markers.length > 0 && <FitBounds positions={markers.map((m) => [m.lat, m.lng])} settled={!searching} />}
        </MapContainer>
        {tilesFailed && (
          <div role="status" className="absolute inset-x-3 bottom-3 z-[1000] mx-auto flex w-fit max-w-[calc(100%-1.5rem)] items-center gap-3 rounded-[10px] border border-gray-200 bg-surface py-1.5 pl-3.5 pr-1.5 text-[13px] text-text-strong shadow-lg">
            <span>{isOffline() ? 'You’re offline, so the map can’t be drawn.' : 'The map didn’t load.'}{markers.length > 0 && ' Your places are still marked.'}</span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setTilesFailed(false)
                setTilesTry((n) => n + 1)
              }}
              className="shrink-0"
            >
              Try again
            </Button>
          </div>
        )}
      </motion.div>

      {/* Below the map and always here, so the map never moves */}
      <div className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-text-default" role="status">
        {searching ? (
          <span className="flex items-center gap-2">
            <Loader2 size={14} className="animate-spin" aria-hidden="true" />
            Finding places on the map, {names.length - waiting} of {names.length}
          </span>
        ) : (
          <span>
            {placed.length} of {pluralize(eventsWithLocation.length, 'event')} on the map
          </span>
        )}
        {failed && (
          <span className="flex flex-wrap items-center gap-2 text-text-strong">
            {isOffline()
              ? `You’re offline, so ${pluralize(waiting, 'place')} couldn’t be looked up.`
              : `Place search isn’t answering, so ${pluralize(waiting, 'place')} couldn’t be looked up.`}
            <Button variant="secondary" size="sm" onClick={retry}>Try again</Button>
          </span>
        )}
        {missing.length > 0 && (
          <span className="flex flex-wrap items-center gap-1.5">
            Couldn’t find
            {missing.slice(0, MAP_MISSING_MAX).map((event) => (
              <button
                key={event.id}
                type="button"
                onClick={() => useTimelineStore.getState().openEventDetail(event)}
                aria-label={`${event.location}, open ${event.title}`}
                className="inline-flex h-8 pointer-coarse:h-11 items-center gap-1.5 rounded-full border border-gray-200 bg-surface px-3 text-text-strong transition-colors duration-150 hover:bg-surface-raised cursor-pointer"
              >
                <MapPinOff size={13} className="text-text-muted" aria-hidden="true" />
                {event.location}
              </button>
            ))}
            {missing.length > MAP_MISSING_MAX && <span>and {missing.length - MAP_MISSING_MAX} more</span>}
          </span>
        )}
      </div>
    </div>
  )
}

export default MapView
