# CLAUDE.md

## Project overview

Timeliner is a local-first, AI-powered timeline editor. Users paste unstructured text (a biography, journal, historical account) and Claude AI extracts structured events into an interactive visual timeline. Data lives in the browser (IndexedDB + localStorage) with optional Supabase cloud sync. Deployed as a Vercel SPA with serverless API endpoints.

## Tech stack

- **Core**: React 19 (pure JavaScript, no TypeScript), Vite 8 (Rolldown), Zustand 5 (single store, 4 slices), React Router 7, Tailwind CSS 4 (via `@tailwindcss/vite`, no PostCSS config)
- **UI**: Radix UI primitives, Framer Motion 15, lucide-react, sonner (toasts), vaul (mobile drawers), class-variance-authority + clsx + tailwind-merge (`cn()`), react-hotkeys-hook, nuqs (URL state)
- **Data**: Dexie 4 (IndexedDB), Supabase (optional sync), Zod 4, date-fns 4, lz-string (share URLs)
- **Views/export**: Leaflet + react-leaflet (lazy), @tanstack/react-virtual, jsPDF + PapaParse + file-saver
- **Tooling**: Vitest 5 (jsdom + @testing-library/react), ESLint 10 flat config (react-hooks 7, which carries the React Compiler rules, plus react-refresh), vite-plugin-pwa, @vercel/analytics

## Architecture

```
src/
├── main.jsx              # React root: StrictMode → BrowserRouter → App
├── App.jsx               # ErrorBoundary → MotionConfig → TooltipProvider → hydration → routes
├── index.css             # Tailwind v4 imports, CSS custom properties (design tokens), dark mode
├── components/
│   ├── layout/           # Shell, Header, Sidebar(+Content), Footer, BottomTabBar, ExportModal
│   ├── landing/          # HomePage ("/": landing or editor), Landing + its sections, data.js, landing.css
│   ├── import/           # ImportFlow: the full-screen paste/upload → check → done screens
│   ├── timeline/         # All timeline views, modals, toolbar, export, batch actions
│   ├── shared/           # Reusable domain UI: Badge, DatePicker, AnimatedModal, PeopleInput, ...
│   ├── ui/               # Radix wrappers: Button, Input, Select, Popover, Tooltip, DropdownMenu, ...
│   ├── input/            # PhotoUpload
│   ├── filters/          # MultiSelect, SearchInput
│   └── review/           # ReviewPanel (one-at-a-time flagged-date check)
├── store/
│   ├── useTimelineStore.js   # Root Zustand store, persistence, sync
│   ├── selectors.js          # Pure filter/sort/group functions
│   └── slices/               # eventsSlice, photosSlice, uiSlice, timelinesSlice
├── lib/                  # Data layer: dataService (orchestrator), dataStore/dexieDb (IndexedDB),
│                         # photoStore/photoSync (photo blobs), supabase/db (remote), utils (cn)
├── hooks/                # useDragScroll, useGroupedVirtualizer, useScrollReveal, useCardClick,
│                         # useEventForm, useKeyboardShortcuts(Timeline), useConfirmAction, ...
├── utils/                # constants.js (enums, tag palette, timing/motion constants, shared utils),
│                         # dateUtils, exportHelpers (+ exportText: dep-free clipboard/print split off it),
│                         # importHelpers, dedupeHelpers, shareEncoder, haptics, modalStack
├── workers/importWorker.js  # off-main-thread JSON/ICS/Markdown import for files >50KB (hooks/useImportWorker);
│                            # runs the importHelpers normalizers, never its own copies
└── schemas/event.js      # Zod event schemas (strict + loose)

api/                      # Vercel serverless functions
├── parse.js              # POST — Claude event+location extraction (claude-haiku-5-5, thinking off,
│                         #        max_tokens 32000). With { stream: true } it streams Claude's reply and
│                         #        answers NDJSON ({type:"event"} per event as it closes, then "done" or
│                         #        "error"; createEventScanner); otherwise { events, truncated }, salvaging
│                         #        truncated JSON. Errors before the first byte stay JSON status codes.
├── analyze.js            # POST — timeline insights (same model, thinking off)
├── share.js              # POST create / GET fetch + crawler OG HTML — share links via Supabase
├── og.js                 # GET per-share 1200x630 OG image (@vercel/og, fonts in api/_fonts/),
│                         #     served at /og/:id; missing/expired shares 302 to /og-image.png
├── _cache.js             # CDN lifetimes for shares (never past expires_at) and purge tags
└── _rateLimit.js         # Shared IP-based rate limiting (burst/daily)
```

### Routes

| Path | Component | Purpose |
|------|-----------|---------|
| `/` | `HomePage` | Landing page on a first visit, else the editor (`TimelinePage`, lazy) |
| `/timeline` | `Navigate` | Redirect to `/` (308 from Vercel, `Navigate` once the app is cached) |
| `/s?id=...` | `SharedViewPage` | Read-only shared timeline (noindex) |
| `/privacy` | `PrivacyPolicyPage` | Privacy policy (prerendered to `dist/privacy.html`) |
| `*` | `NotFoundPage` | 404 (noindex; prerendered to `dist/404.html`, served with a real 404 status) |

