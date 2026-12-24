import { toast as sonnerToast } from 'sonner'
import { VIEWS, SORT_OPTIONS, REQUEST_TIMEOUT_MS, TOAST_DURATION, RECENT_EVENTS_MAX, setCustomTagRegistry } from '@/utils/constants'
import { haptic } from '@/utils/haptics'
import { withViewTransition } from '@/utils/viewTransition'
import { fetchWithTimeout, RequestTimeoutError } from '@/utils/request'

const INSIGHTS_UNAVAILABLE = 'Timeliner didn’t get an answer this time.'
const INSIGHTS_OFFLINE = 'Timeliner couldn’t connect. Check your internet connection.'

const INSIGHTS_SLOW = 'That took too long, so Timeliner stopped waiting.'

// Insights belong to one timeline: drop them whenever another one opens
export const NO_INSIGHTS = {
  insightsData: null,
  insightsError: null,
  insightsLoading: false,
  insightsCheckedAt: null,
  dismissedInsightIds: [],
}

/** What a timeline opens with: nothing picked, open or filtered from the last one. */
export const freshTimelineUI = () => ({
  ...NO_INSIGHTS,
  selectedEventIds: [],
  detailEvent: null,
  reviewMode: false,
  // A new object each time: the page goes back to its start when this changes
  filters: { search: '', people: [], tags: [], dateFrom: '', dateTo: '' },
})

// The check in flight. An answer for a timeline that's no longer open is ignored.
let insightsRequest = null

/** Forget the check in flight, if any. */
export function cancelInsights() {
  insightsRequest?.abort()
  insightsRequest = null
}

