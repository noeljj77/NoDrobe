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
export function RatingInput({ value, onChange, label = 'Rating' }: { value: number; onChange: (v: number) => void; label?: string }) {
  const name = useId()
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">{label}</legend>
      <div className="-ml-2 flex">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="cursor-pointer p-2" title={`${n} star${n > 1 ? 's' : ''}`}>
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
                'size-7 transition-transform peer-focus-visible:outline-2 peer-focus-visible:outline-ink active:scale-90',
                n <= value ? 'fill-ink text-ink' : 'text-line',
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
