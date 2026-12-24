import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Suspense } from 'react'
import { lazyChunk } from '@/utils/lazyChunk'
import ErrorBoundary from '../shared/ErrorBoundary'

function ThrowingChild({ shouldThrow = true }) {
  if (shouldThrow) throw new Error('Test error message')
  return <div>Child content</div>
}

describe('ErrorBoundary', () => {
  beforeEach(() => {
    // Suppress console.error for expected errors
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('renders children when no error', () => {
    render(
      <ErrorBoundary>
        <div>Safe content</div>
      </ErrorBoundary>
    )
    expect(screen.getByText('Safe content')).toBeInTheDocument()
  })

  it('renders fallback UI when child throws', () => {
    render(
      <ErrorBoundary>
        <ThrowingChild />
      </ErrorBoundary>
    )
    expect(screen.getByText('Something went wrong')).toBeInTheDocument()
    expect(screen.getByText('Test error message')).toBeInTheDocument()
  })

  it('shows a Try again button that resets error state', async () => {
    const user = userEvent.setup()
    render(
      <ErrorBoundary>
        <ThrowingChild shouldThrow />
      </ErrorBoundary>
    )

    expect(screen.getByText('Something went wrong')).toBeInTheDocument()

    // Click Try again: this resets the boundary
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    // After reset, if child still throws, boundary catches again
    expect(screen.getByText('Something went wrong')).toBeInTheDocument()
  })

  it('shows a Reload page button', () => {
    render(
      <ErrorBoundary>
        <ThrowingChild />
      </ErrorBoundary>
    )
    expect(screen.getByRole('button', { name: 'Reload page' })).toBeInTheDocument()
  })

  it('downloads code that failed to load again on Try again', async () => {
    const user = userEvent.setup()
    let online = false
    const View = lazyChunk(() => (online ? Promise.resolve({ default: () => <p>Map is here</p> }) : Promise.reject(new TypeError('Failed to fetch dynamically imported module'))))
    render(
      <ErrorBoundary what="This view">
        <Suspense fallback="Loading"><View /></Suspense>
      </ErrorBoundary>
    )
    expect(await screen.findByText('This view didn’t load', {}, { timeout: 3000 })).toBeInTheDocument()
    expect(screen.queryByText(/dynamically imported/)).not.toBeInTheDocument()

    online = true
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Map is here')).toBeInTheDocument()
  })
})
