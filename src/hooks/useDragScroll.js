import { useRef, useState, useEffect } from 'react'
import { haptic } from '@/utils/haptics'

const MOMENTUM_FRICTION = 0.95
const MOMENTUM_MIN_VELOCITY = 0.5
const KEYBOARD_SCROLL_STEP = 120
const EDGE_EPSILON = 2

/**
 * Hook that provides drag-to-scroll behavior for a scrollable container.
 * Mouse and pen only: a finger scrolls the container natively, which stays
 * smooth while the page is busy. Returns props to
 * spread on the scroll container and a `wasDragged()` check to distinguish
 * clicks from drags. Applies momentum/inertia on release for fluid feel.
 *
 * @param {Object} [options]
 * @param {(e: PointerEvent) => boolean} [options.shouldIgnore] — return true to skip drag (e.g. when clicking a card)
 * @returns {{ containerRef, scrollProps, wasDragged }}
 */
export default function useDragScroll({ shouldIgnore } = {}) {
  const containerRef = useRef(null)
  const dragState = useRef({ active: false, startX: 0, scrollLeft: 0, moved: false })
  const velocityState = useRef({ lastX: 0, lastTime: 0, velocity: 0 })
  const momentumRaf = useRef(null)
  const atEdgeRef = useRef(false)
  const [isDragging, setIsDragging] = useState(false)

  // Fires a light tap the moment the container reaches either scroll edge —
  // covers drag, momentum, keyboard, and native wheel/trackpad scrolling in
  // one place since it's driven by the actual scroll position, not the input.
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    let raf = null
    const checkEdge = () => {
      raf = null
      const atEdge =
        el.scrollLeft <= EDGE_EPSILON ||
        el.scrollLeft >= el.scrollWidth - el.clientWidth - EDGE_EPSILON
      if (atEdge && !atEdgeRef.current) haptic('light')
      atEdgeRef.current = atEdge
    }
    const onScroll = () => {
      if (raf) return
      raf = requestAnimationFrame(checkEdge)
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      el.removeEventListener('scroll', onScroll)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [])

  const stopMomentum = () => {
    if (momentumRaf.current) {
      cancelAnimationFrame(momentumRaf.current)
      momentumRaf.current = null
    }
  }

  // Every new press forgets the last drag. In the capture phase, because events
  // on the timeline keep their presses from reaching onPointerDown.
  const onPointerDownCapture = () => {
    dragState.current.active = false
    dragState.current.moved = false
  }

  const onPointerDown = (e) => {
    if (e.pointerType === 'touch' || shouldIgnore?.(e)) return
    const el = containerRef.current
    // React also passes on presses from menus rendered outside the container
    if (!el?.contains(e.target)) return
    stopMomentum()
    dragState.current = {
      active: true,
      startX: e.clientX,
      scrollLeft: el.scrollLeft,
      moved: false,
    }
    velocityState.current = { lastX: e.clientX, lastTime: performance.now(), velocity: 0 }
    setIsDragging(true)
  }

  const onPointerMove = (e) => {
    const state = dragState.current
    if (!state.active) return
    const el = containerRef.current
    if (!el) return
    // Let go outside the container before the press became a drag
    if (e.buttons === 0) {
      state.active = false
      setIsDragging(false)
      return
    }
    e.preventDefault()
    const walk = e.clientX - state.startX
    if (!state.moved && Math.abs(walk) > 4) {
      state.moved = true
      // Only now, not on press: a captured pointer sends its click to the
      // container, so buttons on a card inside it would never get theirs
      el.setPointerCapture(e.pointerId)
    }
    el.scrollLeft = state.scrollLeft - walk

    // Track velocity from recent movement
    const now = performance.now()
    const dt = now - velocityState.current.lastTime
    if (dt > 0) {
      velocityState.current.velocity = (velocityState.current.lastX - e.clientX) / dt
      velocityState.current.lastX = e.clientX
      velocityState.current.lastTime = now
    }
  }

  const applyMomentum = () => {
    const el = containerRef.current
    if (!el) return
    const v = velocityState.current
    if (Math.abs(v.velocity) < MOMENTUM_MIN_VELOCITY) {
      velocityState.current.velocity = 0
      return
    }

    const tick = () => {
      v.velocity *= MOMENTUM_FRICTION
      if (Math.abs(v.velocity) < MOMENTUM_MIN_VELOCITY) {
        momentumRaf.current = null
        return
      }
      el.scrollLeft += v.velocity
      momentumRaf.current = requestAnimationFrame(tick)
    }
    // Scale velocity from px/ms to px/frame (~16ms)
    v.velocity *= 16
    momentumRaf.current = requestAnimationFrame(tick)
  }

  const onPointerUp = (e) => {
    if (!dragState.current.active) return
    dragState.current.active = false
    if (dragState.current.moved) containerRef.current?.releasePointerCapture(e.pointerId)
    setIsDragging(false)
    applyMomentum()
  }

  // Cancel any in-flight momentum animation if the component unmounts mid-inertia.
  useEffect(() => () => {
    if (momentumRaf.current) cancelAnimationFrame(momentumRaf.current)
  }, [])

  const wasDragged = () => dragState.current.moved

  // Keyboard alternative to drag — arrow keys / Home / End scroll the container
  const onKeyDown = (e) => {
    // Only act on the container itself so keys inside child inputs/buttons still work
    if (e.target !== containerRef.current) return
    const el = containerRef.current
    if (!el) return
    const jumps = {
      ArrowLeft: -KEYBOARD_SCROLL_STEP,
      ArrowRight: KEYBOARD_SCROLL_STEP,
      PageUp: -el.clientWidth,
      PageDown: el.clientWidth,
    }
    if (e.key in jumps) {
      e.preventDefault()
      el.scrollBy({ left: jumps[e.key], behavior: 'smooth' })
    } else if (e.key === 'Home') {
      e.preventDefault()
      el.scrollTo({ left: 0, behavior: 'smooth' })
    } else if (e.key === 'End') {
      e.preventDefault()
      el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' })
    }
  }

  const scrollProps = {
    onPointerDownCapture,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel: onPointerUp,
    onKeyDown,
    tabIndex: 0,
    role: 'region',
    'aria-label': 'Scrollable timeline — use arrow keys to scroll',
  }

  return { containerRef, scrollProps, wasDragged, isDragging }
}
