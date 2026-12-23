import { getTagPalette } from '@/utils/constants'

export const CARD_DATE_CLASS = 'mb-1 block font-serif text-[13px] tabular-nums text-text-default'

export function MetaLine({ icon: Icon, children }) {
  return (
    <div className="mt-2 flex items-center gap-2 text-[13px] text-secondary">
      <Icon size={14} className="shrink-0 text-text-muted" aria-hidden="true" />
      <span className="truncate">{children}</span>
    </div>
  )
}

export function TagSwatches({ tags }) {
  if (!tags?.length) return null
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
      {tags.map((tag) => (
        <span key={tag} className="inline-flex items-center gap-1.5 text-xs capitalize text-text-default">
          <span className="size-2 shrink-0 rounded-[2px]" style={{ backgroundColor: getTagPalette(tag).activeBg }} aria-hidden="true" />
          {tag}
        </span>
      ))}
    </div>
  )
}
