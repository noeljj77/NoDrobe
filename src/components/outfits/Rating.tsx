import { useId } from 'react'
import { Star } from 'lucide-react'
import { cn } from '@/utils/cn'

/** Read-only stars, e.g. on outfit cards. */
export function RatingStars({ value, className }: { value: number | null; className?: string }) {
  if (!value) return null
  return (
    <span className={cn('inline-flex items-center gap-0.5', className)} aria-label={`Rated ${value} out of 5`} role="img">
      {Array.from({ length: 5 }, (_, i) => (
        <Star key={i} className={cn('size-3', i < value ? 'fill-current' : 'opacity-25')} strokeWidth={1.5} aria-hidden />
      ))}
    </span>
  )
}

/** 1–5 star input on native radios; tap the current rating again to clear it. */
export function RatingInput({ value, onChange, label = 'Rating', inline }: { value: number; onChange: (v: number) => void; label?: string; /** As a row of a list, label on the left. */ inline?: boolean }) {
  const name = useId()
  return (
    <fieldset className={inline ? 'px-4' : undefined}>
      <legend className={inline ? 'sr-only' : 'mb-2 text-[15px] font-medium'}>{label}</legend>
      <div className={inline ? 'flex min-h-12 items-center' : '-ml-1 flex'}>
        {inline && (
          <span aria-hidden className="mr-auto text-[17px] tracking-[-0.01em]">
            {label}
          </span>
        )}
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className={cn('cursor-pointer', inline ? 'py-2 pl-2.5' : 'p-2')} title={`${n} star${n > 1 ? 's' : ''}`}>
            <input
              type="radio"
              name={name}
              value={n}
              checked={value === n}
              onChange={() => onChange(n)}
              onClick={() => value === n && onChange(0)}
              className="peer sr-only"
              aria-label={`${n} star${n > 1 ? 's' : ''}`}
            />
            <Star
              className={cn(
                inline ? 'size-6' : 'size-7',
                'transition-transform peer-focus-visible:outline-2 peer-focus-visible:outline-ink active:scale-90',
                n <= value ? 'fill-tint text-tint' : 'text-line',
              )}
              strokeWidth={1.25}
              aria-hidden
            />
          </label>
        ))}
      </div>
    </fieldset>
  )
}
