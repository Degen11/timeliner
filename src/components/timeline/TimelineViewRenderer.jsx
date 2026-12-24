import { Suspense } from 'react'
import { VIEWS } from '@/utils/constants'
import VerticalView from './VerticalView'
import HorizontalView from './HorizontalView'
import GridView from './GridView'
import ErrorBoundary from '@/components/shared/ErrorBoundary'
import ViewSkeleton from '@/components/shared/ViewSkeleton'
import { lazyChunk } from '@/utils/lazyChunk'

const VerticalCinematic = lazyChunk(() => import('./VerticalCinematic'))
const VerticalMagazine = lazyChunk(() => import('./VerticalMagazine'))
const VerticalNarrative = lazyChunk(() => import('./VerticalNarrative'))
const HorizontalPanoramic = lazyChunk(() => import('./HorizontalPanoramic'))
const HorizontalFilmStrip = lazyChunk(() => import('./HorizontalFilmStrip'))
const HorizontalWave = lazyChunk(() => import('./HorizontalWave'))
const MapView = lazyChunk(() => import('./MapView'))
const GraphView = lazyChunk(() => import('./GraphView'))

function TimelineViewRenderer({
  activeView,
  verticalDesign,
  horizontalDesign,
  events,
  groupZoom,
  verticalCompact,
  selectedEventIds,
  onToggleSelect,
  // Touch select mode: a tap on a card picks it instead of opening it
  selecting = false,
  onEditEvent,
  searchQuery = '',
  // false for read-only pages (the shared-link view): no editing or selection
  editable = true,
}) {
  const boundaryKey = `${activeView}-${verticalDesign}-${horizontalDesign}`
  let view = null

  if (activeView === VIEWS.VERTICAL) {
    switch (verticalDesign) {
      case 'cinematic':
        view = (
          <Suspense fallback={<ViewSkeleton view={VIEWS.VERTICAL} />}>
            <VerticalCinematic events={events} editable={editable} groupZoom={groupZoom} onEditEvent={onEditEvent} />
          </Suspense>
        )
        break
      case 'magazine':
        view = (
          <Suspense fallback={<ViewSkeleton view={VIEWS.VERTICAL} />}>
            <VerticalMagazine events={events} editable={editable} groupZoom={groupZoom} onEditEvent={onEditEvent} />
          </Suspense>
        )
        break
      case 'narrative':
        view = (
          <Suspense fallback={<ViewSkeleton view={VIEWS.VERTICAL} />}>
            <VerticalNarrative events={events} editable={editable} groupZoom={groupZoom} onEditEvent={onEditEvent} />
          </Suspense>
        )
        break
      default:
        view = (
          <VerticalView
            events={events}
            editable={editable}
            compact={verticalCompact}
            groupZoom={groupZoom}
            selectedEventIds={selectedEventIds}
            onToggleSelect={onToggleSelect}
            selecting={selecting}
            onEditEvent={onEditEvent}
            searchQuery={searchQuery}
          />
        )
    }
  } else if (activeView === VIEWS.HORIZONTAL) {
    switch (horizontalDesign) {
      case 'panoramic':
        view = (
          <Suspense fallback={<ViewSkeleton view={VIEWS.HORIZONTAL} />}>
            <HorizontalPanoramic events={events} editable={editable} onEditEvent={onEditEvent} />
          </Suspense>
        )
        break
      case 'filmstrip':
        view = (
          <Suspense fallback={<ViewSkeleton view={VIEWS.HORIZONTAL} />}>
            <HorizontalFilmStrip events={events} editable={editable} onEditEvent={onEditEvent} />
          </Suspense>
        )
        break
      case 'wave':
        view = (
          <Suspense fallback={<ViewSkeleton view={VIEWS.HORIZONTAL} />}>
            <HorizontalWave events={events} editable={editable} onEditEvent={onEditEvent} />
          </Suspense>
        )
        break
      default:
        view = <HorizontalView events={events} editable={editable} onEditEvent={onEditEvent} />
    }
  } else if (activeView === VIEWS.GRID) {
    view = (
      <GridView
        events={events}
        editable={editable}
        groupZoom={groupZoom}
        selectedEventIds={selectedEventIds}
        onToggleSelect={onToggleSelect}
        selecting={selecting}
        onEditEvent={onEditEvent}
        searchQuery={searchQuery}
      />
    )
  } else if (activeView === VIEWS.MAP) {
    view = (
      <Suspense fallback={<ViewSkeleton view={VIEWS.MAP} />}>
        <MapView events={events} />
      </Suspense>
    )
  } else if (activeView === VIEWS.GRAPH) {
    view = (
      <Suspense fallback={<ViewSkeleton view={VIEWS.GRAPH} />}>
        <GraphView events={events} editable={editable} onEditEvent={onEditEvent} />
      </Suspense>
    )
  }

  return <ErrorBoundary key={boundaryKey} what="This view">{view}</ErrorBoundary>
}

export default TimelineViewRenderer
