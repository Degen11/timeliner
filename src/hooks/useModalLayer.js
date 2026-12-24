import { useEffect, useEffectEvent, useState } from 'react'
import { pushModal, popModal } from '@/utils/modalStack'

/**
 * Registers an open overlay with the modal stack and returns its z-index.
 * While open, the phone's back button calls `onClose`.
 */
export default function useModalLayer(open, onClose) {
  const [zIndex, setZIndex] = useState(null)
  const close = useEffectEvent(() => onClose())

  useEffect(() => {
    if (!open) return
    const entry = pushModal(() => close())
    // eslint-disable-next-line react-hooks/set-state-in-effect -- zIndex is assigned by the external modal stack when the overlay opens
    setZIndex(entry.zIndex)
    return () => {
      popModal(entry.id)
      setZIndex(null)
    }
  }, [open])

  return zIndex
}
