import { Component, Suspense } from 'react'
import { Loader2 } from 'lucide-react'
import AnimatedModal from '@/components/shared/AnimatedModal'
import { CrashMessage } from '@/components/shared/ErrorBoundary'
import { Button } from '@/components/ui/Button'
import useDelayed from '@/hooks/useDelayed'
import { BUSY_DELAY_MS } from '@/utils/constants'
import { lazyChunk, resetFailedChunks } from '@/utils/lazyChunk'

const ExportModal = lazyChunk(() => import('./ExportModal'))

const PANEL = 'bg-surface sm:rounded-2xl shadow-2xl max-w-xl w-full sm:mx-4 modal-surface'

function Opening({ onClose }) {
  const show = useDelayed(true, BUSY_DELAY_MS)
  return (
    <AnimatedModal label="Share and export" open={show} onClose={onClose} className={PANEL}>
      <div role="status" className="flex min-h-64 items-center justify-center gap-2.5 text-sm text-text-default">
        <Loader2 size={16} className="animate-spin" aria-hidden="true" />
        Opening Share &amp; export…
      </div>
    </AnimatedModal>
  )
}

// Keeps a failed download inside a dialog that can be closed, instead of
// letting it replace the whole app
class InDialog extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  retry = () => {
    resetFailedChunks()
    this.setState({ error: null })
  }

  render() {
    const { onClose, children } = this.props
    const { error } = this.state
    if (!error) return children
    return (
      <AnimatedModal label="Share and export" open onClose={onClose} className={PANEL}>
        <CrashMessage error={error} what="Share & export" onRetry={this.retry} />
        <div className="flex justify-center pb-6">
          <Button variant="ghost" onClick={onClose}>Close</Button>
        </div>
      </AnimatedModal>
    )
  }
}

export default function LazyExportModal({ open, onClose }) {
  if (!open) return null
  return (
    <InDialog onClose={onClose}>
      <Suspense fallback={<Opening onClose={onClose} />}>
        <ExportModal open onClose={onClose} />
      </Suspense>
    </InDialog>
  )
}