Vercel rewrites: `/share/:id` → `api/share.js`, `/og/:id` → `api/og.js`, `/privacy` → `privacy.html`, `/s` → `s.html` (a noindex shell with no landing-page content), or → `api/share.js` when a link-preview bot or assistant opens `/s?id=`. There is no catch-all: **a new client route needs its own rewrite**, or it answers 404. The service worker's navigation fallback skips `/share/`, `/og/`, `/api/` and anything with a file extension.

### Hydration (on mount in App.jsx)

`hydrateLocalData()` (localStorage→IndexedDB migration, load events/timelines) → `hydratePhotos()` (blobs from IndexedDB) → then `hydrateFromRemote()` + `syncRemotePhotos()` in parallel, off the critical path.

A failed local read is never treated as "no data": `loadData` throws, the store sets `_loadError`, `LoadError` replaces the timeline (Try again / Reload page / Start without them), `saveLocal` won't write an empty state over what it couldn't read, and remote hydration waits. Photos load on their own and never hold up the timeline.

**Cross-device conflict rule** (`src/lib/syncState.js`): every scheduled sync (`debouncedSync` in `store/remoteSync.js`) and every switch-away push marks the timeline unsynced; a successful push clears the mark unless a newer edit landed meanwhile. On start, `hydrateFromRemote` keeps the local copy of any timeline still marked (and pushes the active one); every other timeline takes the remote copy, and an empty remote event list never replaces local events. Switching, creating and deleting timelines never wait for the network: the push runs in the background (`pushInBackground`), writes for one timeline run one after another (`enqueueRemote`), and `pushUnsynced` catches up on reconnect or refocus. A timeline deleted while the cloud can't be reached stays in `timeliner_deleted_timelines` until its remote copy is gone, so hydration doesn't bring it back. Client and server clocks are never compared, because the server stamps `updated_at` on every sync. Whole-timeline last-writer-wins: two devices editing the same timeline offline means the last to sync wins. Remote lists are read in pages (`fetchAllRows`), because Supabase returns at most 1000 rows. A browser with no timelines of its own opens the latest one from the cloud.

**Several tabs** (`src/store/tabSync.js`): a save writes the whole state, so each one is announced over a `BroadcastChannel` and the other tabs merge it (`mergeTabs`) before they save. Edits not saved yet win for the open timeline, and a timeline missing on one side only counts as deleted when that tab says so. `saveCurrentAsTimeline` with events of its own waits for the saved timelines to load first.

**Switching timelines** resets everything tied to the old one through `freshTimelineUI()` (uiSlice): selection, open detail, review, filters and insights.

## State management

Single Zustand store from 4 slices; slices receive `{ persist, sync }` helpers to avoid circular deps.

- **eventsSlice** — event CRUD with 50-level undo/redo per timeline via `commitEvents()`: undo snapshot → transformer → persist → sync. Concurrent commits serialize via a lock + `queueMicrotask`. Deletes have a 6s undo window before remote deletion; pending remote deletes are queued in localStorage and `flushPendingDeletes` retries them at startup.
- **photosSlice** — `photoMap: { filename → displayUrl }` covers every timeline on the device, so switching timelines never touches it; `getTimelinePhotoNames` (selectors.js) says which photos to show for the open one. Names are unique (`uniquePhotoName` turns a second `image.jpg` into `image (2).jpg`). `relinkPhoto(filename, eventId | null)` moves a photo in one commit. `deletePhoto` hides it at once and only deletes the file after `UNDO_WINDOW_MS`, unless Undo or another timeline still needs it. Blobs live in IndexedDB with a background upload to Supabase Storage, whose keys go through `encodeName` / `decodeName`.
- **uiSlice** — view mode, sort, filters, dark mode, custom tags, parsing status, insights, toasts. Filters are `{ search, people, tags, dateFrom, dateTo }`; `getFilteredEvents` (selectors.js) does a date-range overlap test and search also matches `location`.
- **timelinesSlice** — multi-timeline CRUD/switching/hydration; tracks `_hydrating` and `saveStatus`.

### Persistence tiers

| Tier | Storage | What | Timing |
|------|---------|------|--------|
| 1 | localStorage | Settings (view, dark mode, sidebar, tags, activeTimelineId) | Debounced 500ms |
| 2 | IndexedDB (Dexie) | Events, timelines, custom tags, photo blobs | Debounced 500ms |
| 3 | Supabase | Timelines, events (all fields incl. location, recurrence, attachments), shared links, photos | Debounced 1500ms, 3 retries w/ backoff (`store/remoteSync.js`) |

localStorage keys: `timeliner_data` (settings), `timeliner_device_id` (Supabase device scoping), `timeliner_pending_deletes` (crash-surviving deferred deletes), `timeliner_unsynced` (timelines with local edits not yet in Supabase, see above), `timeliner_deleted_timelines` (deletes still to reach Supabase), `timeliner_geocode_cache`, `timeliner_search_history`.

## Data model

### Event (`src/schemas/event.js`)

