// ─── Dexie-backed data storage for timeline state ─────
// Stores events and timelines in IndexedDB via Dexie.

import db from './dexieDb'

const DATA_KEY = 'current'

/**
 * Save timeline data to IndexedDB.
 */
export async function saveData(data) {
  try {
    await db.state.put(data, DATA_KEY)
    return { ok: true }
  } catch (err) {
    console.error('[dataStore] saveData error:', err)
    return { ok: false, error: err }
  }
}

/**
 * Load timeline data from IndexedDB. Returns null if nothing is stored yet and
 * throws when the browser can't read it: "no data" and "couldn't look" must
 * never be mixed up, or a read error would show someone an empty app.
 */
export async function loadData() {
  // Dexie doesn't reopen by itself after a failed open
  if (!db.isOpen()) await db.open()
  const result = await db.state.get(DATA_KEY)
  return result || null
}
