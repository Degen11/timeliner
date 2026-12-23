import { useEffect, useState } from 'react'

/**
 * True while the element is on screen and the tab is visible. Looping demos
 * use it to stop when nobody can see them.
 */
export default function useOnScreen(ref) {
  const [onScreen, setOnScreen] = useState(false)
  useEffect(() => {
    let near = false
    const update = () => setOnScreen(near && !document.hidden)
    const observer = new IntersectionObserver(
      ([entry]) => {
        near = entry.isIntersecting
        update()
      },
      // A strip of it is enough: on a small phone a tall demo only peeks in
      { rootMargin: '-60px 0px' }
    )
    observer.observe(ref.current)
    document.addEventListener('visibilitychange', update)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', update)
    }
  }, [ref])
  return onScreen
}