```js
{
  id: string,               // "evt_" + 12 chars of crypto.randomUUID()
  title: string,            // required
  description: string | null,
  dateStart: string | null, // ISO: "YYYY", "YYYY-MM", or "YYYY-MM-DD"
  dateEnd: string | null,   // same format, for ranges
  dateRaw: string | null,   // original text from AI extraction
  datePrecision: "day" | "month" | "year" | "decade" | "approximate",
  flagged: boolean,         // AI-flagged ambiguous dates
  flagReason: string | null,
  people: string[],
  location: string | null,  // place name (city, country, venue) — geocoded by MapView
  tags: string[],           // 7 built-in + custom
  photos: string[],         // filenames referencing photoMap
  recurrence: {             // recurring-event rule, or null
    type: "yearly" | "monthly" | "weekly" | "custom",
    interval: number,       // default 1
    endDate: string | null, // ISO
  } | null,
  attachments: {            // external links / documents / audio
    type: "link" | "document" | "audio",
    url: string,
    label?: string,
  }[],
}
```

The API's `looseEventSchema` (in `api/parse.js`) mirrors the client schema, including the calendar check on `dateStart`/`dateEnd` (a local `isValidISODate` copy; events whose dates it drops come back flagged). It does not parse `recurrence`/`attachments`. `api/analyze.js` checks its suggestions and fixes the same way, because the app writes them straight into the timeline.

