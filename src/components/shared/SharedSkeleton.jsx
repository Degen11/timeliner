import ViewSkeleton from './ViewSkeleton'
import { VIEWS } from '@/utils/constants'

/** The shared page while its timeline (or its code) is on the way. Same blocks, same heights. */
export default function SharedSkeleton() {
  return (
    <div role="status" className="skeleton-late">
      <span className="sr-only">Loading the shared timeline…</span>
      <div className="mb-6 space-y-4" aria-hidden="true">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="skeleton h-9 w-64 max-w-[70vw] sm:h-10" />
            <div className="skeleton mt-1.5 h-4 w-44" />
          </div>
          <div className="skeleton h-11 w-44 rounded-[10px] sm:h-9" />
        </div>
        <div className="skeleton h-11 w-64 max-w-full rounded-[10px] sm:h-9 sm:w-[26rem]" />
      </div>
      <ViewSkeleton view={VIEWS.VERTICAL} />
    </div>
  )
}
