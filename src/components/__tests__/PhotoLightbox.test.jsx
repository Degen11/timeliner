import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { createPortal } from 'react-dom'
import EventCard from '@/components/timeline/EventCard'
import AnimatedModal from '@/components/shared/AnimatedModal'
import PhotoLightbox from '@/components/shared/PhotoLightbox'
import { TooltipProvider } from '@/components/ui/Tooltip'
import useIsMobile from '@/hooks/useIsMobile'
import useTimelineStore from '@/store/useTimelineStore'

vi.mock('@/lib/photoSync', () => ({ getRemotePhotoUrl: vi.fn(() => Promise.resolve(null)) }))
vi.mock('@/hooks/useIsMobile', () => ({ default: vi.fn(() => false) }))
vi.mock('@/hooks/useResolvedPhotos', () => ({
  useResolvedPhotos: (names) => (names || []).map((name) => ({ name, url: `blob:${name}` })),
}))

const event = {
  id: 'evt_1', title: 'Moon landing', description: null, dateStart: '1969', dateEnd: null, dateRaw: null,
  datePrecision: 'year', flagged: false, flagReason: null, people: [], location: null, tags: [],
  photos: ['a.jpg', 'b.jpg'], recurrence: null, attachments: [],
}

// The lightbox is a portal inside the card, and React clicks bubble through
// portals: without a stop at its root they also opened the card's detail view
describe('lightbox opened from an event card', () => {
  const openEventDetail = vi.fn()

  beforeEach(() => {
    openEventDetail.mockClear()
    useTimelineStore.setState({ openEventDetail })
    render(<TooltipProvider><EventCard event={event} /></TooltipProvider>)
    fireEvent.click(screen.getByRole('button', { name: 'View photo' }))
  })

  const lightbox = () => screen.getByRole('dialog', { name: 'Moon landing' })

  it('keeps a click on the photo to itself', () => {
    fireEvent.click(within(lightbox()).getByRole('img'))
    expect(openEventDetail).not.toHaveBeenCalled()
    expect(lightbox()).toBeInTheDocument()
  })

  it('steps through photos without opening the event', () => {
    fireEvent.click(within(lightbox()).getByRole('button', { name: 'Next photo' }))
    expect(within(lightbox()).getByText('2 / 2')).toBeInTheDocument()
    expect(openEventDetail).not.toHaveBeenCalled()
  })

  it.each([
    ['Close button', () => within(lightbox()).getByRole('button', { name: 'Close' })],
    ['backdrop', () => lightbox().firstChild],
  ])('closes from the %s without opening the event', (_name, target) => {
    fireEvent.click(target())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(openEventDetail).not.toHaveBeenCalled()
  })

  it('still opens the event from the card itself', () => {
    fireEvent.click(within(lightbox()).getByRole('button', { name: 'Close' }))
    openEventDetail.mockClear()
    fireEvent.click(screen.getByText('Moon landing'))
    expect(openEventDetail).toHaveBeenCalledWith(event)
  })
})

// Desktop modals listen for Escape on window, phone drawers on document
describe.each([['desktop modal', false], ['phone drawer', true]])('Escape in a lightbox over a %s', (_name, mobile) => {
  const onCloseModal = vi.fn()
  const onClosePhoto = vi.fn()

  function Nested({ photoOpen }) {
    return (
      <AnimatedModal open onClose={onCloseModal} label="Details">
        <button type="button">Edit</button>
        {photoOpen && createPortal(
          <PhotoLightbox photos={[{ name: 'a.jpg', url: 'blob:a' }]} onIndexChange={() => {}} onClose={onClosePhoto} />,
          document.body
        )}
      </AnimatedModal>
    )
  }

  beforeEach(() => {
    onCloseModal.mockClear()
    onClosePhoto.mockClear()
    useIsMobile.mockReturnValue(mobile)
  })

  it('closes only the photo, then the view behind it', () => {
    const { rerender } = render(<Nested photoOpen />)
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(onClosePhoto).toHaveBeenCalledTimes(1)
    expect(onCloseModal).not.toHaveBeenCalled()

    rerender(<Nested photoOpen={false} />)
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(onClosePhoto).toHaveBeenCalledTimes(1)
    expect(onCloseModal).toHaveBeenCalledTimes(1)
  })
})