export function createUISlice(set, get, { persist }) {
  return {
    // View & layout
    activeView: VIEWS.VERTICAL,
    filters: { search: '', people: [], tags: [], dateFrom: '', dateTo: '' },
    reviewMode: false,
    sortOrder: SORT_OPTIONS.DATE_ASC,
    groupZoom: 'year',
    verticalCompact: false,
    verticalDesign: 'classic',
    horizontalDesign: 'classic',
    sidebarCollapsed: false,
    darkMode: false,
    draftText: '',

    // Custom tags
    customTags: [],

    // Search focus (incremented to request focus in SearchInput)
    searchFocusCounter: 0,

    // Event detail view — the event object currently open in the read-only
    // detail drawer (any card click routes here; editing is an explicit action)
    detailEvent: null,
    recentEventIds: [],       // most recently opened first (session only, for the command palette)

    // Year jump request (counter pattern — VerticalView performs the scroll)
    yearJumpYear: null,
    yearJumpCounter: 0,

    // Parsing

    // Insights (timeline analysis)
    insightsPanelOpen: false,
    insightsLoading: false,
    insightsData: null,       // { insights: [...], usage: {...} }
    insightsCheckedAt: null,  // ms timestamp of the last successful analysis
    insightsError: null,
    dismissedInsightIds: [],

    setActiveView: (activeView) => {
      if (activeView === get().activeView) return
      withViewTransition(() => set({ activeView }))
      persist({ ...get(), activeView })
    },

    setSortOrder: (sortOrder) => {
      set({ sortOrder })
      persist({ ...get(), sortOrder })
    },

    setGroupZoom: (groupZoom) => {
      set({ groupZoom })
      persist({ ...get(), groupZoom })
    },

    setVerticalCompact: (verticalCompact) => {
      withViewTransition(() => set({ verticalCompact }))
      persist({ ...get(), verticalCompact })
    },

    setVerticalDesign: (verticalDesign) => {
      withViewTransition(() => set({ verticalDesign }))
      persist({ ...get(), verticalDesign })
    },

    setHorizontalDesign: (horizontalDesign) => {
      withViewTransition(() => set({ horizontalDesign }))
      persist({ ...get(), horizontalDesign })
    },

    toggleSidebar: () => {
      const sidebarCollapsed = !get().sidebarCollapsed
      set({ sidebarCollapsed })
      persist({ ...get(), sidebarCollapsed })
    },

    toggleDarkMode: () => {
      const darkMode = !get().darkMode
      haptic('light')
      set({ darkMode })
      persist({ ...get(), darkMode })
      // DOM application (dark class + theme-color + view-transition crossfade)
      // happens in App.jsx's darkMode effect — single owner, no double-apply.
    },

    setFilters: (filters) => {
      set({ filters })
      persist({ ...get(), filters })
    },
    clearFilters: () => {
      const filters = { search: '', people: [], tags: [], dateFrom: '', dateTo: '' }
      set({ filters })
      persist({ ...get(), filters })
    },
    toggleReviewMode: () => set({ reviewMode: !get().reviewMode }),

    addCustomTag: (tag) => {
      const trimmed = tag.trim().toLowerCase()
      if (!trimmed) return
      const existing = get().customTags
      if (existing.includes(trimmed)) return
      const customTags = [...existing, trimmed]
      set({ customTags })
      setCustomTagRegistry(customTags)
      persist({ ...get(), customTags })
    },

    removeCustomTag: (tag) => {
      const customTags = get().customTags.filter((t) => t !== tag)
      set({ customTags })
      setCustomTagRegistry(customTags)
      persist({ ...get(), customTags })
    },

    setDraftText: (draftText) => set({ draftText }),

    requestSearchFocus: () => set((s) => ({ searchFocusCounter: s.searchFocusCounter + 1 })),
    clearSearchFocusRequest: () => set({ searchFocusCounter: 0 }),

    openEventDetail: (event) =>
      set((s) => ({
        detailEvent: event,
        recentEventIds: [event.id, ...s.recentEventIds.filter((id) => id !== event.id)].slice(0, RECENT_EVENTS_MAX),
      })),
    closeEventDetail: () => set({ detailEvent: null }),

    requestYearJump: (year) =>
      set((s) => ({ yearJumpYear: year, yearJumpCounter: s.yearJumpCounter + 1 })),

    // ─── Insights ──────────────────────────────────────────
    setInsightsPanelOpen: (open) => set({ insightsPanelOpen: open }),

    fetchInsights: async () => {
      const events = get().events
      if (!events || events.length === 0) return

      insightsRequest?.abort()
      const request = new AbortController()
      insightsRequest = request
      set({ insightsLoading: true, insightsError: null })

      try {
        const data = await fetchWithTimeout('/api/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ events }),
          timeoutMs: REQUEST_TIMEOUT_MS.ANALYZE,
          signal: request.signal,
        }, async (response) => {
          if (!response.ok) {
            const err = await response.json().catch(() => ({}))
            throw new Error(err.error || INSIGHTS_UNAVAILABLE)
          }
          return response.json()
        })
        if (insightsRequest !== request) return
        set({ insightsData: data, insightsLoading: false, insightsCheckedAt: Date.now() })
      } catch (err) {
        if (insightsRequest !== request) return
        // Browsers word their own errors differently: a TypeError means the network is
        // down, a SyntaxError that the reply wasn't JSON
        let message = err.message
        if (err instanceof TypeError) message = INSIGHTS_OFFLINE
        else if (err instanceof SyntaxError) message = INSIGHTS_UNAVAILABLE
        else if (err instanceof RequestTimeoutError) message = INSIGHTS_SLOW
        set({ insightsError: message, insightsLoading: false })
      }
    },

    dismissInsight: (id) => {
      set({ dismissedInsightIds: [...get().dismissedInsightIds, id] })
    },

    clearInsights: () => {
      set({ insightsData: null, insightsError: null, dismissedInsightIds: [] })
    },

    showToast: (message, opts) => {
      // Errors stay up longer: there's more to read and usually something to do
      const fallback = opts?.variant === 'error' ? TOAST_DURATION.MEDIUM : TOAST_DURATION.DEFAULT
      const duration = typeof opts === 'number' ? opts : (opts?.duration ?? fallback)
      const actionLabel = typeof opts === 'object' ? opts?.actionLabel : undefined
      const onAction = typeof opts === 'object' ? opts?.onAction : undefined
      const variant = typeof opts === 'object' ? opts?.variant : undefined

      // Same id: replaces the toast that's up instead of stacking another
      const toastOpts = opts?.id ? { duration, id: opts.id } : { duration }
      if (actionLabel && onAction) {
        toastOpts.action = { label: actionLabel, onClick: onAction }
      }

      const fn = typeof sonnerToast[variant] === 'function' ? sonnerToast[variant] : sonnerToast
      fn(message, toastOpts)
    },

    clearToast: () => sonnerToast.dismiss(),
    dismissToast: (id) => sonnerToast.dismiss(id),
  }
}
