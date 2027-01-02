import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { formatEventDate } from '@/utils/dateUtils'
import { LIGHTBOX_SWIPE_PX, LIGHTBOX_SWIPE_VELOCITY } from '@/utils/constants'
import useModalLayer from '@/hooks/useModalLayer'

export default function PhotoLightbox({ photos, initialIndex = 0, currentIndex, onIndexChange, onClose, event }) {
  const index = currentIndex ?? initialIndex
  const total = photos.length
  const hasMultiple = total > 1
  // Slide direction (-1 / 0 / 1) drives the framer-motion enter/exit animation,
  // so it has to be render-visible state rather than a ref.
  const [direction, setDirection] = useState(0)
  const zIndex = useModalLayer(true, onClose) ?? 1100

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
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
      if (e.key === 'ArrowRight' && hasMultiple) {
        setDirection(1)
        onIndexChange((index + 1) % total)
      }
      if (e.key === 'ArrowLeft' && hasMultiple) {
        setDirection(-1)
        onIndexChange((index - 1 + total) % total)
      }
    }
    // Capture on window runs before any other listener, so Escape closes the photo
    // and never reaches the modal, drawer or selection behind it
    window.addEventListener('keydown', handleKey, true)
    return () => window.removeEventListener('keydown', handleKey, true)
  }, [onClose, index, total, hasMultiple, onIndexChange])

  // Touch: swipe sideways for the next photo, down to close
  const handleDragEnd = (_e, { offset, velocity }) => {
    const far = (axis) =>
      Math.abs(offset[axis]) > LIGHTBOX_SWIPE_PX || Math.abs(velocity[axis]) > LIGHTBOX_SWIPE_VELOCITY
    if (Math.abs(offset.y) > Math.abs(offset.x)) {
      if (offset.y > 0 && far('y')) onClose()
    } else if (far('x')) {
      if (offset.x < 0) goNext()
      else goPrev()
    }
  }

  const current = photos[index]
  if (!current) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={event?.title || current.name || 'Photo'}
      // An open sheet turns touches off for the rest of the page; this sits on top
      className="pointer-events-auto fixed inset-0 flex touch-none items-center justify-center"
      style={{ zIndex }}
      // React events bubble through the portal to the card that opened this, and a
      // click there opens the event's details
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Backdrop — click to close */}
      <div className="absolute inset-0 bg-black/90" onClick={onClose} />

      {/* Close button */}
      <button
        onClick={onClose}
        className="absolute top-[max(1rem,env(safe-area-inset-top))] right-4 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-white/80 hover:text-white hover:bg-black/70 transition-colors cursor-pointer"
        aria-label="Close"
      >
        <X size={20} />
      </button>

      {/* Counter */}
      {hasMultiple && (
        <div className="absolute top-[max(1.4rem,calc(env(safe-area-inset-top)+0.4rem))] left-1/2 -translate-x-1/2 z-10 rounded-full bg-black/50 px-3 py-1 text-sm text-white/80">
          {index + 1} / {total}
        </div>
      )}

      {/* Prev button */}
      {hasMultiple && (
        <button
          onClick={goPrev}
          className="absolute left-2 sm:left-4 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-white/80 hover:text-white hover:bg-black/70 transition-colors cursor-pointer"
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
          className={`relative z-[5] ${event ? 'max-h-[calc(100dvh-11rem)] -translate-y-3' : 'max-h-[85dvh]'} max-w-[90vw] rounded-lg object-contain shadow-2xl`}
          draggable={false}
          drag={hasMultiple ? true : 'y'}
          dragDirectionLock
          dragSnapToOrigin
          dragElastic={0.7}
          onDragEnd={handleDragEnd}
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
          className="absolute right-2 sm:right-4 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-white/80 hover:text-white hover:bg-black/70 transition-colors cursor-pointer"
          aria-label="Next photo"
        >
          <ChevronRight size={24} />
        </button>
      )}

      {/* Caption: the event when there is one, else the filename */}
      {event ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-10 px-6 text-center text-white">
          <p className="truncate font-display text-[22px] font-medium leading-snug">{event.title}</p>
          <p className="text-[13px] text-white/75">
            {[formatEventDate(event), event.location].filter(Boolean).join(' · ')}
          </p>
        </div>
      ) : current.name && (
        <div className="absolute bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-10 rounded-full bg-black/50 px-3 py-1 text-xs text-white/60 max-w-xs truncate" title={current.name}>
          {current.name}
        </div>
      )}
    </div>
  )
}
