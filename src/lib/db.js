import { supabase, getDeviceId } from './supabase'

// ─── Helpers ──────────────────────────────────────────────

function isOnline() {
  return supabase !== null
}

function mapEventToRow(event, timelineId, index) {
  return {
    id: event.id,
    timeline_id: timelineId,
    title: event.title || 'Untitled',
    description: event.description || null,
    date_start: event.dateStart || null,
    date_end: event.dateEnd || null,
    date_raw: event.dateRaw || null,
    date_precision: event.datePrecision || 'day',
    flagged: event.flagged || false,
    flag_reason: event.flagReason || null,
    people: event.people || [],
    tags: event.tags || [],
    photos: event.photos || [],
    location: event.location || null,
    recurrence: event.recurrence || null,
    attachments: Array.isArray(event.attachments) ? event.attachments : [],
    sort_index: index,
  }
}

function mapRowToEvent(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    dateStart: row.date_start,
    dateEnd: row.date_end,
    dateRaw: row.date_raw,
    datePrecision: row.date_precision,
    flagged: row.flagged,
    flagReason: row.flag_reason,
    people: row.people || [],
    tags: row.tags || [],
    photos: row.photos || [],
    location: row.location || null,
    recurrence: row.recurrence || null,
    attachments: Array.isArray(row.attachments) ? row.attachments : [],
  }
}

export { mapEventToRow, mapRowToEvent }

// The API returns at most 1,000 rows per request by default and says nothing
// about the rest, so anything that can grow is read page by page.
const PAGE_SIZE = 1000
// Ids travel in the URL, which has a length limit
const DELETE_BATCH = 100

/**
 * Read every row of a query. `makeQuery` builds it with a stable order and an
 * exact count; this adds the range. Returns { rows } or { error }, never part
 * of the rows: a cut-off list would look like events had been deleted.
 */
async function fetchAllRows(makeQuery) {
  const rows = []
  for (;;) {
    const { data, error, count } = await makeQuery().range(rows.length, rows.length + PAGE_SIZE - 1)
    if (error) return { error }
    const page = data || []
    rows.push(...page)
    // The count copes with projects whose limit is lower than PAGE_SIZE
    const more = count == null ? page.length === PAGE_SIZE : rows.length < count
    if (page.length === 0 || !more) return { rows }
  }
}

// ─── Timelines ────────────────────────────────────────────

async function fetchTimelines() {
  if (!isOnline()) return null
  const deviceId = getDeviceId()
  const { data, error } = await supabase
    .from('timelines')
    .select('*')
    .eq('device_id', deviceId)
    .order('created_at', { ascending: true })

  if (error) {
    console.error('fetchTimelines error:', error)
    return null
  }
  return data
}

