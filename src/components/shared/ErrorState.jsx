import { CloudOff, RefreshCw, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/Button'

/**
 * Something failed: what happened, whether anything was lost, and what to do.
 * `detail` holds the technical message, folded away for whoever needs to report
 * it. `offline` swaps the icon when the connection is the cause.
 */
export default function ErrorState({ title, description, detail, offline = false, onRetry, retryLabel = 'Try again', busy = false, headingLevel = 2, children }) {
  // 1 when this is the whole page rather than part of one
  const Heading = headingLevel === 1 ? 'h1' : 'h2'
  const Icon = offline ? CloudOff : TriangleAlert
  return (
    <div role="alert" className="flex flex-col items-center justify-center px-4 py-12 text-center">
      <div className="mb-4 flex size-11 items-center justify-center rounded-[10px] bg-error/10 text-error">
        <Icon size={20} aria-hidden="true" />
      </div>
      <Heading className="mb-1.5 text-balance font-display text-3xl font-medium text-text-strong">{title}</Heading>
      <p className="max-w-md text-pretty text-sm leading-relaxed text-text-default">{description}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2.5">
        {onRetry && (
          <Button onClick={onRetry} disabled={busy}>
            <RefreshCw size={14} className={busy ? 'animate-spin' : ''} aria-hidden="true" />
            {retryLabel}
          </Button>
        )}
        {children}
      </div>
      {detail && (
        <details className="mt-5 max-w-md text-xs text-text-muted">
          <summary className="inline-flex min-h-8 cursor-pointer items-center underline underline-offset-4">Technical details</summary>
          <pre className="mt-2 overflow-x-auto whitespace-pre-wrap rounded-lg border border-gray-200 bg-surface-raised px-3 py-2 text-left [overflow-wrap:anywhere]">
            {detail}
          </pre>
        </details>
      )}
    </div>
  )
}
