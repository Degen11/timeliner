import { useState, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X, Link2, Unlink, ImagePlus, Trash2, RefreshCw, Search, Upload } from 'lucide-react'
import useTimelineStore from '@/store/useTimelineStore'
import { Button } from '@/components/ui/Button'
import AnimatedModal from '@/components/shared/AnimatedModal'
import PhotoLightbox from '@/components/shared/PhotoLightbox'
import { formatEventDate } from '@/utils/dateUtils'
import { haptic } from '@/utils/haptics'
import { readImages, unreadPhotosMessage } from '@/utils/readImages'
import { pluralize } from '@/utils/ui'

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'unlinked', label: 'Not linked' },
  { key: 'linked', label: 'Linked' },
]

export default function PhotoLibrary({ open, onClose }) {
  const photoMap = useTimelineStore((s) => s.photoMap)
  const photoOrder = useTimelineStore((s) => s.photoOrder)
  const events = useTimelineStore((s) => s.events)
  const attachPhotoToEvent = useTimelineStore((s) => s.attachPhotoToEvent)
  const detachPhotoFromEvent = useTimelineStore((s) => s.detachPhotoFromEvent)
  const deletePhoto = useTimelineStore((s) => s.deletePhoto)
  const addToPhotoMap = useTimelineStore((s) => s.addToPhotoMap)
  const reorderPhotos = useTimelineStore((s) => s.reorderPhotos)
  const showToast = useTimelineStore((s) => s.showToast)

  const uploadProgress = useTimelineStore((s) => s.photoUploadProgress)
  const setUploadProgress = useTimelineStore((s) => s.setPhotoUploadProgress)

  const [lightboxIndex, setLightboxIndex] = useState(null)
  const [assigningPhoto, setAssigningPhoto] = useState(null)
  const [activeTab, setActiveTab] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [isDragging, setIsDragging] = useState(false)
  const [dragName, setDragName] = useState(null)
  const [overName, setOverName] = useState(null)
  const uploadRef = useRef(null)
  const dragCounter = useRef(0)

  // ─── Upload handler ─────────────────────────────────────
  const processFiles = async (files) => {
    const all = Array.from(files)
    const images = all.filter((f) => f.type.startsWith('image/'))
    if (images.length === 0) {
      if (all.length > 0) showToast('Only image files work here.', { variant: 'error' })
      return
    }
    const { entries, failed } = await readImages(images, setUploadProgress)
    setUploadProgress(null)
    const added = Object.keys(entries).length
    if (added > 0) {
      addToPhotoMap(entries)
      haptic('light')
      showToast(`Added ${pluralize(added, 'photo')}`, { variant: 'success' })
    }
    if (failed > 0) showToast(unreadPhotosMessage(failed), { variant: 'error' })
  }

  const handleUpload = (e) => {
    processFiles(e.target.files)
    e.target.value = ''
  }

  // ─── Drag-and-drop (only respond to external file drags) ─
  const isFileDrag = (e) => e.dataTransfer.types.includes('Files')

  const handleDragEnter = (e) => {
    if (!isFileDrag(e)) return
    e.preventDefault()
    dragCounter.current++
    setIsDragging(true)
  }

  const handleDragLeave = (e) => {
    if (!isFileDrag(e)) return
    e.preventDefault()
    dragCounter.current--
    if (dragCounter.current === 0) setIsDragging(false)
  }

  const handleDragOver = (e) => {
    if (!isFileDrag(e)) return
    e.preventDefault()
  }

  const handleDrop = (e) => {
    if (!isFileDrag(e)) return
    e.preventDefault()
    dragCounter.current = 0
    setIsDragging(false)
    if (e.dataTransfer.files?.length) {
      processFiles(e.dataTransfer.files)
    }
  }

  // ─── Internal drag-to-reorder ───────────────────────────
  const handlePhotoDragStart = (e, photoName) => {
    setDragName(photoName)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', '')
  }

  const handlePhotoDragOver = (e, photoName) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    if (overName !== photoName) setOverName(photoName)
  }

  const handlePhotoDrop = (e, photoName) => {
    e.preventDefault()
    if (dragName && dragName !== photoName) {
      reorderPhotos(dragName, photoName)
      haptic('light')
    }
    setDragName(null)
    setOverName(null)
  }

  const handlePhotoDragEnd = () => {
    setDragName(null)
    setOverName(null)
  }

  // ─── Photo data ─────────────────────────────────────────
  const ordered = [...photoOrder]
  const mapKeys = Object.keys(photoMap)
  for (const key of mapKeys) {
    if (!ordered.includes(key)) ordered.push(key)
  }
  const allPhotos = ordered.filter((name) => name in photoMap).map((name) => ({ name, url: photoMap[name] }))

  const getAttachedEvents = (filename) => events.filter((e) => e.photos?.includes(filename))

  const unlinkedArr = []
  const linkedArr = []
  for (const p of allPhotos) {
    if (getAttachedEvents(p.name).length === 0) unlinkedArr.push(p)
    else linkedArr.push(p)
  }
  const unlinked = unlinkedArr
  const linked = linkedArr

  // ─── Filtered + tabbed photos ───────────────────────────
  const displayPhotos = (() => {
    let photos
    if (activeTab === 'unlinked') photos = unlinked
    else if (activeTab === 'linked') photos = linked
    else photos = allPhotos

    if (!searchQuery.trim()) return photos

    const q = searchQuery.toLowerCase()
    return photos.filter((p) => {
      if (p.name.toLowerCase().includes(q)) return true
      const evts = getAttachedEvents(p.name)
      return evts.some((e) => e.title.toLowerCase().includes(q) || (e.dateStart || '').includes(q))
    })
  })()

  const tabCounts = {
    all: allPhotos.length,
    unlinked: unlinked.length,
    linked: linked.length,
  }

  // ─── Actions ────────────────────────────────────────────
  const handleDeletePhoto = (filename) => {
    deletePhoto(filename)
    showToast('Photo deleted')
  }

  const handleDetachAll = (filename) => {
    const evts = events.filter((e) => e.photos?.includes(filename))
    evts.forEach((e) => detachPhotoFromEvent(filename, e.id))
    showToast('Photo unlinked')
  }

  const handleRelink = (filename) => {
    const evts = events.filter((e) => e.photos?.includes(filename))
    evts.forEach((e) => detachPhotoFromEvent(filename, e.id))
    setAssigningPhoto(filename)
  }

  return (
    <AnimatedModal
      label="Photo library"
      open={open}
      onClose={onClose}
      className="bg-white sm:rounded-2xl shadow-2xl w-full max-w-4xl sm:mx-4 max-h-[92dvh] sm:max-h-[85vh] flex flex-col overflow-hidden modal-surface"
    >
      {/* ─── Header ─── */}
      <div className={`shrink-0 px-5 sm:px-6 pt-5 ${allPhotos.length ? 'border-b border-gray-200' : ''}`}>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-display text-3xl font-medium text-text-strong">Photo library</h2>
            <p className="text-[13px] text-text-default mt-1">
              {uploadProgress
                ? `Processing ${uploadProgress.loaded} of ${uploadProgress.total} photo${uploadProgress.total !== 1 ? 's' : ''}…`
                : <>
                    {allPhotos.length ? `${allPhotos.length} photo${allPhotos.length !== 1 ? 's' : ''}` : 'No photos yet'}
                    {unlinked.length > 0 && (
                      <span> · {unlinked.length} not linked to an event</span>
                    )}
                  </>
              }
            </p>
            {uploadProgress && (
              <div className="mt-1.5 h-1 w-40 rounded-full bg-gray-200 overflow-hidden">
                <div
                  className="h-full bg-secondary rounded-full transition-all duration-300 ease-out"
                  style={{ width: `${Math.round((uploadProgress.loaded / uploadProgress.total) * 100)}%` }}
                />
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <input ref={uploadRef} type="file" multiple accept="image/*" className="hidden" aria-label="Choose photos" onChange={handleUpload} />
            {allPhotos.length > 0 && (
              <Button onClick={() => uploadRef.current?.click()}><ImagePlus size={15} />Upload</Button>
            )}
            <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close" className="-mr-2"><X size={16} /></Button>
          </div>
        </div>

        {/* ─── Tabs + Search row ─── */}
        <div className={allPhotos.length ? 'flex flex-col-reverse sm:flex-row sm:items-end sm:justify-between gap-1 sm:gap-4' : 'hidden'}>
          <div className="flex gap-0.5 max-sm:-mx-3">
            {TABS.map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`-mb-px px-3 pb-3 pt-2.5 sm:pb-2.5 sm:pt-2 text-sm font-medium transition-colors cursor-pointer ${
                  activeTab === tab.key
                    ? 'text-text-strong border-b-2 border-text-strong'
                    : 'text-text-default hover:text-text-strong border-b-2 border-transparent'
                }`}
              >
                {tab.label}
                <span
                  className="ml-1.5 text-xs text-text-muted"
                >
                  {tabCounts[tab.key]}
                </span>
              </button>
            ))}
          </div>

          {allPhotos.length > 0 && (
            <div className="relative mb-2.5">
              <Search
                size={14}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search photos…"
                className="w-full sm:w-48 rounded-[9px] border border-transparent bg-soft-accent dark:bg-surface-raised py-2.5 sm:py-1.5 pl-8 pr-3 text-base sm:text-sm text-text-strong placeholder:text-text-muted focus:border-secondary focus:ring-2 focus:ring-secondary/10 focus:outline-none transition-all"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute inset-y-0 right-0 flex w-10 sm:w-7 items-center justify-center text-gray-400 hover:text-gray-600 cursor-pointer"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ─── Body ─── */}
      <div
        className={`flex-1 overflow-y-auto px-5 sm:px-6 pb-6 relative ${allPhotos.length ? 'pt-6' : ''}`}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        {/* Drag overlay */}
        {isDragging && (
          <div className="absolute inset-0 z-10 bg-secondary/5 border-2 border-dashed border-secondary rounded-xl flex items-center justify-center pointer-events-none">
            <div className="text-center">
              <Upload size={32} className="mx-auto text-secondary mb-2" />
              <p className="text-sm font-medium text-secondary">Drop photos here</p>
            </div>
          </div>
        )}

        {allPhotos.length === 0 ? (
          /* ─── Empty state ─── */
          <div className="flex flex-col items-center rounded-xl border border-dashed border-gray-300 bg-surface-raised px-6 py-12 text-center">
            <span className="mb-4 flex size-11 items-center justify-center rounded-[10px] bg-orange-100 text-orange-800 dark:bg-orange-500/15 dark:text-orange-300">
              <ImagePlus size={20} aria-hidden="true" />
            </span>
            <p className="text-[15px] font-semibold text-text-strong">Drop photos here</p>
            <p className="mb-5 mt-1 text-sm text-text-muted">Then link each one to an event on your timeline.</p>
            <Button onClick={() => uploadRef.current?.click()}><ImagePlus size={15} />Choose photos</Button>
          </div>
        ) : displayPhotos.length === 0 ? (
          /* ─── No results state ─── */
          <div className="flex flex-col items-center justify-center py-16">
            <Search size={32} className="text-gray-300 mb-3" />
            <p className="text-sm text-gray-500">No photos match your search</p>
            <button
              onClick={() => {
                setSearchQuery('')
                setActiveTab('all')
              }}
              className="text-sm text-secondary hover:underline mt-2 cursor-pointer"
            >
              Clear filters
            </button>
          </div>
        ) : (
          /* ─── Photo grid ─── */
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {displayPhotos.map((photo) => {
              const evts = getAttachedEvents(photo.name)
              const isLinked = evts.length > 0
              const linkedLabel = isLinked
                ? evts
                    .map((e) => {
                      const date = formatEventDate(e)
                      return date ? `${e.title} · ${date}` : e.title
                    })
                    .join(', ')
                : 'Not linked yet'

              return (
                <PhotoTile
                  key={photo.name}
                  photo={photo}
                  isLinked={isLinked}
                  linkedLabel={linkedLabel}
                  linkedTitles={evts.map((e) => e.title).join(', ')}
                  isDragTarget={overName === photo.name && dragName !== photo.name}
                  isDragging={dragName === photo.name}
                  onDragStart={(e) => handlePhotoDragStart(e, photo.name)}
                  onDragOver={(e) => handlePhotoDragOver(e, photo.name)}
                  onDrop={(e) => handlePhotoDrop(e, photo.name)}
                  onDragEnd={handlePhotoDragEnd}
                  onView={() => setLightboxIndex(allPhotos.findIndex((p) => p.name === photo.name))}
                  onAssign={!isLinked ? () => setAssigningPhoto(photo.name) : undefined}
                  onRelink={isLinked ? () => handleRelink(photo.name) : undefined}
                  onDetach={isLinked ? () => handleDetachAll(photo.name) : undefined}
                  onDelete={() => handleDeletePhoto(photo.name)}
                />
              )
            })}
          </div>
        )}
      </div>

      {/* ─── Assign dropdown ─── */}
      {assigningPhoto && (
        <AssignDropdown
          events={events}
          onAttach={(eventId) => {
            attachPhotoToEvent(assigningPhoto, eventId)
            setAssigningPhoto(null)
            showToast('Photo linked')
          }}
          onClose={() => setAssigningPhoto(null)}
        />
      )}

      {/* ─── Lightbox ─── */}
      {lightboxIndex !== null &&
        allPhotos.length > 0 &&
        createPortal(
          <PhotoLightbox
            photos={allPhotos}
            currentIndex={lightboxIndex}
            onIndexChange={setLightboxIndex}
            onClose={() => setLightboxIndex(null)}
          />,
          document.body
        )}
    </AnimatedModal>
  )
}