Two Zod schemas: `eventSchema` (strict, internal) and `looseEventSchema` (coerces messy AI/import data — intentional, don't tighten).

### Timeline (timelinesSlice)

```js
{
  id: "tl_" + 12 chars, name, events: Event[],   // snapshot on save/switch
  sortOrder: "date-asc", activeView: "vertical",
  createdAt, updatedAt,                           // ISO timestamps
}
```

## Key components & views

- **TimelinePage** — main orchestrator: filtering, pagination (50/page), selection mode. Delegates view rendering to `TimelineViewRenderer` (which wraps views in a `ViewErrorBoundary` keyed by view+variant) and modals to `TimelineModals`. `SharedViewPage` renders through the same `TimelineViewRenderer` with `editable={false}` — never give a page its own view switch.
- **Shell / Sidebar / Header** — app layout, timeline list, save status. The expanded sidebar (and mobile filter drawer) **doesn't scroll** (the filters block does, only on windows too short for its fully folded form): `SidebarContent` fills the height, folds by the room its parts really get (container-query variants `sidebar-short` and `filters-*` in `index.css`, never viewport-height media queries, which can't see the review card), fixed blocks are `shrink-0`, and the People/Tags `FilterChips` (`fill` mode) measure how many chips fit the leftover space and fold the rest into a "+N" chip with a searchable list. Keep new sidebar content `shrink-0` and short. Sort (`SortBar`) sits in the Filters heading, or beside the "N of M events" row while filters are on so it's always reachable (phones also get it above the vertical and grid views); date filtering is `YearRangeFilter` (histogram with kept years dark, dual-thumb slider, typed year fields, decade shortcuts, "Exact dates" pickers in a popover, since the sidebar has no room to grow).
- **EventCard** — single event across all views. The full card is a solid surface with a date column (`getDateParts`: year, finer detail, precision label; it folds above the title below a 28rem card width via `@container`), place/people lines, tag swatches, and a flag strip quoting `dateRaw`. `compact` rows keep the frosted `CARD_STYLE` look. `underYear` (classic vertical, where a year numeral sits beside the card) makes the date column lead with what the numeral leaves out ("Jul 14", "to 1889", "Year only"); `fill` stretches the card to its grid row. **AddEventModal / EditEventModal** — forms via `useEventForm` + shared `EventFormFields` inside `EventFormShell` (pinned footer, Mod+Enter submits). Fields use `PeopleInput variant="chips"` (form value stays a comma string), `TagPicker`, and `WhenField` for the date: one text input read by `parseDatePhrase` ("summer 1994", "the 1990s", "about 1950", "3 May 1996 – 1998") that writes dateStart/dateEnd/datePrecision, with a live "Saved as" line and a calendar button; `formatDateForInput` writes a date back as text that parses to the same value. Extras (repeat, links, photos) go in `DisclosureRow`s. Edit shows the import's date flag with "Mark as checked".
- **HomePage / Landing** — a first visit gets the landing page without the editor's code, which is fetched when the browser is idle (`loadEditor`); keep editor imports out of `components/landing/` so that stays true. Landing is laid out for phones first (check 320, 360, 390 and 430px; touch targets at least 44px) and brings its own header and footer via `useBareShell`. The entrance is CSS only (`landing.css`), so the prerendered page plays it from first paint; `--intro-shift` resumes it when React replaces that markup, and its length is mirrored in `LANDING_INTRO_MS`. The looping demos (`HeroDemo`, `ViewsDemo`) only run on screen (`useOnScreen`) and hold a fixed height. Mix `rem` breakpoints only with `rem` (`min-[58.75rem]:`), since Tailwind doesn't order `px` ones against `sm:`/`lg:`.
- **ImportFlow** — the only import screen: paste text or a file, check every event, then name the timeline. `useTextImport` streams events in through `streamParse` (`lib/parseStream.js`); the check step only starts when the stream ends, and nothing reaches the timeline before "Add N events" — never auto-commit parsed events. Text over `PARSE_CHUNK_SIZE` is split on paragraph breaks (`utils/chunkText.js`) and sent as several requests, `PARSE_CHUNK_CONCURRENCY` at a time, up to `MAX_TEXT_LENGTH` (200k, so at most 5 requests against the 10/min burst limit); near-duplicates found by two different chunks are dropped, and Stop or closing aborts the requests. When some chunks fail, the check step offers "Read the missing part" (`retryMissing`), which sends only those and keeps what was ticked. Likely duplicates of existing events start unticked. `utils/sourceText.js` finds dates while typing and the sentence each event came from (hints only, not a parser). It stays mounted while closed and keeps unchecked events. File reading lives in `hooks/useFileImport` (shared with `ImportMenu`). CSV and Markdown exports import back without losing fields; rows whose date can't be read come in flagged. `appendEvents` skips repeats, except with `keepDuplicates` for events someone ticked by hand.
- **MapView** — `usePlaces` looks places up one at a time (`PLACE_SEARCH_GAP_MS`, Nominatim's limit), marks them as they arrive, and keeps "couldn't find" apart from "place search isn't answering"; only real answers are cached.
- **StatsModal** — headline numbers, events-per-period chart (`buildPeriodHistogram`), people/tag bar lists scaled to all events; every row filters the timeline.
- **ReviewPanel** — checks flagged dates one at a time: the source text (`dateRaw`), the flag reason, the dated events either side, and choices from `getReviewChoices` — dates found in the source phrase first (`findDatePhrase`: "summer" → June–August as a range, or just June), then keep, coarser certain precisions, or pick a date. Number keys pick a choice. Skips come back at the end of the session; "Edit full event" hands off to EditEventModal.
- **InsightsPanel** — Claude's gap/missing-event/fix findings with a year strip (gap bands + markers on related events), type filters, per-row dismiss, "Add to timeline" / "Add & edit" for suggested events and "Apply fix" / "Change" for fixes. Takes `onEditEvent`.
- **CommandPalette** — empty state shows recently opened events (`recentEventIds` in uiSlice, filled by `openEventDetail`), view tiles and actions with their shortcuts. Typing searches via `searchTimeline` (selectors.js): years, people (Enter filters), places, and events with the field that matched.
- **ShortcutsModal** — Help & shortcuts: platform-aware keycaps, a "Find a shortcut" filter, a "How dates work" note and "Get started" links. Takes `onImportText`.
- **EventDetailView** — read-only detail with prev/next through `sequence` (TimelinePage passes the filtered+sorted list), ←/→ keys, before/after neighbor cards (`describeGap`), and "Around this time with <person>" (that person's events nearest in time).
- **DuplicatesModal** — each pair side by side as radio cards: the picked one keeps its title, details only one side has are underlined, and an "After merging" line previews the result. `mergeEvents` keeps the target's place and repeat rule and falls back to the source's.
- **GraphView** — "Over time" (`PeopleLanes`: a row per person, a dot per dated event, a line joining everyone who was there; close dots nudge right by at most `DOT_NUDGE_MAX`) and "Connections" (the circular graph).
- **ExportModal** — share-link card (expiry as radio buttons) plus downloads grouped "To read or print" / "To use in other apps". When filters narrow the timeline, a toggle picks all vs. filtered events for every export and the share link.
- **TimelineToolbar / BatchActionBar** — view switching, sort, bulk tag/delete. The batch bar summarizes the selection (`summarizeSelection`) and opens its menus with `T`/`P`/`D` while events are selected. "Add person" suggests names already on the timeline and "Shift dates" previews where the first selected event lands.
- **FilterEmptyState** — when filters match nothing, lists each filter with how many events removing it brings back (`getFilterRelaxations` / `getBiggestBlocker`), plus a year histogram when a date range is set.

**View switches morph**: `setActiveView` / `setVerticalDesign` / `setHorizontalDesign` / `setVerticalCompact` run through `withViewTransition` (`utils/viewTransition.js`), which names on-screen cards (`data-vt-id={event.id}` on every card root, max `VIEW_TRANSITION_MAX_CARDS`) before and after a `flushSync`ed update so each card glides to its new box. New card components need `data-vt-id`.

**Drag to re-date**: in the classic and Panoramic horizontal views (editable only, mouse/pen only), dragging an event sideways moves it via `useRedateDrag` → `moveEventDate(id, months)` (one undo step + Undo toast), snapping to its precision (`snapRedateMonths`), with a `RedateLabel` pill showing where it lands. Esc cancels. Card click handlers check `consumeClick()` in `onClickCapture`.

**11 view variants** — Vertical: classic, Cinematic, Magazine, Narrative. Horizontal: classic (SVG), Panoramic, FilmStrip, Wave. Other: Grid, Map (Leaflet, lazy), Graph (SVG, lazy). The classic vertical view, grouped by year, spells out stretches of `QUIET_YEARS_MIN` or more empty years (`getQuietYears`), in both its plain and virtualized paths. VerticalView and GridView virtualize via `useGroupedVirtualizer`; the horizontal variants cap rendering at `HORIZONTAL_RENDER_CAP` (200) and GraphView at `GRAPH_MAX_PEOPLE` (60, in both modes) with a "showing first N" notice — keep caps when touching these views.

## Commands

```sh
npm run dev          # Vite dev server (port 5173)
npm run build        # Production build → dist/, then scripts/prerender.mjs bakes / and /privacy into static HTML
npm run check:crawl  # after a build: crawls dist/ without JavaScript through vercel.json's routing; CI runs it
npm run lint         # ESLint
npm run test         # Vitest run (npm run test:watch for watch mode)
npm run test:tz      # date tests under 6 timezones (UTC-11 to UTC+14, DST zones); CI runs it
```

### Testing

Tests live in `__tests__/` next to the code: schemas, selectors, eventsSlice/uiSlice/timelinesSlice, utils (constants, dateUtils, dedupeHelpers, exportHelpers, importHelpers, ui), Badge/ErrorBoundary/ScrollToTop/FilterChips/EventFormPickers/ReviewPanel/ImportFlow/TimelineViewRenderer/AnimatedModal, `timelinePolish.test.jsx` (year-heading dates, quiet years, people lanes, stats, duplicates, detail neighbors, sidebar sort, landing import), `views.smoke.test.jsx` (the 5 primary views, all 6 variants, compact/month grouping, and both render caps), React Compiler integration (`src/test/reactCompiler.test.js`), and `api/__tests__/` (parse, analyze, share with mocked Claude/Supabase; rateLimit unmocked). `photosSlice.test.js` covers photos, timeline switches and shared copies on the real store, `tabSync.test.js` the merge between tabs, `eventForms.test.jsx` the add/edit forms.

- API tests use `// @vitest-environment node`.
- View smoke tests mock `useTimelineStore`, leaflet/react-leaflet, and `@/lib/photoSync`, and wrap renders in `TooltipProvider` (EventCard uses Radix Tooltips).
- `src/test/setup.js` mocks `IntersectionObserver`, `ResizeObserver`, `window.matchMedia`.

### Environment variables

| Variable | Required | Purpose |
|----------|----------|---------|
| `ANTHROPIC_API_KEY` | For AI features | Claude API key (server-side) |
| `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` | For sync | Supabase project (server code in `api/share.js` also falls back to non-prefixed `SUPABASE_URL` / `SUPABASE_ANON_KEY`) |
| `SUPABASE_SERVICE_ROLE_KEY` | For sharing | Supabase admin key (server-side); required by `api/share.js` and `api/og.js` — `shared_timelines` has RLS with no policies, so the anon key can't read or insert shares |
| `ALLOWED_ORIGIN` | Optional | CORS. Unset = same-origin (from Host); `*` = public (literal wildcard, never reflects caller Origin); or explicit origin |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Recommended in production | Shared rate-limit counters (`limitRequest` in `api/_rateLimit.js`; `KV_REST_API_URL`/`KV_REST_API_TOKEN` from Vercel's Upstash integration also work). Without them the burst and daily limits are per warm serverless instance, which is weak spend control for the Claude endpoints |
| `PUBLIC_BASE_URL` | Optional | Trusted origin for share canonical/OG/redirect URLs. Falls back to `ALLOWED_ORIGIN` (if not `*`), then request Host — set in production |

## Git

Commits to this repo — including those made by Claude Code — must be attributed to **degen11 <hill.degen@gmail.com>**. Author identity is a per-clone `git config` setting, not something stored in the repo itself, so set it once in each fresh clone/container before committing:

```sh
git config user.name "degen11"
git config user.email "hill.degen@gmail.com"
```

Claude Code sessions on the web get a fresh clone per session — check `git config user.email` and set it if it doesn't already match before making a commit.

## Conventions

### Language & structure
- Pure JavaScript — no TypeScript, no JSDoc type annotations. PascalCase `.jsx` components, camelCase `.js` utils/hooks. `@/` aliases `src/`. `_`-prefixed unused vars are allowed.
- Functional components only. The React Compiler handles memoization — never add manual `memo()`, `useCallback`, or `useMemo` (react-hooks 7's compiler rules flag unoptimizable components, and `src/test/reactCompiler.test.js` fails on any `react-hooks/*` finding).
- All magic numbers (durations, limits, thresholds) live in `constants.js` — but constants used only by `api/` stay local to `api/` (serverless can't import from `src/`, and `api/` must never import browser-side code). `escapeHtml()` likewise: import from `constants.js` in client code; API files keep a local copy.
- MapView and GraphView (and non-classic view variants) load via `lazyChunk()`.

### State & data
- Individual Zustand selectors only: `useTimelineStore((s) => s.field)` — never destructure the store. Derive scalars inside the selector (`s.events.filter(e => e.flagged).length`) so value-equality prevents re-renders. For click-time reads that shouldn't subscribe (e.g. badge filter toggles), use `useTimelineStore.getState()`.
- All event mutations go through `commitEvents()` — never mutate the events array elsewhere.
- Don't modify `photoMap` directly — use `addToPhotoMap`, `deletePhoto`, etc. Photos have a parallel lifecycle in IndexedDB blobs and Supabase Storage; blob URLs are tracked in `photoStore.js` and revoked on app unmount.
- New persistent state goes through the existing `persist()` helper — don't add localStorage keys without considering the localStorage→IndexedDB migration in `dataService.js`.
- IDs: `"evt_"`/`"tl_"` + `crypto.randomUUID().slice(0, 12)`.

### UI primitives & shared helpers
- `src/components/ui/` are thin Radix wrappers (cva + `cn()` from `@/lib/utils`) — no business logic in them. Use them instead of native controls: Radix `Select` (never `<select>`), Radix `Tooltip` + `aria-label` on icon-only buttons (never `title=` for tooltips).
- Typed text never waits for a blur or an "Add" press to count: `LocationInput` reports every keystroke, a typed link is added when focus leaves its row (`normalizeLinkUrl` adds a missing `https://`), and Mod+Enter blurs the field before it submits.
- Reuse, don't redefine: `getEventColor(event)` and `CARD_STYLE` from `constants.js`; `useCardClick` (via `useEventCard`) for variant-view card clicks, which match EventCard: click opens the detail view (`openEventDetail`), and in horizontal select mode click selects and double-click edits; `PeopleInput` for people autocomplete; `useGroupedVirtualizer` for virtualized grouped views; `formatEventForClipboard` (from `utils/exportText.js`) for clipboard text.
- Keep one copy of `@radix-ui/react-dismissable-layer` (the `overrides` entry in `package.json`, checked by `src/test/radixLayers.test.js`): with two, opening a phone drawer from a menu leaves the page dead to taps.
- `AnimatedModal` handles focus (focuses the field marked `data-autofocus`, else the first control, on open; restores trigger focus on close — don't add per-modal focus logic) and takes a `label` prop for the dialog's accessible name — always pass it. Always-mounted modals must gate heavy computation on `open`: `const result = open ? compute(data) : null`.
- Toasts: `get().showToast(message, { duration, actionLabel, onAction, variant })`. `variant` (`'success' | 'error' | 'warning' | 'info'`) routes to typed sonner toasts; omit for neutral. Use `'success'` for confirmations, `'error'` for failures. For undoable actions inside `eventsSlice`, capture `const before = get().events` before the commit and call `showUndoableToast(message, before)` right after it. Its Undo reverts that action only (`revertAction`), keeping later edits, and is a no-op after a timeline switch; never wire a toast to a bare `get().undo()`. Durations from `TOAST_DURATION`.
- `batchAddTag`/`batchRemoveTag` accept a string or array. There are no plural aliases.

### Loading, empty and error states
- Every request has a limit: `fetchWithTimeout` / `withTimeout` (`utils/request.js`, limits in `REQUEST_TIMEOUT_MS`), never a bare `fetch`. Streams use an idle limit instead (`STREAM_IDLE`), and the Supabase client has its own through `lib/supabase.js`.
- Lazy code loads through `lazyChunk` (`utils/lazyChunk.js`), never `React.lazy`: it retries once, and `resetFailedChunks()` (called by `ErrorBoundary`'s "Try again") lets a failed download start over. Wrap it in `<ErrorBoundary what="This view">` so only that part fails.
- A failure that takes over a screen or panel uses `shared/ErrorState` (what happened, what to do, a way to retry); smaller ones are an inline note with "Try again" beside the thing that failed. Keep what's already on screen (old insights, picked events, typed text). Raw error text only goes under "Technical details".
- The retry label is always "Try again". Copy says what happened and what to do next, and tells offline (`isOffline()`), not found, expired and server trouble apart. A dead share link has no retry; a failed load does (`utils/loadShare.js`).
- Waits: show nothing under `BUSY_DELAY_MS`, then a skeleton or busy label, then a "taking longer than usual" note after `SLOW_WAIT_MS` (both via `useDelayed`). Skeletons take the size of what replaces them (`EditorSkeleton`, `SharedSkeleton`).
- Empty is not the landing page: a timeline with no events shows `EmptyTimeline`, and only someone with no timelines at all sees `Landing`.
- `SaveStatus` tells syncing, saved, "Saved offline", "Sync failed" (tap to try again) and "Not saved" (the browser refused to store it, with a backup toast) apart.
- Files that can't be read are counted and reported (`readImages`, `unreadPhotosMessage`), never dropped in silence.

### Interaction & motion
- Keyboard shortcuts via `useHotkeys` only (no manual keydown listeners). Globals: `1–5` views, `N` new event, `/` search, `I` insights, `Shift+/` help, `Mod+Z/Y` undo/redo, `Mod+P` print, `Mod+A` select all, `Esc` deselect/close, `T`/`P`/`D` batch menus (BatchActionBar, only with a selection). react-hotkeys-hook v5 matches on `event.code`, so spell punctuation by code name (`'slash'`, `'shift+slash'`, not `'/'`). New shortcuts go in both `useKeyboardShortcutsTimeline.js` and `ShortcutsModal.jsx`.
- Horizontal views scroll via `useDragScroll`: spread `scrollProps` on the container (includes pointer drag, momentum, keyboard arrow/PageUp/PageDown/Home/End scrolling, `tabIndex`), check `wasDragged()` before handling clicks, toggle `cursor-grab(bing)` with `isDragging`. It captures the pointer only once a press becomes a drag, so buttons inside the container get their clicks; don't capture on press.
- Motion timing from `constants.js`: `MOTION_DURATION`, `EASE_OUT`, and `SPRING.GENTLE` (modals/sidebars) / `SNAPPY` (tabs/toggles) / `BOUNCY` (celebrations) — never hardcode spring configs.
- Scroll-triggered entrances use `useScrollReveal()` + CSS classes (`scroll-reveal-card`, `scroll-reveal-dot`, `connector-revealed`, `.cinematic-spine-revealed`) — not Framer Motion variants. Used by vertical, grid, and horizontal card variants.
- Haptics: `haptic('light'|'medium'|'heavy')` from `utils/haptics.js` — light on selection taps (wired in `useCardClick` and the selection toggles), heavy on destructive actions.
- `TimelinePage`'s load-more anchor uses a ref + `useEffect` on `paginated.length`, not `requestAnimationFrame` — `useTransition` defers the DOM update past the next rAF frame.

### Mobile
- Overlays register through `useModalLayer(open, onClose)`, which gives them a z-index and, on touch devices, a history entry so the back button closes the top one (`utils/modalStack.js`). A new full-screen overlay must use it. Filter changes replace the URL instead of pushing, so they never sit between a sheet and the page.
- An overlay portaled to `<body>` from inside a sheet needs `pointer-events-auto`: an open sheet turns touches off for the rest of the page.
- Touch targets: grow them with `pointer-coarse:` variants, or `tap-pad` (takes taps around a small link without changing its looks; `--tap-pad` / `--tap-pad-x` keep it off its neighbors). Desktop sizes stay as they are.
- `short:` is a phone on its side. `view-frame` (map, graph), `view-scroller` (long virtualized lists) and `editor-page` in `index.css` size views to the room between the header and the tab bar; change them when that chrome changes height.
- Horizontal views scroll natively under a finger; `useDragScroll` only handles mouse and pen.
- Select mode: `selecting` on the grouped views passes `onSelect` to `EventCard`, where a tap anywhere picks the card.
- Fixed popovers go through a clamp like `placeCalendar` so they stay on screen.

### Installed app (PWA)
- Everything phone-only is gated in `utils/platform.js`: `isTouchDevice()`, `isStandalone()`, `isInstalledApp()` (both), `isIOS()`. Desktop, installed or not, must keep behaving like the website.
- `lib/serviceWorker.js` registers the worker (`registerType: 'prompt'`, `injectRegister: false`). Desktop takes a new version silently; touch devices get an "Update" toast, and returning to the app looks for a new version once per `UPDATE_CHECK_MS`.
- `public/sw-extras.js` is imported into the generated worker. It answers the manifest's `share_target` POST on the device and leaves the content in the `shared-in` cache; `lib/launch.js` picks it up. `lib/launch.js` also reads `/?action=add|import|shared` and must stay the first import in `main.jsx`, before the router reads the address.
- `lib/install.js` + `InstallSheet`: "Add to home screen" in the phone drawer. iOS gives the home screen app its own empty storage, so the sheet offers backups.
- Installed phones see `AppWelcome` instead of the landing page; the prerender gate removes the baked-in landing page there.
- Files go out through `saveFile` (`utils/saveFile.js`), never `saveAs`: iOS gets the share sheet. It resolves `'saved' | 'shared' | 'cancelled'`, and exporters return it.
- Going to the app stores: `docs/native-app.md`.

### Styling, a11y, theming
- Visible copy calls the product **Timeliner**: never "Claude", "our AI", "we" or API talk, in errors too. The privacy policy is the one place that names the AI provider.
- No sparkle, wand or star icons anywhere: Insights uses `ScanSearch`.
- Look: a white page (`canvas`) set into a pale blue `frame`, `sky` on the landing hero and import screens, `peach` behind tabs, orange (`highlight`, with `text-ink` on it) for the main action. Every color is a token in `index.css` with a dark value; landing sections use the `tint-*` tokens.
- Dark mode = the `dark` class on `<html>` + Tailwind `dark:` variants. Always apply it via `applyDarkMode(darkMode, { animate })` from `constants.js` — it toggles the class, syncs `<meta name="theme-color">`, and (with `animate: true`) crossfades via the View Transitions API instead of transitioning colors on every element. `App.jsx`'s darkMode effect is the single DOM owner for the main app (store actions only set state). MapView swaps to CARTO dark tiles in dark mode (TileLayer keyed by theme). Full-screen overlays need a `dark:` background variant to avoid white flashes.
- The global `*:focus-visible` ring sits in `@layer base`, so a component's own focus style replaces it. Any `outline-none` needs a visible focus style of its own (ring, border, or `focus-within` on the wrapper).
- Card date, place/people lines and tag swatches in the view variants come from `components/timeline/CardMeta.jsx` (`CARD_DATE_CLASS`, `MetaLine`, `TagSwatches`).
- Flagged dates use the rose `flag` tokens everywhere (`bg-flag-light`, `text-flag`, `border-flag/20`, `text-rose-700/800` for text) — card strip, detail view, form note, review panel and sidebar card.
- Inputs must be `text-base` (16px+) on mobile — smaller sizes trigger iOS Safari auto-zoom. Errored fields get `border-error` + `focus-visible:ring-error/20`.
- Form fields associate labels via `htmlFor`/`id` and errors via `aria-describedby`; async status UI (save indicator, parsing overlay) uses `role="status"`/`aria-live`. Submit buttons use an `isSubmitting` guard against double-submit (reset it in close/reset handlers).
- `--color-text-muted` values are tuned to pass WCAG AA — don't lower them; prefer theme tokens over raw `text-gray-*` for text.
- Tag palette: 16 colors in `constants.js`; built-in tags map to fixed indices 0–6, custom tags cycle 7–15. **Order matters** — reordering shifts every tag's color.
- Mobile: toolbar actions that don't fit go in the `MoreMenu` dropdown (`sm:hidden`) — never hide an action without a mobile path.
- Event dates are calendar dates, not instants (see "How dates work here" atop `dateUtils.js`). Read year/month from the string (`getISOYear`, `getISOMonth`, `parseISOParts`); display through `safeParseForDisplay()` (local noon); never `getUTC*` on a parsed event date, never `new Date(str)` or `new Date(str + 'T12:00:00')`. New date logic gets a case in `dateUtils.tz.test.js`, which `npm run test:tz` runs in six timezones.
- Adding an external origin (tiles, fonts, APIs)? Update the CSP in `vercel.json`. `script-src` has no `'unsafe-inline'`: the only inline script (the prerender gate in `scripts/prerenderGate.mjs`) is allowed by hash, and the build plus `src/test/csp.test.js` fail if it changes without updating the hashes (`node scripts/prerenderGate.mjs` prints them). Don't add other inline scripts.
- Remote-only photos display through `getRemotePhotoUrl` (authenticated download → `blob:` URL). Never use signed or public storage URLs: the storage path starts with the device ID, which is the only sync credential.
- Fonts are self-hosted via Fontsource (imported in `main.jsx`); headings are Barlow Condensed 500 (`font-display`), everything else is Public Sans (`font-sans`). Don't reintroduce Google Fonts links.

### SEO & metadata
- The canonical host is `https://www.timeliner.app` (`SITE_URL` in `constants.js`); the bare domain redirects to it. Don't swap the two: everyone's timelines live in browser storage for the `www` origin.
- Per-route `<head>` tags go through `useDocumentMeta({ title, description, canonical, ogImage, noindex })`; its defaults mirror the static tags in `index.html` — change both together. Pass `noindex: true` for user content and error pages; without a `canonical` of its own such a page carries none.
- `scripts/prerender.mjs` renders `/` and `/privacy` in jsdom after `vite build`. Anything rendered on the landing page's first paint must work without IndexedDB/Supabase, and `TimelinePage`'s `AnimatePresence initial={false}` keeps first-paint content visible (no opacity-0 entrance) — don't remove it.
- The FAQPage JSON-LD in `index.html` must match `LANDING_FAQ` in `components/landing/data.js` (a test compares them). New public routes go in `vercel.json` rewrites, `public/sitemap.xml`, `public/llms.txt` and the prerender `ROUTES`. Keep `llms.txt` true when features change.
- Shared timelines are never indexable: `X-Robots-Tag: noindex` on `/s`, `/share/:id` and `/og/:id`, and `robots.txt` keeps AI training and indexing crawlers off them. Assistants fetching a link for a person (`READER_UA_RE` in `api/share.js`) get the events as plain HTML; link previews get the title only. Names added there go in the `/s` rewrite and the `/share/:id` redirect in `vercel.json` too.
- `public/og-image.png` is generated from `scripts/og-image.html`, and `buildShareImageTree` in `api/og.js` draws shared timelines with the same colors, type and logo in its own layout (change those in both together); bump the `?v=` cache-buster in `index.html`, `useDocumentMeta.js` and `api/og.js` (`FALLBACK_IMAGE`) when it changes.

### API endpoints
- Helpers in `api/` start with an underscore. Vercel deploys any other file there as an endpoint of its own.
- Repeat visits should be answered by the CDN, not a function. Shares and their images set `s-maxage` through `shareCacheControl` (`_cache.js`), which never outlives the share's expiry; missing and expired ones are cached for a day; errors never are. `api/share.js` answers by User-Agent, so it must keep `Vary: Origin, User-Agent`. Browsers opening `/share/:id` are redirected by `vercel.json` without running a function; its `missing` list holds every name in `CRAWLER_UA_RE` and `READER_UA_RE` (a test compares them).
- In `vercel.json`, the last matching `headers` rule wins, so the catch-all comes first.
- Each endpoint is decomposed into focused helpers (validate → build prompt → call API → normalize) with a thin handler. All rate-limit through `await limitRequest(key, opts)` from `_rateLimit.js` (Redis-backed when configured, in-memory otherwise; limits evaluated before counters increment, so rejected requests don't consume budget).
- Distinct errors per failure mode: 400 validation, 429 rate limit (+`Retry-After`), 502 AI service/unparseable AI response, 500 unexpected — never one generic 500.

## Known issues

- `undoStack`/`redoStack` in `eventsSlice.js` are module-scoped. A per-timeline `historyByTimeline` Map isolates them on switch, and the commit lock serializes concurrency. Toast undos don't pop the shared stack blindly: when anything changed after the action they revert just that action's diff (see `makeActionUndo`). Tests cover the queue's re-entrant drain and stale-timeline skip.

## What to avoid

- Destructuring the whole Zustand store; mutating events outside `commitEvents()`; touching `photoMap` directly.
- Changing the `@/` alias.
- Importing browser-side code into `api/` (Vercel serverless).
- Deleting `supabase-migration.sql` — it's the reference DB schema (not auto-run). A new event field needs a column there (plus an idempotent `alter table ... add column if not exists`), in `mapEventToRow`/`mapRowToEvent` in `src/lib/db.js`, and on the live project before the code ships.
- Tightening `looseEventSchema` — coercion of messy AI/import data is intentional.
- Reordering the built-in tag palette indices.
- Setting `_hydrating` to `false` before data is loaded (causes a flash of empty state).
