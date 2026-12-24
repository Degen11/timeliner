import { Component } from 'react'
import { Button } from '@/components/ui/Button'
import ErrorState from './ErrorState'
import { ChunkLoadError, resetFailedChunks } from '@/utils/lazyChunk'
import { isOffline } from '@/utils/request'

/** What a crash looks like on screen. `what` names the part that broke. */
export function CrashMessage({ error, what, onRetry }) {
  const reload = (
    <Button variant="secondary" onClick={() => window.location.reload()}>
      Reload page
    </Button>
  )
  if (error instanceof ChunkLoadError) {
    const offline = isOffline()
    return (
      <ErrorState
        offline={offline}
        title={`${what || 'This page'} didn’t load`}
        description={
          offline
            ? 'You’re offline. Reconnect and try again. Your timelines are safe on this device.'
            : 'The connection dropped, or there’s a newer version of Timeliner. Try again, and reload the page if that doesn’t help. Your timelines are safe on this device.'
        }
        onRetry={onRetry}
      >
        {reload}
      </ErrorState>
    )
  }
  return (
    <ErrorState
      title={what ? `${what} ran into a problem` : 'Something went wrong'}
      description={
        what
          ? 'Your timeline is safe. Try again, or pick another view.'
          : 'Timeliner hit an unexpected problem. Your timelines and photos are safe on this device.'
      }
      detail={error?.message}
      onRetry={onRetry}
    >
      {reload}
    </ErrorState>
  )
}

/**
 * Catches a crash below it. `what` names the part that broke ("This view"); by
 * default it's the whole app. Code that didn't download gets its own message,
 * and Try again downloads it again.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught:', error, errorInfo)
  }

  handleReset = () => {
    resetFailedChunks()
    this.setState({ hasError: false, error: null })
  }

  render() {
    if (!this.state.hasError) return this.props.children

    return <CrashMessage error={this.state.error} what={this.props.what} onRetry={this.handleReset} />
  }
}
