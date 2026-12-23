import { render, screen, fireEvent } from '@testing-library/react'
import { createPortal } from 'react-dom'
import useDragScroll from '../useDragScroll'

function Scroller({ onOpen }) {
  const { containerRef, scrollProps, wasDragged } = useDragScroll()
  return (
    <div ref={containerRef} {...scrollProps}>
      <button>Edit</button>
      <a onPointerDown={(e) => e.stopPropagation()} onClick={() => { if (!wasDragged()) onOpen() }}>Event</a>
      {createPortal(<span>Menu item</span>, document.body)}
    </div>
  )
}

function setup(onOpen) {
  render(<Scroller onOpen={onOpen} />)
  const region = screen.getByRole('region')
  region.setPointerCapture = vi.fn()
  region.releasePointerCapture = vi.fn()
  return { region, button: screen.getByRole('button') }
}

describe('useDragScroll', () => {
  // A captured pointer sends its click to the container, so buttons inside
  // (the horizontal view's popup card) would never hear it
  it('leaves a plain press on a button alone', () => {
    const { region, button } = setup()
    fireEvent.pointerDown(button, { pointerId: 1, clientX: 100, buttons: 1 })
    fireEvent.pointerMove(button, { pointerId: 1, clientX: 102, buttons: 1 })
    fireEvent.pointerUp(button, { pointerId: 1, clientX: 102 })
    expect(region.setPointerCapture).not.toHaveBeenCalled()
  })

  it('captures the pointer once and scrolls when the press becomes a drag', () => {
    const { region, button } = setup()
    fireEvent.pointerDown(button, { pointerId: 1, clientX: 100, buttons: 1 })
    fireEvent.pointerMove(region, { pointerId: 1, clientX: 60, buttons: 1 })
    fireEvent.pointerMove(region, { pointerId: 1, clientX: 40, buttons: 1 })
    expect(region.setPointerCapture).toHaveBeenCalledExactlyOnceWith(1)
    expect(region.scrollLeft).toBe(60)
  })

  it('stops when the button was let go outside the container', () => {
    const { region } = setup()
    fireEvent.pointerDown(region, { pointerId: 1, clientX: 100, buttons: 1 })
    fireEvent.pointerMove(region, { pointerId: 1, clientX: 20, buttons: 0 })
    expect(region.scrollLeft).toBe(0)
  })

  it('forgets a finished drag when an event that stops the press is clicked', () => {
    const onOpen = vi.fn()
    const { region } = setup(onOpen)
    fireEvent.pointerDown(region, { pointerId: 1, clientX: 100, buttons: 1 })
    fireEvent.pointerMove(region, { pointerId: 1, clientX: 40, buttons: 1 })
    fireEvent.pointerUp(region, { pointerId: 1, clientX: 40 })
    fireEvent.pointerDown(screen.getByText('Event'), { pointerId: 1, clientX: 50, buttons: 1 })
    fireEvent.click(screen.getByText('Event'))
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  // A menu on a card is outside the container on the page but inside it in React
  it('ignores presses in a menu rendered outside the container', () => {
    const { region } = setup()
    fireEvent.pointerDown(screen.getByText('Menu item'), { pointerId: 1, clientX: 100, buttons: 1 })
    fireEvent.pointerMove(region, { pointerId: 1, clientX: 20, buttons: 1 })
    expect(region.scrollLeft).toBe(0)
  })
})
