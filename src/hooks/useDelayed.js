import { useEffect, useState } from 'react'

/** True once `active` has been true for `ms` without a break. A new `resetKey` starts the wait over. */
export default function useDelayed(active, ms, resetKey) {
  const [passed, setPassed] = useState(false)
  useEffect(() => {
    if (!active) return
    const timer = setTimeout(() => setPassed(true), ms)
    return () => {
      clearTimeout(timer)
      setPassed(false)
    }
  }, [active, ms, resetKey])
  return active && passed
}
