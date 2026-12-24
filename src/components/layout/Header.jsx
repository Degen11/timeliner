import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { CloudOff, Check, Loader2 } from 'lucide-react'
import Logo, { LogoIcon } from './Logo'
import useTimelineStore from '@/store/useTimelineStore'
import { TOAST_DURATION } from '@/utils/constants'
import { Tooltip } from '@/components/ui/Tooltip'

// Lightweight scroll listener — re-renders only on crossing the threshold
const SCROLL_THRESHOLD = 8
let _isScrolled = false
const _listeners = new Set()
if (typeof window !== 'undefined') {
  let ticking = false
  window.addEventListener('scroll', () => {
    if (ticking) return
    ticking = true
    requestAnimationFrame(() => {
      const next = window.scrollY > SCROLL_THRESHOLD
      if (next !== _isScrolled) {
        _isScrolled = next
        _listeners.forEach((fn) => fn())
      }
      ticking = false
    })
  }, { passive: true })
}

function useIsScrolled() {
  return useSyncExternalStore(
    (cb) => { _listeners.add(cb); return () => _listeners.delete(cb) },
    () => _isScrolled,
    () => false,
  )
}

const STATUS_CONFIG = {
  idle: null,
  pending: { icon: Loader2, label: 'Saving\u2026', tooltip: 'Saving your changes\u2026', className: 'text-text-muted animate-spin' },
  syncing: { icon: Loader2, label: 'Saving\u2026', tooltip: 'Syncing to cloud\u2026', className: 'text-text-muted animate-spin' },
  saved: { icon: Check, label: 'Saved', tooltip: 'All changes saved', className: 'text-success' },
  error: { icon: CloudOff, label: 'Sync failed', tooltip: 'Cloud sync failed \u2014 your data is safe locally', className: 'text-error' },
}

export function SaveStatus() {
  const saveStatus = useTimelineStore((s) => s.saveStatus)
  const prevStatus = useRef(saveStatus)
  const [pulse, setPulse] = useState(false)
  const [visible, setVisible] = useState(saveStatus !== 'idle')

  useEffect(() => {
    const wasSyncing = prevStatus.current === 'syncing' || prevStatus.current === 'pending'
    prevStatus.current = saveStatus

    if (saveStatus === 'saved' && wasSyncing) {
      setPulse(true)
      setVisible(true)
      const pulseTimer = setTimeout(() => setPulse(false), 600)
      const fadeTimer = setTimeout(() => setVisible(false), TOAST_DURATION.DEFAULT)
      return () => {
        clearTimeout(pulseTimer)
        clearTimeout(fadeTimer)
      }
    } else if (saveStatus !== 'idle' && saveStatus !== 'saved') {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- transient pulse/visibility animation driven by external save-status transitions and timers
      setVisible(true)
      setPulse(false)
    }
  }, [saveStatus])

  const config = STATUS_CONFIG[saveStatus]
  if (!config) return null

  const Icon = config.icon
  return (
    <Tooltip label={config.tooltip} side="bottom" delayDuration={300}>
      <div
        role="status"
        aria-live="polite"
        className={`flex items-center gap-1.5 text-[11px] font-medium shrink-0 transition-opacity duration-500 cursor-default ${
          visible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <Icon
          size={12}
          className={`${config.className} ${pulse ? 'animate-[save-pulse_0.6s_ease-in-out]' : ''}`}
        />
        <span
          className={`text-text-muted ${pulse ? 'text-success transition-colors duration-300' : 'transition-colors duration-300'}`}
        >
          {config.label}
        </span>
      </div>
    </Tooltip>
  )
}

// `inPage`: on desktop the bar is the rounded top of the white page, with a
// strip of the frame showing above it; on phones it stays on the frame
function Header({ toolbarContent, inPage = false, tall = false }) {
  const isScrolled = useIsScrolled()

  return (
    <header
      className="sticky top-0 z-30 header-surface safe-area-top"
      style={{ backgroundColor: 'var(--color-header-bg)' }}
    >
      <div
        className={clsx(
          'flex min-h-14 items-center gap-3 border-b px-4 transition-colors duration-300',
          isScrolled ? 'border-gray-200' : 'border-transparent',
          tall && 'max-sm:min-h-[7.25rem] sm:min-h-[4.5rem] short:min-h-14',
          inPage && 'lg:mt-3 lg:rounded-t-[22px] lg:bg-canvas lg:px-6'
        )}
      >
        {/* With a toolbar, phones get the compact logo inside the toolbar's own first row */}
        <Link
          to="/"
          className={`tap-pad no-underline text-text-strong rounded-lg shrink-0 ${toolbarContent ? 'hidden sm:inline-flex' : ''} ${inPage ? 'lg:hidden' : ''}`}
          aria-label="Home"
        >
          {/* Tablets need the room for the timeline's name */}
          {toolbarContent ? <LogoIcon size={28} /> : <Logo size="sm" />}
        </Link>
        {!toolbarContent && (
          <span className="text-xs text-text-muted hidden sm:inline">
            Paste text. Get a timeline.
          </span>
        )}
        {toolbarContent && <div className="flex-1 min-w-0 flex items-center">{toolbarContent}</div>}
      </div>
    </header>
  )
}

export default Header
