import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { PhotoPreview } from '@/components/timeline/PhotoPreview'

vi.mock('@/hooks/useResolvedPhotos', () => ({
  useResolvedPhotos: (names) => names.map((name) => ({ name, url: `blob:${name}` })),
}))

const names = ['a.jpg', 'b.jpg', 'c.jpg']

describe('PhotoPreview', () => {
  it('lists every photo by default', () => {
    render(<PhotoPreview filenames={names} onOpenLightbox={() => {}} />)
    expect(screen.getAllByRole('img').map((i) => i.alt)).toEqual(names)
  })

  it('leaves out the cover but still opens the photo at its place in the full set', () => {
    const onOpenLightbox = vi.fn()
    render(<PhotoPreview filenames={names} hideCover onOpenLightbox={onOpenLightbox} />)
    expect(screen.getAllByRole('img').map((i) => i.alt)).toEqual(['b.jpg', 'c.jpg'])
    fireEvent.click(screen.getByAltText('c.jpg'))
    expect(onOpenLightbox).toHaveBeenCalledWith(2)
  })
})