export async function upsertTimeline({ id, name, sortOrder, activeView }) {
  if (!isOnline()) return
  const deviceId = getDeviceId()
  const { error } = await supabase.from('timelines').upsert(
    {
      id,
      device_id: deviceId,
      name: name || 'Untitled',
      sort_order: sortOrder || 'date-asc',
      active_view: activeView || 'vertical',
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  )
  if (error) {
    console.error('upsertTimeline error:', error)
    throw new Error(`upsertTimeline: ${error.message}`)
  }
}

export async function deleteTimelineRemote(timelineId) {
  if (!isOnline()) return
  const { error } = await supabase.from('timelines').delete().eq('id', timelineId)
  if (error) {
    console.error('deleteTimeline error:', error)
    throw new Error(`deleteTimeline: ${error.message}`)
  }
}

export async function renameTimelineRemote(timelineId, name) {
  if (!isOnline()) return
  const { error } = await supabase
    .from('timelines')
    .update({ name, updated_at: new Date().toISOString() })
    .eq('id', timelineId)
  if (error) {
    console.error('renameTimeline error:', error)
    throw new Error(`renameTimeline: ${error.message}`)
  }
}

// ─── Events ───────────────────────────────────────────────

export async function syncEvents(timelineId, events) {
  if (!isOnline() || !timelineId) return

  // Capture sync start time before any writes — used to protect events
  // created by other devices during this sync window
  const syncStartedAt = new Date().toISOString()

  const rows = events.map((e, i) => mapEventToRow(e, timelineId, i))
  const localIds = new Set(events.map((e) => e.id))

  // Upsert current events in batches (safe — no data loss on partial failure)
  const BATCH = 500
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH)
    const { error } = await supabase.from('events').upsert(batch, { onConflict: 'id,timeline_id' })
    if (error) {
      console.error('syncEvents upsert error:', error)
      throw new Error(`syncEvents upsert: ${error.message}`)
    }
  }

  // Remove remote events that no longer exist locally, but only if they
  // were created before this sync started. This prevents deleting
  // events created by other devices during the sync window.
  const { rows: remoteEvents, error: fetchError } = await fetchAllRows(() =>
    supabase
      .from('events')
      .select('id, created_at', { count: 'exact' })
      .eq('timeline_id', timelineId)
      .lt('created_at', syncStartedAt)
      .order('id', { ascending: true })
  )

  if (fetchError) {
    console.error('syncEvents fetch-for-delete error:', fetchError)
    throw new Error(`syncEvents fetch-for-delete: ${fetchError.message}`)
  }

  const toDelete = remoteEvents.map((r) => r.id).filter((id) => !localIds.has(id))

  for (let i = 0; i < toDelete.length; i += DELETE_BATCH) {
    const { error: deleteError } = await supabase
      .from('events')
      .delete()
      .eq('timeline_id', timelineId)
      .in('id', toDelete.slice(i, i + DELETE_BATCH))
    if (deleteError) {
      console.error('syncEvents cleanup error:', deleteError)
      throw new Error(`syncEvents cleanup: ${deleteError.message}`)
    }
  }
}

export async function deleteEventRemote(timelineId, eventId) {
  if (!isOnline() || !timelineId) return
  const { error } = await supabase
    .from('events')
    .delete()
    .eq('id', eventId)
    .eq('timeline_id', timelineId)
  if (error) {
    console.error('deleteEvent error:', error)
    throw new Error(`deleteEvent: ${error.message}`)
  }
}

// ─── Connection test ──────────────────────────────────────

export async function testConnection() {
  if (!isOnline()) {
    console.warn('[Timeliner] Supabase offline — no client configured')
    return false
  }
  try {
    const { error } = await supabase.from('timelines').select('id').limit(1)
    if (error) {
      console.error('[Timeliner] Supabase connection FAILED:', error.message)
      return false
    }
    if (import.meta.env.DEV) console.log('[Timeliner] Supabase connection OK')
    return true
  } catch (err) {
    console.error('[Timeliner] Supabase connection FAILED:', err.message)
    return false
  }
}

// ─── Initial load ─────────────────────────────────────────

export async function loadInitialData() {
  if (!isOnline()) return null

  const timelines = await fetchTimelines()
  if (!timelines || timelines.length === 0) return null

  // One query for all events across all timelines (replaces N+1 loop)
  const timelineIds = timelines.map((tl) => tl.id)
  const { rows: allEvents, error } = await fetchAllRows(() =>
    supabase
      .from('events')
      .select('*', { count: 'exact' })
      .in('timeline_id', timelineIds)
      .order('timeline_id', { ascending: true })
      .order('sort_index', { ascending: true })
      .order('id', { ascending: true })
  )

  if (error) {
    // Abort the whole remote load on a partial failure. Returning timelines
    // with empty event lists here would let the hydration merge overwrite
    // good local snapshots with [] (silent data loss).
    console.error('loadInitialData events error:', error)
    return null
  }

  // Group events by timeline_id
  const eventsByTimeline = new Map()
  for (const row of allEvents) {
    const list = eventsByTimeline.get(row.timeline_id) || []
    list.push(mapRowToEvent(row))
    eventsByTimeline.set(row.timeline_id, list)
  }

  return timelines.map((tl) => ({
    id: tl.id,
    name: tl.name,
    sortOrder: tl.sort_order,
    activeView: tl.active_view,
    events: eventsByTimeline.get(tl.id) || [],
    createdAt: tl.created_at,
    updatedAt: tl.updated_at,
  }))
}
