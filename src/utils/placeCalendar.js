import { CALENDAR_GAP, CALENDAR_SCREEN_MARGIN } from './constants'

/**
 * Where a calendar of `size` goes for a trigger at `rect`, in fixed-position
 * coordinates: under it, above it when only that side has room, and always
 * fully on screen.
 */
export function placeCalendar(rect, size, viewport) {
  const farthestLeft = viewport.width - size.width - CALENDAR_SCREEN_MARGIN
  const left = Math.max(CALENDAR_SCREEN_MARGIN, Math.min(rect.left, farthestLeft))

  const below = rect.bottom + CALENDAR_GAP
  if (below + size.height <= viewport.height - CALENDAR_SCREEN_MARGIN) return { left, top: below }
  if (rect.top - CALENDAR_GAP - size.height >= CALENDAR_SCREEN_MARGIN) {
    return { left, bottom: viewport.height - rect.top + CALENDAR_GAP }
  }
  return { left, top: Math.max(CALENDAR_SCREEN_MARGIN, viewport.height - size.height - CALENDAR_SCREEN_MARGIN) }
}
