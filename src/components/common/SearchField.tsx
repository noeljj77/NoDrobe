import { Search, X } from 'lucide-react'
import { cn } from '@/utils/cn'

interface SearchFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
}

/** The iOS search field: grey, rounded, with a clear button once there's text. */
export function SearchField({ label, value, onChange, placeholder = 'Search', className }: SearchFieldProps) {
  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-[18px] -translate-y-1/2 text-muted" strokeWidth={2} aria-hidden />
      <input
        type="search"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        enterKeyHint="search"
        autoComplete="off"
        className="h-11 w-full rounded-full bg-fill pr-10 pl-10 text-text outline-none placeholder:text-muted focus-visible:ring-2 focus-visible:ring-ink/60 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button type="button" aria-label="Clear search" onClick={() => onChange('')} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center">
          <span className="flex size-[18px] items-center justify-center rounded-full bg-muted text-bg">
            <X className="size-3" strokeWidth={3} aria-hidden />
          </span>
        </button>
      )}
    </div>
  )
}