// ─── Photo tile with hover action bar ────────────────────

function PhotoTile({
  photo,
  isLinked,
  linkedLabel,
  linkedTitles,
  isDragTarget,
  isDragging,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  onView,
  onAssign,
  onRelink,
  onDetach,
  onDelete,
}) {
  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      className={`group relative rounded-xl overflow-hidden border transition-all bg-white ${
        isDragging
          ? 'opacity-40 scale-95 border-gray-300'
          : isDragTarget
            ? 'border-secondary ring-2 ring-secondary/30 scale-[1.02]'
            : 'border-gray-200 hover:bg-gray-50'
      } cursor-grab active:cursor-grabbing`}
    >
      {/* Thumbnail */}
      <button
        onClick={onView}
        className="w-full aspect-square overflow-hidden cursor-pointer bg-gray-50"
      >
        <img
          src={photo.url}
          alt={photo.name}
          draggable={false}
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />
      </button>

      {/* Info bar */}
      <div className="px-3 py-2.5">
        <p className="text-[13px] text-text-strong font-medium truncate" title={photo.name}>
          {photo.name}
        </p>
        <p
          className={`mt-0.5 flex items-center gap-1.5 text-xs ${isLinked ? 'text-text-default' : 'text-text-muted'}`}
          title={linkedLabel}
        >
          {isLinked && <Link2 size={12} className="shrink-0 text-text-muted" aria-hidden="true" />}
          <span className="truncate">{linkedTitles || linkedLabel}</span>
        </p>
      </div>

      {/* Action bar — always visible on touch devices, hover-reveal on desktop */}
      <div className="[@media(hover:hover)]:absolute bottom-0 left-0 right-0 [@media(hover:hover)]:translate-y-full [@media(hover:hover)]:group-hover:translate-y-0 transition-transform duration-200 bg-white/95 backdrop-blur-sm border-t border-gray-100">
        <div className="flex">
          {onAssign && (
            <ActionButton
              icon={<Link2 size={12} />}
              label="Link"
              onClick={onAssign}
              className="text-secondary hover:bg-secondary/10"
            />
          )}
          {onRelink && (
            <ActionButton
              icon={<RefreshCw size={12} />}
              label="Relink"
              onClick={onRelink}
              className="text-secondary hover:bg-secondary/10"
            />
          )}
          {onDetach && (
            <ActionButton
              icon={<Unlink size={12} />}
              label="Unlink"
              onClick={onDetach}
              className="text-amber-600 hover:bg-amber-50"
            />
          )}
          <ActionButton
            icon={<Trash2 size={12} />}
            label="Delete"
            onClick={onDelete}
            className="text-error hover:bg-error/10"
          />
        </div>
      </div>
    </div>
  )
}

