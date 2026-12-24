import { useLayoutEffect } from 'react'
import { useHideFooter, useSidebar, useToolbar } from '@/components/layout/shellContexts'
import Logo, { LogoIcon } from '@/components/layout/Logo'
import ViewSkeleton from '@/components/shared/ViewSkeleton'
import useTimelineStore from '@/store/useTimelineStore'
import { EXPECTS_TIMELINE } from '@/lib/dataService'

/** The sidebar's own width and logo, so the page doesn't move when it arrives. */
export function SidebarSkeleton() {
  const collapsed = useTimelineStore((s) => s.sidebarCollapsed)
  return (
    <aside
      aria-hidden="true"
      className="sticky top-0 z-40 hidden h-screen shrink-0 flex-col gap-6 bg-frame px-3 py-3.5 lg:flex"
      style={{ width: collapsed ? 64 : 280 }}
    >
      {collapsed ? <LogoIcon size={22} /> : <Logo size="sm" />}
      {!collapsed && (
        <div className="skeleton-late flex flex-col gap-3">
          <div className="skeleton h-4 w-24" />
          <div className="skeleton h-9 w-full rounded-lg" />
          <div className="skeleton mt-3 h-4 w-16" />
          <div className="skeleton h-24 w-full rounded-lg" />
        </div>
      )}
    </aside>
  )
}

/** As tall as the real toolbar: two rows on phones, one above that. */
export function ToolbarSkeleton() {
  return (
    <div className="flex h-[116px] flex-1 items-center sm:h-[72px]" aria-hidden="true">
      <div className="skeleton-late flex-1 space-y-2">
        <div className="skeleton h-6 w-44 max-w-[60%]" />
        <div className="skeleton h-3 w-28" />
      </div>
    </div>
  )
}

/** The timeline's cards while they load. Only shows once the wait gets noticeable. */
export function TimelineSkeleton() {
  const activeView = useTimelineStore((s) => s.activeView)
  return (
    <div role="status" className="skeleton-late py-2">
      <span className="sr-only">Opening your timeline…</span>
      <ViewSkeleton view={activeView} />
    </div>
  )
}

/** Stands in for the whole editor while its code is on the way. */
export default function EditorSkeleton() {
  const setHideFooter = useHideFooter()
  const setSidebar = useSidebar()
  const setToolbar = useToolbar()
  // Before paint, or the page would show its no-timeline layout for a frame
  useLayoutEffect(() => {
    if (!EXPECTS_TIMELINE) return
    setHideFooter?.(true)
    setSidebar?.(<SidebarSkeleton />)
    setToolbar?.(<ToolbarSkeleton />)
    return () => {
      setHideFooter?.(false)
      setSidebar?.(null)
      setToolbar?.(null)
    }
  }, [setHideFooter, setSidebar, setToolbar])

  return (
    <div className="min-h-[calc(100dvh-3.5rem)] px-3 py-4 sm:px-6">
      <TimelineSkeleton />
    </div>
  )
}
