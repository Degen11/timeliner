import { createClient } from '@supabase/supabase-js'
import { REQUEST_TIMEOUT_MS } from '@/utils/constants'
import { fetchWithTimeout } from '@/utils/request'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// Stable device ID so we can scope data without auth
const DEVICE_KEY = 'timeliner_device_id'

export function getDeviceId() {
  let id = localStorage.getItem(DEVICE_KEY)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(DEVICE_KEY, id)
  }
  return id
}

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('[Timeliner] Supabase env vars missing — running in local-only mode')
} else {
  if (import.meta.env.DEV) console.log('[Timeliner] Supabase client configured for', supabaseUrl)
}

// Pass device_id as a global custom header so RLS policies can enforce
// data isolation at the database level (see supabase-migration.sql).
export const supabase =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, {
        global: {
          // A stalled request has to fail, or "Saving…" would never end
          fetch: (url, init) =>
            fetchWithTimeout(url, {
              ...init,
              timeoutMs: String(url).includes('/storage/') ? REQUEST_TIMEOUT_MS.PHOTOS : REQUEST_TIMEOUT_MS.DEFAULT,
            }),
          headers: { 'x-device-id': getDeviceId() },
        },
      })
    : null