function ActionButton({ icon, label, onClick, className = '' }) {
  return (
    <button
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
      className={`pointer-coarse:min-h-11 flex-1 flex items-center justify-center gap-1 py-2.5 sm:py-2 text-[11px] font-medium transition-colors cursor-pointer active:opacity-70 ${className}`}
      title={label}
    >
      {icon}
      <span>{label}</span>
    </button>
  )
}

// ─── Assign-to-event dropdown (bottom sheet style) ───────

function AssignDropdown({ events, onAttach, onClose }) {
  const [search, setSearch] = useState('')

  const filtered = search.trim()
    ? events.filter(
        (e) =>
          e.title.toLowerCase().includes(search.toLowerCase()) ||
          (e.dateStart || '').includes(search)
      )
    : events

  return (
    <div className="absolute inset-0 z-20 flex items-end rounded-2xl overflow-hidden">
      <div className="absolute inset-0 bg-black/20" onClick={onClose} />
      <div className="relative w-full bg-white rounded-t-xl border-t border-gray-200 shadow-lg p-5 max-h-[50%] flex flex-col">
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-sm font-semibold text-gray-900">Link to event</h4>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-gray-400 hover:text-gray-700 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
        {events.length > 5 && (
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search events..."
            className="w-full rounded-lg border border-gray-200 px-3 py-1.5 text-base sm:text-sm mb-2 focus:outline-none focus:ring-2 focus:ring-secondary/20 focus:border-secondary"
            autoFocus
          />
        )}
        <div className="space-y-0.5 overflow-y-auto flex-1 min-h-0">
          {filtered.length === 0 && (
            <p className="text-xs text-gray-400 text-center py-4">No matching events</p>
          )}
          {filtered.map((event) => (
            <button
              key={event.id}
              onClick={() => onAttach(event.id)}
              className="w-full text-left rounded-lg px-3 py-2 hover:bg-soft-accent hover:text-secondary transition-colors cursor-pointer"
            >
              <span className="text-sm text-gray-700 block truncate">{event.title}</span>
              {event.dateStart && (
                <span className="text-[11px] text-gray-400 block">{formatEventDate(event)}</span>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
