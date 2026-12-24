import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import useTimelineStore from '@/store/useTimelineStore'
import { useToolbar, useHideFooter, useSidebar, useMobileTab } from '@/components/layout/shellContexts'
import Sidebar from '@/components/layout/Sidebar'
import ToolbarContent from '@/components/timeline/TimelineToolbar'
import { SidebarSkeleton, ToolbarSkeleton } from '@/components/timeline/EditorSkeleton'

// Module-level map to store scroll positions per timeline (session-only)
const scrollPositions = new Map()

/**
 * Manages shell integration (sidebar, toolbar, footer, scroll position, mobile tabs)
 * for TimelinePage. Extracted to keep the page component focused on rendering.
 *
 * @param {Object} opts
 * @param {boolean} opts.timelineActive
 * @param {boolean} opts.booting - a saved timeline is on its way: hold its place
 * @param {number} opts.photoCount
 * @param {string} opts.timelineName
 * @param {Function} opts.onRenameTimeline
 * @param {Function} opts.setShowImport
 * @param {Function} opts.setAddEventOpen
 * @param {Function} opts.setPhotoLibOpen
 * @param {Function} opts.setShowShortcuts
 * @returns {{ drawerOpen, setDrawerOpen, SidebarDrawerEl }}
 */
export default function useTimelineShell({
  timelineActive,
  booting,
  photoCount,
  timelineName,
  onRenameTimeline,
  setShowImport,
  setAddEventOpen,
  setPhotoLibOpen,
  setShowShortcuts,
}) {
  const activeTimelineId = useTimelineStore((s) => s.activeTimelineId)
  const setInsightsPanelOpen = useTimelineStore((s) => s.setInsightsPanelOpen)
  const [drawerOpen, setDrawerOpen] = useState(false)

  // Mobile bottom tab navigation
  const mobileTabCtx = useMobileTab()
  useEffect(() => {
    if (!mobileTabCtx) return
    const { mobileTab, setMobileTab } = mobileTabCtx
    if (!timelineActive) return

    if (mobileTab === 'add') {
      setAddEventOpen(true)
      setMobileTab('timeline')
    } else if (mobileTab === 'import') {
      setShowImport('paste')
      setMobileTab('timeline')
    } else if (mobileTab === 'photos') {
      setPhotoLibOpen(true)
      setMobileTab('timeline')
    } else if (mobileTab === 'more') {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- opens the drawer in response to a mobile bottom-tab command, then clears the command
      setDrawerOpen(true)
      setMobileTab('timeline')
    }
  }, [mobileTabCtx, timelineActive, setAddEventOpen, setShowImport, setPhotoLibOpen])

  // Footer visibility
  const setHideFooter = useHideFooter()
  // Layout effects throughout, so the page never paints a frame without its
  // sidebar and toolbar and then jumps
  useLayoutEffect(() => {
    setHideFooter?.(timelineActive || booting)
    return () => setHideFooter?.(false)
  }, [timelineActive, booting, setHideFooter])

  // Sidebar content
  const setSidebar = useSidebar()
  useLayoutEffect(() => {
    if (!setSidebar) return
    if (timelineActive) {
      setSidebar(
        <Sidebar
          photoCount={photoCount}
          onPhotoLibOpen={() => setPhotoLibOpen(true)}
          onShowShortcuts={() => setShowShortcuts(true)}
        />
      )
    } else {
      setSidebar(booting ? <SidebarSkeleton /> : null)
    }
    return () => setSidebar?.(null)
  }, [timelineActive, booting, photoCount, setSidebar, setPhotoLibOpen, setShowShortcuts])

  // Toolbar content — stable ref for rename callback to avoid effect churn
  const onRenameRef = useRef(onRenameTimeline)
  useEffect(() => {
    onRenameRef.current = onRenameTimeline
  })

  const setToolbar = useToolbar()
  useLayoutEffect(() => {
    if (!setToolbar) return
    if (timelineActive) {
      setToolbar(
        <ToolbarContent
          setAddEventOpen={setAddEventOpen}
          setShowImport={setShowImport}
          setPhotoLibOpen={setPhotoLibOpen}
          setDrawerOpen={setDrawerOpen}
          timelineName={timelineName}
          onRenameTimeline={(name) => onRenameRef.current(name)}
          photoCount={photoCount}
          onOpenInsights={() => setInsightsPanelOpen(true)}
        />
      )
    } else {
      setToolbar(booting ? <ToolbarSkeleton /> : null)
    }
    return () => setToolbar?.(null)
  }, [
    timelineActive,
    booting,
    timelineName,
    photoCount,
    setToolbar,
    setInsightsPanelOpen,
    setAddEventOpen,
    setShowImport,
    setPhotoLibOpen,
  ])

  // Scroll to top on initial load
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  // Save/restore scroll position when switching timelines
  const prevTimelineId = useRef(activeTimelineId)
  useEffect(() => {
    if (prevTimelineId.current && prevTimelineId.current !== activeTimelineId) {
      scrollPositions.set(prevTimelineId.current, window.scrollY)
    }
    prevTimelineId.current = activeTimelineId
    const saved = scrollPositions.get(activeTimelineId)
    if (saved != null) {
      requestAnimationFrame(() => window.scrollTo(0, saved))
    } else {
      window.scrollTo(0, 0)
    }
  }, [activeTimelineId])

  return { drawerOpen, setDrawerOpen }
}
