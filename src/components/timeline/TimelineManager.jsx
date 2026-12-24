import { useState } from 'react'
import { Waypoints, Plus, Pencil, Trash2, Check, X, ChevronsUpDown } from 'lucide-react'
import useTimelineStore from '@/store/useTimelineStore'
import useConfirmAction from '@/hooks/useConfirmAction'
import useScrollReveal from '@/hooks/useScrollReveal'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/Popover'
import { Button } from '@/components/ui/Button'
import { Separator } from '@/components/ui/Separator'
import { Tooltip } from '@/components/ui/Tooltip'
import AnimatedCount from '@/components/shared/AnimatedCount'
import { getYearSpan } from '@/store/selectors'

function TimelineRow({
  tl,
  index,
  dark,
  isActive,
  renaming,
  renameDraft,
  setRenameDraft,
  onRename,
  onCancelRename,
  onStartRename,
  onLoad,
  onDelete,
  deleteConfirm,
  pendingDeleteId,
}) {
  const { ref, revealed } = useScrollReveal()
  const span = getYearSpan(tl.events)
  const spanLabel = span ? ` · ${span.min === span.max ? span.min : `${span.min}–${span.max}`}` : ''

  return (
    <div
      ref={ref}
      className={`scroll-reveal-card ${revealed ? 'revealed' : ''}`}
      style={{ transitionDelay: `${Math.min(index, 6) * 40}ms` }}
    >
      <div
        className={`flex items-center gap-2 min-h-12 pl-2 pr-2 mx-2 rounded-lg group ${
          isActive
            ? dark
              ? 'bg-sidebar-active'
              : 'bg-soft-accent'
            : dark
              ? 'hover:bg-sidebar-hover'
              : 'hover:bg-surface-raised'
        }`}
      >
        {renaming === tl.id ? (
          <div className="flex items-center gap-1 flex-1">
            <input
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
              aria-label="Timeline name"
              onKeyDown={(e) => {
                if (e.key === 'Enter') onRename(tl.id)
                if (e.key === 'Escape') onCancelRename()
              }}
              className={`min-w-0 flex-1 text-base sm:text-sm border rounded-lg px-2 py-0.5 pointer-coarse:h-10 focus:outline-none focus:border-secondary transition-colors ${
                dark
                  ? 'border-sidebar-input-border bg-sidebar-input text-sidebar-text'
                  : 'border-gray-200 bg-canvas'
              }`}
              autoFocus
            />
            <button
              onClick={() => onRename(tl.id)}
              aria-label="Save name"
              className="p-1 pointer-coarse:p-3 text-success cursor-pointer"
            >
              <Check size={12} />
            </button>
            <button
              onClick={onCancelRename}
              aria-label="Cancel renaming"
              className={`p-1 pointer-coarse:p-3 cursor-pointer ${dark ? 'text-sidebar-muted' : 'text-text-muted'}`}
            >
              <X size={12} />
            </button>
          </div>
        ) : (
          <>
            <button
              onClick={onLoad}
              aria-current={isActive || undefined}
              className={`flex min-w-0 flex-1 items-center gap-2 text-left text-sm cursor-pointer ${dark ? 'text-sidebar-text' : isActive ? 'font-semibold text-text-strong' : 'text-text-default'}`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[13px] font-semibold ${isActive ? 'bg-orange-100 text-orange-800 dark:bg-orange-500/15 dark:text-orange-300' : 'bg-soft-accent text-text-default'}`}
                aria-hidden="true"
              >
                {getInitials(tl.name)}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate">{tl.name}</span>
                <span className={`truncate text-xs font-normal ${dark ? 'text-sidebar-muted' : 'text-text-muted'}`}>
                  {tl.events.length === 0 ? 'No events yet' : <><AnimatedCount value={tl.events.length} /> event{tl.events.length !== 1 ? 's' : ''}{spanLabel}</>}
                </span>
              </span>
              {isActive && <Check size={14} className="shrink-0 text-text-strong [@media(hover:hover)]:group-hover:hidden [@media(hover:hover)]:group-focus-within:hidden" aria-hidden="true" />}
            </button>
            <div className="flex items-center gap-0.5 [@media(hover:hover)]:hidden [@media(hover:hover)]:group-hover:flex [@media(hover:hover)]:group-focus-within:flex">
              <Tooltip label="Rename">
                <button
                  onClick={() => onStartRename(tl)}
                  className={`p-1.5 pointer-coarse:p-3 cursor-pointer transition-colors duration-150 ${dark ? 'text-sidebar-muted hover:text-sidebar-text' : 'text-text-muted hover:text-text-default'}`}
                  aria-label={`Rename ${tl.name}`}
                >
                  <Pencil size={14} />
                </button>
              </Tooltip>
              <Tooltip label={deleteConfirm.isArmed && pendingDeleteId === tl.id ? 'Click again to confirm' : 'Delete'}>
                <button
                  onClick={() => onDelete(tl.id)}
                  className={`p-1.5 pointer-coarse:p-3 cursor-pointer transition-colors duration-150 ${deleteConfirm.isArmed && pendingDeleteId === tl.id ? 'text-error' : dark ? 'text-sidebar-muted hover:text-error' : 'text-text-muted hover:text-error'}`}
                  aria-label={deleteConfirm.isArmed && pendingDeleteId === tl.id ? `Click again to confirm deleting ${tl.name}` : `Delete ${tl.name}`}
                >
                  <Trash2 size={14} />
                </button>
              </Tooltip>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

// "Albert Einstein" → "AE", "Projects" → "PR"
function getInitials(name) {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return (words[0][0] + words[1][0]).toUpperCase()
}

/**
 * Timeline switcher. Renders its own card trigger (sidebar) unless `children`
 * is passed, in which case that element becomes the trigger (mobile header).
 */
export default function TimelineManager({ dark = false, children }) {
  const [isOpen, setIsOpen] = useState(false)
  const [renaming, setRenaming] = useState(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [newName, setNewName] = useState('')
  const [showNewInput, setShowNewInput] = useState(false)
  const [pendingDeleteId, setPendingDeleteId] = useState(null)

  const timelines = useTimelineStore((s) => s.timelines)
  const activeTimelineId = useTimelineStore((s) => s.activeTimelineId)
  const events = useTimelineStore((s) => s.events)
  const saveCurrentAsTimeline = useTimelineStore((s) => s.saveCurrentAsTimeline)
  const loadTimeline = useTimelineStore((s) => s.loadTimeline)
  const deleteTimeline = useTimelineStore((s) => s.deleteTimeline)
  const createNewTimeline = useTimelineStore((s) => s.createNewTimeline)
  const updateTimelineName = useTimelineStore((s) => s.updateTimelineName)
  const showToast = useTimelineStore((s) => s.showToast)

  const deleteConfirm = useConfirmAction(() => {
    if (pendingDeleteId) {
      deleteTimeline(pendingDeleteId)
      setPendingDeleteId(null)
    }
  })

  const handleSaveCurrent = () => {
    const name = `Timeline ${timelines.length + 1}`
    saveCurrentAsTimeline(name)
    showToast('Timeline saved')
  }

  const handleCreateNew = () => {
    if (!newName.trim()) return
    createNewTimeline(newName.trim())
    setNewName('')
    setShowNewInput(false)
    showToast('New timeline created')
  }

  const handleRename = (id) => {
    if (!renameDraft.trim()) return
    updateTimelineName(id, renameDraft.trim())
    setRenaming(null)
  }

  const handleDelete = (id) => {
    if (deleteConfirm.isArmed && pendingDeleteId === id) {
      deleteConfirm.confirm()
    } else {
      setPendingDeleteId(id)
      deleteConfirm.arm()
    }
  }

  const handleOpenChange = (open) => {
    setIsOpen(open)
    if (!open) {
      setShowNewInput(false)
      setRenaming(null)
      deleteConfirm.reset()
      setPendingDeleteId(null)
    }
  }

  const activeName = timelines.find((t) => t.id === activeTimelineId)?.name
  const yearSpan = getYearSpan(events)

  return (
    <Popover open={isOpen} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        {children ?? (
          <button
            className="flex items-center gap-2.5 w-full rounded-[13px] border border-gray-200 bg-surface px-3 py-2.5 text-left transition-colors duration-150 cursor-pointer hover:border-gray-300 dark:bg-sidebar-surface dark:hover:bg-sidebar-hover"
            aria-label={`Switch timeline (current: ${activeName || 'none'})`}
          >
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#ffe0c5] font-display text-[19px] font-semibold text-orange-900 dark:bg-orange-500/15 dark:text-orange-300"
              aria-hidden="true"
            >
              {activeName ? getInitials(activeName) : <Waypoints size={16} />}
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-semibold text-text-strong">
                {activeName || (events.length > 0 ? 'Untitled timeline' : 'No timeline open')}
              </span>
              <span className="truncate text-xs text-text-muted">
                <AnimatedCount value={events.length} /> event{events.length !== 1 ? 's' : ''}
                {yearSpan && (
                  <> · {yearSpan.min === yearSpan.max ? yearSpan.min : `${yearSpan.min}–${yearSpan.max}`}</>
                )}
              </span>
            </span>
            <ChevronsUpDown size={14} className="shrink-0 text-text-muted" aria-hidden="true" />
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className={`w-[304px] max-w-[calc(100vw-1rem)] p-0 ${
          dark ? 'border-sidebar-input-border bg-sidebar-surface' : ''
        }`}
      >
        <div className="px-2 pt-2">
          <div
            className={`text-xs font-semibold px-2 py-1 ${
              dark ? 'text-sidebar-heading' : 'text-text-default'
            }`}
          >
            Timelines
          </div>
        </div>

        <div className="max-h-60 overflow-y-auto app-scroll space-y-0.5 pt-0.5 pb-1.5">
          {timelines.length === 0 && (
            <p className={`px-3 py-2 text-xs ${dark ? 'text-sidebar-muted' : 'text-text-muted'}`}>
              No saved timelines yet
            </p>
          )}

          {timelines.map((tl, i) => (
            <TimelineRow
              key={tl.id}
              // The open timeline's own entry is only refreshed on a switch
              tl={tl.id === activeTimelineId ? { ...tl, events } : tl}
              index={i}
              dark={dark}
              isActive={tl.id === activeTimelineId}
              renaming={renaming}
              renameDraft={renameDraft}
              setRenameDraft={setRenameDraft}
              onRename={handleRename}
              onCancelRename={() => setRenaming(null)}
              onStartRename={(t) => {
                setRenaming(t.id)
                setRenameDraft(t.name)
              }}
              onLoad={() => {
                loadTimeline(tl.id)
                setIsOpen(false)
              }}
              onDelete={handleDelete}
              deleteConfirm={deleteConfirm}
              pendingDeleteId={pendingDeleteId}
            />
          ))}
        </div>

        <Separator className={dark ? 'bg-sidebar-border' : ''} />

        <div className="p-2 space-y-1">
          {events.length > 0 && !activeTimelineId && (
            <button
              onClick={handleSaveCurrent}
              className={`flex w-full items-center gap-2 px-2 py-1.5 pointer-coarse:py-3 text-sm rounded-lg transition-colors duration-150 cursor-pointer ${
                dark
                  ? 'text-sidebar-text hover:bg-sidebar-hover'
                  : 'text-text-default hover:bg-surface-raised'
              }`}
            >
              <Waypoints size={14} className={dark ? 'text-sidebar-muted' : 'text-text-muted'} />
              Save current as project
            </button>
          )}

          {showNewInput ? (
            <div className="flex items-center gap-1.5">
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreateNew()
                  if (e.key === 'Escape') setShowNewInput(false)
                }}
                placeholder="Timeline name…"
                aria-label="Timeline name"
                className={`min-w-0 flex-1 h-9 text-base sm:text-sm border rounded-lg px-2.5 focus:outline-none focus:border-secondary transition-colors ${
                  dark
                    ? 'border-sidebar-input-border bg-sidebar-input text-sidebar-text placeholder:text-sidebar-muted'
                    : 'border-gray-200 bg-canvas'
                }`}
                autoFocus
              />
              <Button size="sm" onClick={handleCreateNew} className="sm:h-9">Create</Button>
            </div>
          ) : (
            <button
              onClick={() => setShowNewInput(true)}
              className={`flex w-full items-center gap-2 px-2 py-1.5 pointer-coarse:py-3 text-sm text-secondary rounded-lg transition-colors duration-150 cursor-pointer ${
                dark ? 'hover:bg-sidebar-hover' : 'hover:bg-soft-accent'
              }`}
            >
              <Plus size={14} />
              New timeline
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
