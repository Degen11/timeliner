// What the editor shows while its code or the timeline is still loading
export default function EditorSkeleton() {
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="skeleton h-5 w-28 rounded-lg" />
        <div className="flex items-center gap-2">
          <div className="skeleton h-8 w-48 rounded-xl" />
          <div className="skeleton h-8 w-20 rounded-lg hidden sm:block" />
        </div>
      </div>
      <div className="skeleton h-5 w-16 rounded" />
      {[1, 2, 3].map((i) => (
        <div key={i} className="rounded-xl bg-surface border border-gray-200/60 p-5 space-y-3">
          <div className="skeleton h-3 w-20 rounded" />
          <div className="skeleton h-4 w-52 rounded" />
          <div className="skeleton h-3 w-full rounded" style={{ maxWidth: '80%' }} />
          <div className="flex gap-2">
            <div className="skeleton h-5 w-16 rounded-full" />
            <div className="skeleton h-5 w-14 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  )
}
