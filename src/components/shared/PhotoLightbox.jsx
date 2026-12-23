import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { formatEventDate } from '@/utils/dateUtils'
import { pushModal, popModal } from '@/utils/modalStack'

export default function PhotoLightbox({ photos, initialIndex = 0, currentIndex, onIndexChange, onClose, event }) {
  const index = currentIndex ?? initialIndex
  const total = photos.length
  const hasMultiple = total > 1
  const layerRef = useRef(null)
  const [zIndex, setZIndex] = useState(1100)
  // Slide direction (-1 / 0 / 1) drives the framer-motion enter/exit animation,
  // so it has to be render-visible state rather than a ref.
  const [direction, setDirection] = useState(0)

  // Register with modal stack on mount; the assigned zIndex is only known after
  // the side-effecting push(), so it must be stored in state from the effect.
  useEffect(() => {
    const entry = pushModal()
    layerRef.current = entry
    // eslint-disable-next-line react-hooks/set-state-in-effect -- zIndex is assigned by the external modal stack on mount
    setZIndex(entry.zIndex)
    return () => {
      popModal(entry.id)
      layerRef.current = null
    }
  }, [])

  const goNext = () => {
    if (hasMultiple) {
      setDirection(1)
      onIndexChange((index + 1) % total)
    }
  }

  const goPrev = () => {
    if (hasMultiple) {
      setDirection(-1)
      onIndexChange((index - 1 + total) % total)
    }
  }

  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight' && hasMultiple) {
        setDirection(1)
        onIndexChange((index + 1) % total)
      }
      if (e.key === 'ArrowLeft' && hasMultiple) {
        setDirection(-1)
        onIndexChange((index - 1 + total) % total)
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose, index, total, hasMultiple, onIndexChange])

  const current = photos[index]
  if (!current) return null

  return (
    <div
      className="fixed inset-0 flex items-center justify-center"
      style={{ zIndex }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Backdrop — click to close */}
      <div className="absolute inset-0 bg-black/90" onClick={onClose} />

      {/* Close button */}
      <button
        onClick={onClose}
        className="absolute top-4 right-4 z-10 rounded-full bg-black/50 p-2 text-white/80 hover:text-white hover:bg-black/70 transition-colors cursor-pointer"
        aria-label="Close"
      >
        <X size={20} />
      </button>

      {/* Counter */}
      {hasMultiple && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-10 rounded-full bg-black/50 px-3 py-1 text-sm text-white/80">
          {index + 1} / {total}
        </div>
      )}

      {/* Prev button */}
      {hasMultiple && (
        <button
          onClick={goPrev}
          className="absolute left-4 z-10 rounded-full bg-black/50 p-2 text-white/80 hover:text-white hover:bg-black/70 transition-colors cursor-pointer"
          aria-label="Previous photo"
        >
          <ChevronLeft size={24} />
        </button>
      )}

      {/* Image */}
      <AnimatePresence mode="popLayout" initial={false} custom={direction}>
        <motion.img
          key={index}
          src={current.url}
          alt={current.name || `Photo ${index + 1}`}
          className={`relative z-[5] ${event ? 'max-h-[calc(100vh-11rem)] -translate-y-3' : 'max-h-[85vh]'} max-w-[90vw] rounded-lg object-contain shadow-2xl`}
          custom={direction}
          initial={(d) => ({ opacity: 0, x: d * 50, scale: 0.95 })}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          exit={(d) => ({ opacity: 0, x: d * -50, scale: 0.95 })}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        />
      </AnimatePresence>

      {/* Next button */}
      {hasMultiple && (
        <button
          onClick={goNext}
          className="absolute right-4 z-10 rounded-full bg-black/50 p-2 text-white/80 hover:text-white hover:bg-black/70 transition-colors cursor-pointer"
          aria-label="Next photo"
        >
          <ChevronRight size={24} />
        </button>
      )}

      {/* Caption: the event when there is one, else the filename */}
      {event ? (
        <div className="absolute inset-x-0 bottom-5 z-10 px-6 text-center text-white">
          <p className="truncate font-display text-[22px] font-medium leading-snug">{event.title}</p>
          <p className="text-[13px] text-white/75">
            {[formatEventDate(event), event.location].filter(Boolean).join(' · ')}
          </p>
        </div>
      ) : current.name && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 rounded-full bg-black/50 px-3 py-1 text-xs text-white/60 max-w-xs truncate" title={current.name}>
          {current.name}
        </div>
      )}
    </div>
  )
}
