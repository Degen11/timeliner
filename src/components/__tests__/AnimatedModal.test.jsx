import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import AnimatedModal from '../shared/AnimatedModal'

describe('AnimatedModal focus on open', () => {
  it('starts in the field marked data-autofocus, not on the close button', () => {
    const { getByLabelText } = render(
      <AnimatedModal open onClose={() => {}} label="New event">
        <button type="button">Close</button>
        <input aria-label="Title" data-autofocus />
      </AnimatedModal>
    )
    expect(getByLabelText('Title')).toHaveFocus()
  })

  it('falls back to the first control', () => {
    const { getByText } = render(
      <AnimatedModal open onClose={() => {}} label="Stats">
        <button type="button">Close</button>
        <button type="button">Other</button>
      </AnimatedModal>
    )
    expect(getByText('Close')).toHaveFocus()
  })
})
