import { useState, useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import { MapPin, MapPinOff, Loader2, ChevronLeft, ChevronRight } from 'lucide-react'
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { formatEventDate } from '@/utils/dateUtils'
import { getTagPalette, MAP_MISSING_MAX, MOTION_DURATION, EASE_OUT } from '@/utils/constants'
import { pluralize } from '@/utils/ui'
import EmptyState from '@/components/shared/EmptyState'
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

/** Geocode a location string → { lat, lng } or null */
async function geocodeLocation(location, cache) {
  if (!location) return null
  const key = location.toLowerCase().trim()
  if (cache[key]) return cache[key]

  try {
    const params = new URLSearchParams({ q: location, format: 'json', limit: '1' })
    const res = await fetch(`${NOMINATIM_URL}?${params}`, {
      headers: { 'Accept-Language': 'en' },
    })
    if (!res.ok) return null
    const data = await res.json()
    if (data.length === 0) return null
    const result = { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) }
    cache[key] = result
    saveCache(cache)
    return result
  } catch {
    return null
  }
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

/** Component to fit map bounds to markers */
function FitBounds({ positions }) {
  const map = useMap()
  useEffect(() => {
    if (positions.length === 0) return
    if (positions.length === 1) {
      map.setView(positions[0], 6)
    } else {
      const bounds = L.latLngBounds(positions)
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 12 })
    }
  }, [positions, map])
  return null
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
      <div className="mt-2 font-serif text-[13px] tabular-nums text-text-default">{formatEventDate(evt)}</div>
      <div className="font-display text-[15px] font-bold leading-snug text-text-strong">{evt.title}</div>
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
            <span className="text-xs text-text-default tabular-nums">{idx + 1} of {total}</span>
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
  const [geocoded, setGeocoded] = useState([]) // [{ event, lat, lng }]
  const [loading, setLoading] = useState(false)
  const [progress, setProgress] = useState(0)
  const cacheRef = useRef(loadCache())

  // Events that have location data
  const eventsWithLocation = events.filter((e) => e.location)
  // Derived directly from the events — no need to mirror it into effect state.
  const noLocations = eventsWithLocation.length === 0

  // Deduplicate locations so "New York" is geocoded once, not per-event
  const uniqueLocations = (() => {
    const map = new Map()
    for (const evt of eventsWithLocation) {
      const key = evt.location.toLowerCase().trim()
      if (!map.has(key)) map.set(key, evt.location)
    }
    return [...map.values()]
  })()

  // Geocode unique locations, then map results back to events progressively
  useEffect(() => {
    // Nothing to geocode — render short-circuits on `noLocations`, so the
    // previous geocoded results are never read and don't need clearing here.
    if (eventsWithLocation.length === 0) return

    let cancelled = false
    // Prime the loading UI before kicking off the async geocode below.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initializes loading state for an async data-fetch effect
    setLoading(true)
    setProgress(0)
    setGeocoded([])

    const geocodeAll = async () => {
      // Phase 1: geocode each unique location string
      const coordsByKey = {}
      for (let i = 0; i < uniqueLocations.length; i++) {
        if (cancelled) return
        const loc = uniqueLocations[i]
        const key = loc.toLowerCase().trim()
        const isCached = !!cacheRef.current[key]
        const coords = await geocodeLocation(loc, cacheRef.current)
        if (coords) coordsByKey[key] = coords
        if (!cancelled) setProgress(i + 1)
        // Nominatim rate limit: max 1 req/sec for uncached
        if (!isCached && i < uniqueLocations.length - 1) {
          await new Promise((r) => setTimeout(r, 1100))
        }
      }

      if (cancelled) return

      // Phase 2: map all events to their geocoded coordinates
      const results = []
      for (const evt of eventsWithLocation) {
        const key = evt.location.toLowerCase().trim()
        const coords = coordsByKey[key]
        if (coords) results.push({ event: evt, ...coords })
      }
      setGeocoded(results)
      setLoading(false)
    }

    geocodeAll()
    return () => { cancelled = true }
  }, [eventsWithLocation, uniqueLocations])

  // One event per place the search couldn't find, to open and fix the spelling
  const missing = loading
    ? []
    : eventsWithLocation.filter(
        (e, i, all) =>
          !geocoded.some((g) => g.event.id === e.id) &&
          all.findIndex((o) => o.location.toLowerCase().trim() === e.location.toLowerCase().trim()) === i
      )

  const positions = geocoded.map((g) => [g.lat, g.lng])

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
      {loading && (
        <div className="flex items-center gap-2 text-[13px] text-text-default" role="status">
          <Loader2 size={14} className="animate-spin" />
          <span>Finding places on the map, {progress} of {uniqueLocations.length}</span>
        </div>
      )}

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: MOTION_DURATION.SLOW, ease: EASE_OUT }}
        className="rounded-xl border border-gray-200/60 overflow-hidden"
        style={{ height: 500 }}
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
              key="dark"
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
              url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
            />
          ) : (
            <TileLayer
              key="light"
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
          )}

          {/* Group events by location coordinate so co-located events share a marker */}
          {(() => {
            const groups = new Map()
            for (const g of geocoded) {
              const key = `${g.lat.toFixed(5)},${g.lng.toFixed(5)}`
              if (!groups.has(key)) groups.set(key, { lat: g.lat, lng: g.lng, events: [] })
              groups.get(key).events.push(g.event)
            }
            return [...groups.values()].map((group, i) => {
              const firstEvent = group.events[0]
              const palette = getTagPalette(firstEvent.tags?.[0] || 'general')
              // Cap the stagger so a huge marker set doesn't leave late markers popping in seconds late
              const icon = createMarkerIcon(palette.activeBg, group.events.length, Math.min(i, 20) * 25)
              return (
                <Marker
                  key={`${group.lat},${group.lng}`}
                  position={[group.lat, group.lng]}
                  icon={icon}
                >
                  <Popup>
                    <PopupContent events={group.events} />
                  </Popup>
                </Marker>
              )
            })
          })()}

          {positions.length > 0 && <FitBounds positions={positions} />}
        </MapContainer>
      </motion.div>

      {!loading && (geocoded.length > 0 || missing.length > 0) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-text-default" role="status">
          <span>
            {geocoded.length} of {pluralize(eventsWithLocation.length, 'event')} on the map
          </span>
          {missing.length > 0 && (
            <span className="flex flex-wrap items-center gap-1.5">
              Couldn’t find
              {missing.slice(0, MAP_MISSING_MAX).map((event) => (
                <button
                  key={event.id}
                  type="button"
                  onClick={() => useTimelineStore.getState().openEventDetail(event)}
                  aria-label={`${event.location}, open ${event.title}`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-gray-200 bg-surface px-3 text-text-strong transition-colors duration-150 hover:bg-surface-raised cursor-pointer"
                >
                  <MapPinOff size={13} className="text-text-muted" aria-hidden="true" />
                  {event.location}
                </button>
              ))}
              {missing.length > MAP_MISSING_MAX && <span>and {missing.length - MAP_MISSING_MAX} more</span>}
            </span>
          )}
        </div>
      )}
    </div>
  )
}

export default MapView
